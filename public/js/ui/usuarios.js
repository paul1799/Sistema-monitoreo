/* =========================================================================
   ui/usuarios.js — Administración y creación de usuarios y roles del sistema
   UGEL 03 · Sistema de Monitoreo y Acompañamiento Pedagógico 2026
   ========================================================================= */

import {
  esc,
  showToast,
  lockBodyScroll,
  unlockBodyScroll,
  normalizeText,
  normalizeReiNumber,
  normalizeReiList,
  normalizeResponsableModalidad,
  mergeAndDeduplicateResponsables,
  cleanForFirestore
} from './core-utils.js?v=20261126_v2';
import { computeJurisdictionColegios } from '../core/user-scope.js?v=20261119_v9';
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signOut,

} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import { FIREBASE_CONFIG } from '../firebase-config.js';
import { openAdminResetPasswordModal } from './perfil-modal.js?v=20261119_v8';
import { sendSecurityNotificationEmail } from '../core/email-service.js?v=20261120_v1';

/* Estado local de filtros para la pestaña de usuarios */
let userFilterState = {
  searchQuery: '',
  roleFilter: 'all' // 'all' | 'admin' | 'general'
};

/**
 * Genera una contraseña segura y fácil de recordar para especialistas de la UGEL 03
 */
function generateSecurePassword() {
  const chars = '23456789abcdefhkmnprstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  let extra = '';
  for (let i = 0; i < 4; i++) {
    extra += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return 'Ugel2026!' + extra;
}

/**
 * Determina si una cuenta de usuario está activa en el sistema.
 * Excluye cuentas dadas de baja, revocadas o eliminadas.
 */
function isUserActive(user) {
  if (!user) return false;
  if (user.eliminado === true) return false;
  const st = (user.estado || '').toLowerCase();
  if (st === 'inactivo' || st === 'revocado' || st === 'eliminado' || st === 'baja') return false;
  return true;
}

/**
 * Filtra los usuarios activos y deduplica por correo institucional.
 * Si existen múltiples registros del mismo usuario (por pruebas previas),
 * conserva únicamente el registro activo con mayor jerarquía o recencia.
 */
function filterAndDeduplicateActiveRoles(roles, currentUser) {
  const byEmail = new Map();
  const candidates = (roles || []).filter(isUserActive);

  for (const r of candidates) {
    const key = (r.email || r.id || '').trim().toLowerCase();
    if (!key) continue;

    if (!byEmail.has(key)) {
      byEmail.set(key, r);
    } else {
      const existing = byEmail.get(key);
      // Reglas de prioridad para mantener el registro más relevante:
      // 1. Si coincide con el UID de la sesión actual, siempre prevalece
      if (currentUser && (r.id === currentUser.uid || (r.email && r.email.toLowerCase() === (currentUser.email || '').toLowerCase()))) {
        byEmail.set(key, r);
      } else if (currentUser && (existing.id === currentUser.uid || (existing.email && existing.email.toLowerCase() === (currentUser.email || '').toLowerCase()))) {
        // Mantener el existente
      } else if (r.role === 'admin' && existing.role !== 'admin') {
        byEmail.set(key, r);
      } else if (r.estadoVerificacion === 'verificado' && existing.estadoVerificacion !== 'verificado') {
        byEmail.set(key, r);
      } else {
        const tR = r.actualizadoEn || r.createdAt || 0;
        const tE = existing.actualizadoEn || existing.createdAt || 0;
        if (tR > tE) {
          byEmail.set(key, r);
        }
      }
    }
  }

  return Array.from(byEmail.values());
}

/**
 * Renderiza la pestaña completa de Usuarios y Roles (Solo Usuarios Activos)
 */
export function renderUsuariosTab(container, state, dbNs, currentUser) {
  const rawRoles = Array.isArray(state?.roles) ? state.roles : [];
  // Filtrar y deduplicar: solo usuarios estrictamente activos
  const activeRoles = filterAndDeduplicateActiveRoles(rawRoles, currentUser);

  // Conteo de métricas de usuarios activos
  const totalActiveUsers = activeRoles.length;
  const adminCount = activeRoles.filter(r => r.role === 'admin').length;
  const generalCount = activeRoles.filter(r => r.role === 'general' || !r.role).length;

  // Filtrado reactivo en memoria
  const query = (userFilterState.searchQuery || '').trim().toLowerCase();
  const roleFilter = userFilterState.roleFilter;

  const filteredRoles = activeRoles.filter(r => {
    const email = (r.email || r.id || '').toLowerCase();
    const name = (r.nombre || '').toLowerCase();
    const role = (r.role || 'general').toLowerCase();
    const matchesQuery = !query || email.includes(query) || name.includes(query) || (r.id && r.id.toLowerCase().includes(query));
    const matchesRole = roleFilter === 'all' || role === roleFilter;
    return matchesQuery && matchesRole;
  });

  // Generación de filas de la tabla
  const rows = filteredRoles.map(r => {
    const isSelf = currentUser && (r.id === currentUser.uid || (r.email && r.email.toLowerCase() === (currentUser.email || '').toLowerCase()));
    const initial = (r.email || r.id || 'U').charAt(0).toUpperCase();

    // Fecha de creación legible
    let fechaCreadoStr = '';
    if (r.createdAt) {
      try {
        const d = new Date(r.createdAt);
        fechaCreadoStr = d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
      } catch (_) {}
    }

    const userNombre = r.nombre ? `<div style="font-size:12.5px;font-weight:600;color:var(--navy-900);margin-top:1px">${esc(r.nombre)}</div>` : '';
    const userMetaPills = [];
    if (r.modalidad) userMetaPills.push(`<span style="font-size:11px;background:#F1F5F9;padding:1px 6px;border-radius:4px;color:var(--text-600)">Mod: ${esc(r.modalidad)}</span>`);
    if (r.reis && r.reis.length) {
      const reisStr = Array.isArray(r.reis) ? r.reis.join(', ') : String(r.reis);
      userMetaPills.push(`<span style="font-size:11px;background:#F1F5F9;padding:1px 6px;border-radius:4px;color:var(--text-600)">REI: ${esc(reisStr)}</span>`);
    }

    return `
      <tr class="userRow" data-uid="${esc(r.id)}">
        <td style="padding:14px 18px">
          <div style="display:flex;align-items:center;gap:12px">
            <div class="userAvatarCircle" title="${esc(r.email || r.id)}">${esc(initial)}</div>
            <div style="display:flex;flex-direction:column;gap:3px">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <strong style="color:var(--navy-900);font-size:14px">${esc(r.email || r.id)}</strong>
                ${isSelf ? '<span class="selfUserBadge">Tú (Sesión actual)</span>' : ''}
                <span class="activeAccountBadge" title="Cuenta activa y autorizada">Activo ✓</span>
              </div>
              ${userNombre}
              <div style="font-size:11.5px;color:var(--text-600);display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                <span>UID: <code style="font-size:10.5px">${esc((r.id || '').slice(0, 10))}...</code></span>
                ${fechaCreadoStr ? `<span>• Creado: ${fechaCreadoStr}</span>` : ''}
                ${userMetaPills.join(' ')}
              </div>
            </div>
          </div>
        </td>
        <td style="padding:14px 18px;min-width:180px">
          <div style="display:flex;align-items:center;gap:8px">
            <select class="userRoleSelect" data-roleuid="${esc(r.id)}" ${isSelf ? 'disabled title="No puedes degradar tu propia cuenta activa de administrador"' : ''}>
              <option value="general"${r.role === 'general' ? ' selected' : ''}>General (Especialista)</option>
              <option value="admin"${r.role === 'admin' ? ' selected' : ''}>Administrador (Control total)</option>
            </select>
          </div>
        </td>
        <td style="padding:14px 18px;text-align:center">
          ${r.role === 'admin' ? `
            <span class="badge st-logrado" title="Administrador con acceso total a todos los módulos">✓ Total</span>
          ` : `
            <label class="concursoToggleLabel" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;padding:4px 10px;border-radius:20px;background:${r.accesoConcursos ? '#ECFDF5' : '#F8FAFC'};border:1px solid ${r.accesoConcursos ? '#A7F3D0' : 'var(--border)'};transition:all 0.15s" title="Habilitar o restringir acceso al módulo de Concursos Escolares">
              <input type="checkbox" class="concursoAccessCheckbox" data-uid="${esc(r.id)}" ${r.accesoConcursos ? 'checked' : ''} style="cursor:pointer;accent-color:var(--ok)">
              <span style="font-size:12px;font-weight:700;color:${r.accesoConcursos ? '#065F46' : 'var(--text-600)'}">
                ${r.accesoConcursos ? 'Habilitado ✓' : 'Sin acceso 🔒'}
              </span>
            </label>
          `}
        </td>
        <td style="padding:14px 18px;text-align:right">
          <div style="display:inline-flex;align-items:center;gap:6px;justify-content:flex-end;flex-wrap:wrap">
            <button type="button" class="btn secondary small btnEditUserData" data-uid="${esc(r.id)}" title="Editar datos personales e institucionales del usuario">✏️ Editar datos</button>
            <button type="button" class="btn secondary small btnEditJurisdiccion" data-uid="${esc(r.id)}" title="Modificar REI(s) y Modalidades asignadas">📍 Jurisdicción</button>
            <button type="button" class="btn secondary small btnResetPass" data-resetuid="${esc(r.id)}" data-resetemail="${esc(r.email || '')}" title="Restablecer clave de acceso">
              🔑 Restablecer clave
            </button>
            ${!isSelf ? `
              <button type="button" class="btn danger small btnDeleteUser" data-deleteuid="${esc(r.id)}" data-deleteemail="${esc(r.email || r.id)}" title="Revocar permisos y acceso a esta cuenta">
                🗑️ Revocar
              </button>
            ` : '<span style="font-size:12px;color:var(--text-400);padding:0 8px">—</span>'}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const emptyMessage = activeRoles.length === 0
    ? '<tr><td colspan="4" style="text-align:center;color:var(--text-600);padding:36px 20px"><div style="font-size:28px;margin-bottom:8px">👥</div><strong>Aún no hay cuentas activas registradas.</strong><br>Haz clic en "+ Nuevo Usuario" para crear la primera cuenta.</td></tr>'
    : '<tr><td colspan="4" style="text-align:center;color:var(--text-600);padding:36px 20px"><div style="font-size:24px;margin-bottom:8px">🔍</div>No se encontraron usuarios activos que coincidan con la búsqueda.</td></tr>';

  container.innerHTML = `
    <!-- Estilos específicos de la sección de usuarios -->
    <style>
      .userAvatarCircle {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        background: linear-gradient(135deg, var(--navy-900), var(--blue-600));
        color: #FFFFFF;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 700;
        font-size: 15px;
        flex-shrink: 0;
        box-shadow: 0 2px 4px rgba(11,27,54,0.15);
      }
      .selfUserBadge {
        background: #E0F2FE;
        color: #0369A1;
        font-size: 11px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 12px;
        border: 1px solid #BAE6FD;
        display: inline-flex;
        align-items: center;
      }
      .activeAccountBadge {
        background: #DCFCE7;
        color: #15803D;
        font-size: 11px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 12px;
        border: 1px solid #BBF7D0;
        display: inline-flex;
        align-items: center;
      }
      .userRoleSelect {
        padding: 7px 12px;
        border-radius: 6px;
        border: 1px solid var(--border);
        background: #FFFFFF;
        font-size: 13px;
        font-weight: 600;
        color: var(--navy-900);
        cursor: pointer;
        width: 100%;
        max-width: 210px;
        transition: border-color 0.15s, box-shadow 0.15s;
      }
      .userRoleSelect:focus {
        border-color: var(--blue-600);
        outline: none;
        box-shadow: 0 0 0 3px rgba(31,95,168,0.15);
      }
      .userRoleSelect:disabled {
        background: #F1F5F9;
        color: var(--text-600);
        cursor: not-allowed;
      }
      .userKpiGrid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 16px;
        margin-bottom: 22px;
      }
      .userKpiCard {
        background: var(--bg-card);
        border: 1px solid var(--border);
        border-radius: 10px;
        padding: 16px 20px;
        display: flex;
        align-items: center;
        gap: 16px;
        box-shadow: var(--shadow-sm);
        position: relative;
        overflow: hidden;
      }
      .userKpiCard::after {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        width: 4px;
        height: 100%;
      }
      .userKpiCard.total::after { background: var(--navy-900); }
      .userKpiCard.admins::after { background: var(--gold-500); }
      .userKpiCard.generals::after { background: var(--ok); }
      .userKpiIcon {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
      }
      .userKpiCard.total .userKpiIcon { background: #EEF2F6; color: var(--navy-900); }
      .userKpiCard.admins .userKpiIcon { background: var(--gold-100); color: #B45309; }
      .userKpiCard.generals .userKpiIcon { background: var(--ok-bg); color: var(--ok); }
      .userKpiNum {
        font-family: var(--serif);
        font-size: 26px;
        font-weight: 700;
        color: var(--navy-900);
        line-height: 1.1;
      }
      .userKpiLabel {
        font-size: 12px;
        font-weight: 600;
        color: var(--text-600);
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .userToolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
        margin-bottom: 16px;
      }
      .userSearchWrap {
        position: relative;
        flex: 1;
        min-width: 260px;
        max-width: 420px;
      }
      .userSearchInput {
        width: 100%;
        padding: 9px 14px 9px 36px;
        border: 1px solid var(--border);
        border-radius: 8px;
        font-size: 13.5px;
        background: #FFFFFF;
        transition: border-color 0.15s, box-shadow 0.15s;
      }
      .userSearchInput:focus {
        border-color: var(--blue-600);
        outline: none;
        box-shadow: 0 0 0 3px rgba(31,95,168,0.12);
      }
      .userSearchIcon {
        position: absolute;
        left: 12px;
        top: 50%;
        transform: translateY(-50%);
        color: var(--text-400);
        font-size: 14px;
        pointer-events: none;
      }
      .userRoleFilterSelect {
        padding: 9px 14px;
        border: 1px solid var(--border);
        border-radius: 8px;
        font-size: 13.5px;
        background: #FFFFFF;
        font-weight: 500;
        color: var(--navy-900);
      }
      .btnCrearUsuarioTop {
        background: linear-gradient(135deg, var(--navy-900) 0%, var(--navy-800) 100%);
        color: #FFFFFF;
        border: 1px solid var(--gold-500);
        box-shadow: 0 2px 6px rgba(11,27,54,0.2);
        font-weight: 600;
        padding: 10px 18px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        transition: transform 0.15s, box-shadow 0.15s, background 0.15s;
      }
      .btnCrearUsuarioTop:hover {
        background: linear-gradient(135deg, #162a4d 0%, var(--navy-700) 100%);
        transform: translateY(-1px);
        box-shadow: 0 4px 10px rgba(11,27,54,0.3);
      }
      .btnHistorialTop {
        background: #FFFFFF;
        color: var(--navy-900);
        border: 1px solid var(--border);
        box-shadow: 0 1px 3px rgba(11,27,54,0.08);
        font-weight: 600;
        padding: 10px 16px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .btnHistorialTop:hover {
        background: #F8FAFC;
        border-color: var(--navy-900);
        color: var(--navy-900);
        transform: translateY(-1px);
        box-shadow: 0 3px 8px rgba(11,27,54,0.12);
      }
    </style>

    <!-- Encabezado de Página -->
    <div class="pageHead" style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <h2>Gestión de Usuarios y Accesos</h2>
        <p>Visualización de cuentas activas autorizadas en la plataforma. Utiliza el historial para consultar todas las solicitudes y validaciones.</p>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <button type="button" id="btnOpenHistorialRegistros" class="btnHistorialTop" title="Consultar bitácora histórica de solicitudes de registro, validaciones OTP y altas de usuarios">
          <span style="font-size:16px">📜</span>
          <span>Historial de Registros</span>
        </button>
        <button type="button" id="btnOpenCreateUserModal" class="btnCrearUsuarioTop">
          <span style="font-size:16px">👤➕</span>
          <span>Nuevo Usuario</span>
        </button>
      </div>
    </div>

    <!-- Tarjetas de Métricas (Solo Usuarios Activos) -->
    <div class="userKpiGrid">
      <div class="userKpiCard total">
        <div class="userKpiIcon">👥</div>
        <div>
          <div class="userKpiNum">${totalActiveUsers}</div>
          <div class="userKpiLabel">Usuarios Activos</div>
        </div>
      </div>
      <div class="userKpiCard admins">
        <div class="userKpiIcon">🛡️</div>
        <div>
          <div class="userKpiNum">${adminCount}</div>
          <div class="userKpiLabel">Administradores</div>
        </div>
      </div>
      <div class="userKpiCard generals">
        <div class="userKpiIcon">📝</div>
        <div>
          <div class="userKpiNum">${generalCount}</div>
          <div class="userKpiLabel">Especialistas Activos</div>
        </div>
      </div>
    </div>

    <!-- Barra de Herramientas (Buscador y Filtro) -->
    <div class="userToolbar">
      <div style="display:flex;align-items:center;gap:12px;flex:1;flex-wrap:wrap">
        <div class="userSearchWrap">
          <span class="userSearchIcon">🔍</span>
          <input type="text" id="userSearchInput" class="userSearchInput" placeholder="Buscar por correo o especialista..." value="${esc(userFilterState.searchQuery)}" />
        </div>
        <select id="userRoleFilterSelect" class="userRoleFilterSelect">
          <option value="all"${userFilterState.roleFilter === 'all' ? ' selected' : ''}>Todos los roles activos</option>
          <option value="admin"${userFilterState.roleFilter === 'admin' ? ' selected' : ''}>Solo Administradores</option>
          <option value="general"${userFilterState.roleFilter === 'general' ? ' selected' : ''}>Solo Especialistas (General)</option>
        </select>
      </div>
      <div style="font-size:12.5px;color:var(--text-600);font-weight:500">
        Mostrando <strong>${filteredRoles.length}</strong> de <strong>${totalActiveUsers}</strong> cuentas activas
      </div>
    </div>

    <!-- Panel de Tabla -->
    <div class="panel" style="padding:0;overflow:hidden">
      <div class="tblWrap" style="margin:0">
        <table style="width:100%;border-collapse:collapse">
          <thead>
            <tr>
              <th style="padding:14px 18px;text-align:left">Usuario Activo / Correo Institucional</th>
              <th style="padding:14px 18px;text-align:left">Rol Asignado</th>
              <th style="padding:14px 18px;text-align:center">Acceso a Concursos</th>
              <th style="padding:14px 18px;text-align:right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${rows || emptyMessage}
          </tbody>
        </table>
      </div>
    </div>

    <!-- Explicación de Roles -->
    <div style="display:flex;gap:16px;background:#F8FAFC;border:1px solid var(--border);border-radius:8px;padding:14px 18px;margin-top:14px;font-size:12.5px;color:var(--text-600);line-height:1.5">
      <span style="font-size:18px;line-height:1">ℹ️</span>
      <div>
        <strong style="color:var(--navy-900)">Permisos de acceso para cuentas activas:</strong>
        <ul style="margin:4px 0 0;padding-left:18px">
          <li><strong>Administrador:</strong> Acceso total al sistema, creación de usuarios, revocación de accesos, configuración de plantillas y eliminación de registros.</li>
          <li><strong>General (Especialista):</strong> Puede registrar fichas de monitoreo, actualizar visitas y consultar reportes consolidados.</li>
        </ul>
      </div>
    </div>
  `;

  // Listener: Búsqueda reactiva
  const searchInput = container.querySelector('#userSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      userFilterState.searchQuery = e.target.value;
      renderUsuariosTab(container, state, dbNs, currentUser);
      const newEl = container.querySelector('#userSearchInput');
      if (newEl) {
        newEl.focus();
        newEl.setSelectionRange(newEl.value.length, newEl.value.length);
      }
    });
  }

  // Listener: Filtro por rol
  const filterSelect = container.querySelector('#userRoleFilterSelect');
  if (filterSelect) {
    filterSelect.addEventListener('change', (e) => {
      userFilterState.roleFilter = e.target.value;
      renderUsuariosTab(container, state, dbNs, currentUser);
    });
  }

  // Listener: Cambio de rol en vivo
  container.querySelectorAll('.userRoleSelect[data-roleuid]').forEach(sel => {
    sel.addEventListener('change', async () => {
      const targetUid = sel.dataset.roleuid;
      const newRole = sel.value;
      const targetUser = activeRoles.find(r => r.id === targetUid);
      const emailLabel = targetUser ? (targetUser.email || targetUid) : targetUid;

      try {
        sel.disabled = true;
        await dbNs.collection('roles').doc(targetUid).update({
          role: newRole,
          actualizadoPor: currentUser?.email || 'admin',
          actualizadoEn: Date.now()
        });

        // Registrar en logActividades
        try {
          await dbNs.collection('logActividades').add({
            tipo: 'ROL_ACTUALIZADO',
            usuarioUid: targetUid,
            usuarioEmail: emailLabel,
            nuevoRol: newRole,
            actualizadoPor: currentUser?.email || 'admin',
            timestamp: Date.now(),
            fecha: new Date().toISOString(),
            detalle: `Rol modificado a ${newRole === 'admin' ? 'Administrador' : 'General'} por ${currentUser?.email || 'admin'}`
          });
        } catch (_) {}

        showToast(`Rol actualizado a "${newRole === 'admin' ? 'Administrador' : 'General'}" para ${emailLabel}`);
      } catch (err) {
        console.error('Error al actualizar rol:', err);
        showToast('Error al actualizar el rol en Firestore.');
        if (targetUser) sel.value = targetUser.role || 'general';
      } finally {
        sel.disabled = false;
      }
    });
  });

  // Listener: Interruptor de Acceso a Concursos Escolares (Solo Especialistas)
  container.querySelectorAll('.concursoAccessCheckbox[data-uid]').forEach(cb => {
    cb.addEventListener('change', async () => {
      const targetUid = cb.dataset.uid;
      const isGranted = cb.checked;
      const targetUser = activeRoles.find(r => r.id === targetUid);
      const emailLabel = targetUser ? (targetUser.email || targetUid) : targetUid;
      const labelSpan = cb.closest('label')?.querySelector('span');

      try {
        cb.disabled = true;
        await dbNs.collection('roles').doc(targetUid).update({
          accesoConcursos: isGranted,
          actualizadoPor: currentUser?.email || 'admin',
          actualizadoEn: Date.now()
        });
        if (labelSpan) {
          labelSpan.textContent = isGranted ? 'Habilitado ✓' : 'Sin acceso 🔒';
          labelSpan.style.color = isGranted ? '#065F46' : 'var(--text-600)';
        }
        if (cb.closest('label')) {
          cb.closest('label').style.background = isGranted ? '#ECFDF5' : '#F8FAFC';
          cb.closest('label').style.borderColor = isGranted ? '#A7F3D0' : 'var(--border)';
        }
        showToast(`Acceso a Concursos ${isGranted ? 'HABILITADO' : 'REVOCADO'} para ${emailLabel}`);
      } catch (err) {
        console.error('Error al actualizar permiso de concursos:', err);
        showToast('Error al actualizar el permiso en Firestore.');
        cb.checked = !isGranted;
      } finally {
        cb.disabled = false;
      }
    });
  });

  // Listener: Botón Editar Datos del Usuario (desde Admin)
  container.querySelectorAll('.btnEditUserData[data-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const uid = btn.dataset.uid;
      const targetUser = activeRoles.find(r => r.id === uid);
      if (!targetUser) return;
      openEditUserDataModal(targetUser, dbNs, currentUser, state, () => {
        renderUsuariosTab(container, state, dbNs, currentUser);
      });
    });
  });

  // Listener: Botón Modificar Jurisdicción (REI y Modalidad)
  container.querySelectorAll('.btnEditJurisdiccion[data-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const uid = btn.dataset.uid;
      const targetUser = activeRoles.find(r => r.id === uid);
      if (!targetUser) return;
      openEditUserJurisdictionModal(targetUser, dbNs, currentUser, state, () => {
        renderUsuariosTab(container, state, dbNs, currentUser);
      });
    });
  });

  // Listener: Botón Restablecer Clave (Modal institucional directo sin alertas del navegador)
  container.querySelectorAll('.btnResetPass[data-resetemail]').forEach(btn => {
    btn.addEventListener('click', () => {
      const email = (btn.dataset.resetemail || '').trim().toLowerCase();
      const uid = btn.dataset.resetuid;
      const targetUser = activeRoles.find(r => r.id === uid || (r.email && r.email.toLowerCase() === email));
      if (!targetUser) {
        showToast('No se encontró el registro del usuario.');
        return;
      }
      openAdminResetPasswordModal(targetUser, dbNs, currentUser, () => {
        renderUsuariosTab(container, state, dbNs, currentUser);
      });
    });
  });
  // Listener: Botón Revocar Acceso (Eliminar/Desactivar Usuario del Sistema)
  container.querySelectorAll('.btnDeleteUser[data-deleteuid]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.deleteuid;
      const email = (btn.dataset.deleteemail || '').trim().toLowerCase();

      const confirmed = window.confirm(
        `¿Estás seguro de que deseas revocar el acceso a:\n\n${email}?\n\nLa cuenta perderá sus permisos de forma inmediata y pasará al Historial de Registros.`
      );
      if (!confirmed) return;

      try {
        btn.disabled = true;
        btn.textContent = 'Revocando...';

        // 1. Registrar auditoría en logActividades
        try {
          await dbNs.collection('logActividades').add({
            tipo: 'USUARIO_REVOCADO',
            usuarioUid: uid,
            usuarioEmail: email,
            revocadoPor: currentUser?.email || 'admin',
            timestamp: Date.now(),
            fecha: new Date().toISOString(),
            detalle: `Acceso revocado por el administrador (${currentUser?.email || 'admin'})`
          });
        } catch (logErr) {
          console.warn('Aviso en bitácora de auditoría:', logErr);
        }

        // 2. Marcar como revocado en Firestore (soft-delete asegurado)
        let docUpdated = false;
        try {
          await dbNs.collection('roles').doc(uid).update({
            estado: 'revocado',
            eliminado: true,
            fechaBaja: Date.now(),
            revocadoPor: currentUser?.email || 'admin',
            actualizadoEn: Date.now()
          });
          docUpdated = true;
        } catch (updErr) {
          console.warn('Aviso al marcar estado como revocado:', updErr);
        }

        // 3. Intentar eliminación física del documento en roles
        try {
          await dbNs.collection('roles').doc(uid).delete();
        } catch (delErr) {
          if (!docUpdated) throw delErr;
        }

        // 4. Actualizar memoria local eliminando todas las coincidencias
        if (state && Array.isArray(state.roles)) {
          state.roles = state.roles.filter(r => r.id !== uid && (r.email || '').toLowerCase() !== email);
        }

        showToast(`Acceso revocado exitosamente para ${email}`);

        // Re-renderizar la vista para reflejar la eliminación de inmediato
        renderUsuariosTab(container, state, dbNs, currentUser);
      } catch (err) {
        console.error('Error al revocar acceso:', err);
        showToast('No se pudo revocar el acceso del usuario: ' + (err.message || 'Error de permisos'));
        btn.disabled = false;
        btn.textContent = '🗑️ Revocar';
      }
    });
  });

  // Listener: Botón Abrir Historial de Registros
  const btnOpenHistorial = container.querySelector('#btnOpenHistorialRegistros');
  if (btnOpenHistorial) {
    btnOpenHistorial.addEventListener('click', () => {
      openHistorialRegistrosModal(dbNs, currentUser, state);
    });
  }

  // Listener: Botón Abrir Modal Nuevo Usuario
  const btnOpenModal = container.querySelector('#btnOpenCreateUserModal');
  if (btnOpenModal) {
    btnOpenModal.addEventListener('click', () => {
      openCreateUserModal(dbNs, currentUser, state, () => {
        renderUsuariosTab(container, state, dbNs, currentUser);
      });
    });
  }
}

/**
 * Diálogo Modal: Historial de Registros y Auditoría de Cuentas
 * Muestra la bitácora histórica de solicitudes web, validaciones OTP,
 * altas directas por administradores y cuentas revocadas.
 */
async function openHistorialRegistrosModal(dbNs, currentUser, state) {
  const existingModal = document.getElementById('modalHistorialRegistros');
  if (existingModal) existingModal.remove();

  lockBodyScroll();

  const overlay = document.createElement('div');
  overlay.id = 'modalHistorialRegistros';
  overlay.className = 'downloadModalOverlay';

  overlay.innerHTML = `
    <div class="downloadModalCard" style="max-width:980px;width:95%;max-height:92vh;display:flex;flex-direction:column;padding:0;overflow:hidden">
      <!-- Cabecera -->
      <div class="downloadModalHeader" style="padding:18px 24px;border-bottom:1px solid var(--border)">
        <div>
          <h3 style="display:flex;align-items:center;gap:8px;margin:0;font-size:18px;color:var(--navy-900)">
            <span>📜</span> Historial de Registros y Auditoría de Usuarios
          </h3>
          <div class="sub" style="font-size:11.5px;color:var(--text-600);margin-top:3px">
            BITÁCORA COMPLETA DE SOLICITUDES, CÓDIGOS OTP, ALTAS Y AUDITORÍA DE CUENTAS
          </div>
        </div>
        <button type="button" class="downloadModalClose" id="btnCloseHistorialModal" title="Cerrar ventana">✕</button>
      </div>

      <!-- Estado inicial de carga -->
      <div id="historialModalContent" style="padding:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:260px">
        <div style="font-size:28px">⏳</div>
        <div style="font-size:14px;font-weight:600;color:var(--navy-900)">Cargando bitácora histórica de usuarios...</div>
        <div style="font-size:12px;color:var(--text-600)">Consultando eventos en Firestore y verificaciones de seguridad.</div>
      </div>

      <!-- Pie del Modal -->
      <div class="downloadModalFooter" id="historialModalFooter" style="padding:14px 24px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
        <div id="historialCounterText" style="font-size:12.5px;color:var(--text-600);font-weight:500">Cargando datos...</div>
        <button type="button" class="btn secondary" id="btnCloseHistorialFooter">Cerrar</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const closeModal = () => {
    overlay.remove();
    unlockBodyScroll();
  };

  overlay.querySelector('#btnCloseHistorialModal').addEventListener('click', closeModal);
  overlay.querySelector('#btnCloseHistorialFooter').addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });

  const contentArea = overlay.querySelector('#historialModalContent');
  const footerCounter = overlay.querySelector('#historialCounterText');

  try {
    // 1. Consultar colecciones en paralelo
    const [logsSnap, verifsSnap] = await Promise.all([
      dbNs.collection('logActividades').get().catch(() => ({ docs: [] })),
      dbNs.collection('verificaciones').get().catch(() => ({ docs: [] }))
    ]);

    // 2. Indexar verificaciones OTP por correo
    const verifsMap = new Map();
    (verifsSnap.docs || []).forEach(doc => {
      const data = doc.data();
      const email = (data.email || '').trim().toLowerCase();
      if (email) {
        verifsMap.set(email, { id: doc.id, ...data });
      }
    });

    // 3. Indexar roles actuales en memoria
    const rawRoles = Array.isArray(state?.roles) ? state.roles : [];
    const rolesMap = new Map();
    rawRoles.forEach(r => {
      const email = (r.email || r.id || '').trim().toLowerCase();
      if (email) rolesMap.set(email, r);
    });

    // 4. Procesar y normalizar eventos
    const allEvents = [];

    // 4.1. Eventos desde logActividades
    (logsSnap.docs || []).forEach(doc => {
      const d = doc.data();
      const tipo = (d.tipo || '').toUpperCase();
      // Filtrar solo los logs pertinentes a registros, usuarios o revocaciones
      if (tipo === 'REGISTRO_NUEVO_USUARIO' || tipo === 'CREACION_USUARIO_ADMIN' || tipo === 'USUARIO_REVOCADO' || tipo === 'REVOCACION_USUARIO' || tipo.includes('USUARIO') || tipo.includes('REGISTRO')) {
        const email = (d.usuarioEmail || d.email || '').trim().toLowerCase();
        const verif = verifsMap.get(email);
        const roleDoc = rolesMap.get(email);

        let statusKey = 'pendiente';
        let statusBadgeHtml = '<span class="histBadge histBadgePendiente">Pendiente OTP ⏳</span>';

        if (tipo === 'USUARIO_REVOCADO' || tipo === 'REVOCACION_USUARIO' || (roleDoc && (roleDoc.eliminado || roleDoc.estado === 'revocado'))) {
          statusKey = 'revocado';
          statusBadgeHtml = '<span class="histBadge histBadgeRevocado">Revocado 🚫</span>';
        } else if (tipo === 'CREACION_USUARIO_ADMIN') {
          statusKey = 'verificado';
          statusBadgeHtml = '<span class="histBadge histBadgeAdmin">Alta Admin ⚡</span>';
        } else if ((verif && verif.estado === 'verificado') || (roleDoc && roleDoc.estadoVerificacion === 'verificado') || (roleDoc && isUserActive(roleDoc))) {
          statusKey = 'verificado';
          statusBadgeHtml = '<span class="histBadge histBadgeVerificado">Verificado ✓</span>';
        }

        const t = d.timestamp || (d.fecha ? new Date(d.fecha).getTime() : 0) || Date.now();
        const fechaD = new Date(t);
        const fechaStr = fechaD.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const horaStr = fechaD.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        allEvents.push({
          id: doc.id,
          timestamp: t,
          fechaStr: `${fechaStr} ${horaStr}`,
          email: email || '—',
          nombre: d.usuarioNombre || d.nombre || '—',
          rol: d.rolSolicitado || d.role || (roleDoc?.role === 'admin' ? 'Administrador' : 'Especialista'),
          modalidad: d.modalidad || roleDoc?.modalidad || 'EBR',
          reis: Array.isArray(d.reis) ? d.reis.join(', ') : (d.reis || roleDoc?.reis || 'TODAS'),
          tipo: tipo,
          statusKey: statusKey,
          statusBadgeHtml: statusBadgeHtml,
          detalle: d.detalle || (tipo === 'REGISTRO_NUEVO_USUARIO' ? 'Solicitud de registro web con código OTP' : 'Actividad de usuario')
        });
      }
    });

    // 4.2. Agregar verificaciones que no tengan registro en logActividades
    verifsMap.forEach((v, email) => {
      const alreadyHas = allEvents.some(e => e.email === email && e.tipo === 'REGISTRO_NUEVO_USUARIO');
      if (!alreadyHas) {
        const roleDoc = rolesMap.get(email);
        const t = v.createdAt || Date.now();
        const fechaD = new Date(t);
        const isVerif = v.estado === 'verificado' || (roleDoc && roleDoc.estadoVerificacion === 'verificado');
        const isRevoked = roleDoc && (roleDoc.eliminado || roleDoc.estado === 'revocado');

        let statusKey = isVerif ? 'verificado' : 'pendiente';
        let statusBadgeHtml = isVerif
          ? '<span class="histBadge histBadgeVerificado">Verificado ✓</span>'
          : '<span class="histBadge histBadgePendiente">Pendiente OTP ⏳</span>';

        if (isRevoked) {
          statusKey = 'revocado';
          statusBadgeHtml = '<span class="histBadge histBadgeRevocado">Revocado 🚫</span>';
        }

        allEvents.push({
          id: v.id || ('verif_' + email),
          timestamp: t,
          fechaStr: `${fechaD.toLocaleDateString('es-PE')} ${fechaD.toLocaleTimeString('es-PE')}`,
          email: email,
          nombre: roleDoc?.nombre || '—',
          rol: roleDoc?.role === 'admin' ? 'Administrador' : 'Especialista',
          modalidad: roleDoc?.modalidad || 'EBR',
          reis: Array.isArray(roleDoc?.reis) ? roleDoc.reis.join(', ') : (roleDoc?.reis || 'TODAS'),
          tipo: 'REGISTRO_NUEVO_USUARIO',
          statusKey: statusKey,
          statusBadgeHtml: statusBadgeHtml,
          detalle: `Verificación OTP institucional (${v.estado || 'pendiente'})`
        });
      }
    });

    // 4.3. Agregar cuentas existentes en roles que fueron creadas directamente
    rawRoles.forEach(r => {
      const email = (r.email || r.id || '').trim().toLowerCase();
      if (!email) return;
      const alreadyHas = allEvents.some(e => e.email === email);
      if (!alreadyHas) {
        const isRevoked = r.eliminado === true || r.estado === 'revocado';
        const t = r.createdAt || Date.now();
        const fechaD = new Date(t);

        allEvents.push({
          id: r.id,
          timestamp: t,
          fechaStr: `${fechaD.toLocaleDateString('es-PE')} ${fechaD.toLocaleTimeString('es-PE')}`,
          email: email,
          nombre: r.nombre || '—',
          rol: r.role === 'admin' ? 'Administrador' : 'Especialista',
          modalidad: r.modalidad || 'EBR',
          reis: Array.isArray(r.reis) ? r.reis.join(', ') : (r.reis || 'TODAS'),
          tipo: 'ALTA_SISTEMA',
          statusKey: isRevoked ? 'revocado' : 'verificado',
          statusBadgeHtml: isRevoked
            ? '<span class="histBadge histBadgeRevocado">Revocado 🚫</span>'
            : '<span class="histBadge histBadgeVerificado">Activo ✓</span>',
          detalle: r.creadoPor ? `Creado por ${r.creadoPor}` : 'Cuenta base del sistema'
        });
      }
    });

    // Ordenar cronológicamente descendente (más recientes primero)
    allEvents.sort((a, b) => b.timestamp - a.timestamp);

    // Métricas del Historial
    const totalEvents = allEvents.length;
    const verifiedEvents = allEvents.filter(e => e.statusKey === 'verificado').length;
    const pendingEvents = allEvents.filter(e => e.statusKey === 'pendiente').length;
    const revokedEvents = allEvents.filter(e => e.statusKey === 'revocado').length;

    // Renderizar cuerpo del modal con datos cargados
    contentArea.style.padding = '18px 24px';
    contentArea.style.alignItems = 'stretch';
    contentArea.style.justifyContent = 'flex-start';

    contentArea.innerHTML = `
      <style>
        .histBadge {
          padding: 3px 8px;
          border-radius: 12px;
          font-size: 11px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .histBadgeVerificado { background: #DCFCE7; color: #15803D; border: 1px solid #BBF7D0; }
        .histBadgePendiente { background: #FEF3C7; color: #B45309; border: 1px solid #FDE68A; }
        .histBadgeRevocado { background: #FEE2E2; color: #B91C1C; border: 1px solid #FECACA; }
        .histBadgeAdmin { background: #E0E7FF; color: #4338CA; border: 1px solid #C7D2FE; }
        .histKpiGrid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
          margin-bottom: 16px;
        }
        @media (max-width: 768px) {
          .histKpiGrid { grid-template-columns: repeat(2, 1fr); }
        }
        .histKpiCard {
          background: #F8FAFC;
          border: 1px solid var(--border);
          border-radius: 8px;
          padding: 10px 14px;
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .histKpiNum {
          font-size: 20px;
          font-weight: 700;
          color: var(--navy-900);
          line-height: 1;
        }
        .histKpiLbl {
          font-size: 11px;
          color: var(--text-600);
          text-transform: uppercase;
          font-weight: 600;
          margin-top: 2px;
        }
        .histSearchInput {
          padding: 8px 12px 8px 32px;
          border: 1px solid var(--border);
          border-radius: 6px;
          font-size: 13px;
          flex: 1;
          min-width: 200px;
        }
        .histSelect {
          padding: 8px 12px;
          border: 1px solid var(--border);
          border-radius: 6px;
          font-size: 13px;
          background: #FFFFFF;
          color: var(--navy-900);
        }
        .histTable th {
          position: sticky;
          top: 0;
          background: #F1F5F9;
          z-index: 2;
          font-size: 12px;
          font-weight: 700;
          color: var(--navy-900);
          border-bottom: 2px solid var(--border);
        }
        .histTable td {
          font-size: 12.5px;
          border-bottom: 1px solid #F1F5F9;
        }
      </style>

      <!-- Resumen KPI de la Bitácora -->
      <div class="histKpiGrid">
        <div class="histKpiCard">
          <span style="font-size:22px">📋</span>
          <div>
            <div class="histKpiNum">${totalEvents}</div>
            <div class="histKpiLbl">Total Registros</div>
          </div>
        </div>
        <div class="histKpiCard" style="border-left:3px solid #16A34A">
          <span style="font-size:22px">✅</span>
          <div>
            <div class="histKpiNum" style="color:#16A34A">${verifiedEvents}</div>
            <div class="histKpiLbl">Verificados / Activos</div>
          </div>
        </div>
        <div class="histKpiCard" style="border-left:3px solid #D97706">
          <span style="font-size:22px">⏳</span>
          <div>
            <div class="histKpiNum" style="color:#D97706">${pendingEvents}</div>
            <div class="histKpiLbl">Pendientes OTP</div>
          </div>
        </div>
        <div class="histKpiCard" style="border-left:3px solid #DC2626">
          <span style="font-size:22px">🚫</span>
          <div>
            <div class="histKpiNum" style="color:#DC2626">${revokedEvents}</div>
            <div class="histKpiLbl">Cuentas Revocadas</div>
          </div>
        </div>
      </div>

      <!-- Barra de Filtros y Búsqueda -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:10px;flex:1;flex-wrap:wrap">
          <div style="position:relative;flex:1;min-width:240px">
            <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);font-size:13px;color:var(--text-400)">🔍</span>
            <input type="text" id="histSearchInput" class="histSearchInput" placeholder="Buscar por correo, nombre o detalle..." />
          </div>
          <select id="histStatusFilter" class="histSelect">
            <option value="all">Todos los estados</option>
            <option value="verificado">Solo Verificados / Activos</option>
            <option value="pendiente">Solo Pendientes de OTP</option>
            <option value="revocado">Solo Cuentas Revocadas</option>
          </select>
        </div>
        <div>
          <button type="button" id="btnExportHistorialCsv" class="btn secondary" style="font-size:12.5px;padding:8px 14px;display:inline-flex;align-items:center;gap:6px">
            <span>⬇</span> <span>Exportar a CSV</span>
          </button>
        </div>
      </div>

      <!-- Tabla de Eventos con Scroll -->
      <div style="flex:1;overflow-y:auto;border:1px solid var(--border);border-radius:8px;max-height:48vh;background:#FFFFFF">
        <table class="histTable" style="width:100%;border-collapse:collapse;text-align:left">
          <thead>
            <tr>
              <th style="padding:10px 14px">Fecha / Hora</th>
              <th style="padding:10px 14px">Usuario / Correo</th>
              <th style="padding:10px 14px">Nombre / Especialista</th>
              <th style="padding:10px 14px">Rol / REI</th>
              <th style="padding:10px 14px;text-align:center">Estado</th>
              <th style="padding:10px 14px">Acción / Detalle</th>
            </tr>
          </thead>
          <tbody id="histTableBody">
            <!-- Filas inyectadas dinámicamente -->
          </tbody>
        </table>
      </div>
    `;

    const tableBody = contentArea.querySelector('#histTableBody');
    const searchHistInput = contentArea.querySelector('#histSearchInput');
    const filterHistSelect = contentArea.querySelector('#histStatusFilter');
    const btnExportCsv = contentArea.querySelector('#btnExportHistorialCsv');

    // Función para renderizar filas filtradas
    const renderFilteredHistory = () => {
      const q = (searchHistInput?.value || '').trim().toLowerCase();
      const statusF = filterHistSelect?.value || 'all';

      const filtered = allEvents.filter(ev => {
        const matchesQ = !q || ev.email.toLowerCase().includes(q) || ev.nombre.toLowerCase().includes(q) || ev.detalle.toLowerCase().includes(q);
        const matchesStatus = statusF === 'all' || ev.statusKey === statusF;
        return matchesQ && matchesStatus;
      });

      footerCounter.textContent = `Mostrando ${filtered.length} de ${allEvents.length} registros auditados.`;

      if (filtered.length === 0) {
        tableBody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align:center;padding:32px 14px;color:var(--text-600)">
              <div style="font-size:22px;margin-bottom:6px">🔍</div>
              No se encontraron registros que coincidan con los filtros aplicados.
            </td>
          </tr>
        `;
        return;
      }

      tableBody.innerHTML = filtered.map(ev => `
        <tr style="transition:background 0.15s" onmouseover="this.style.background='#F8FAFC'" onmouseout="this.style.background='transparent'">
          <td style="padding:10px 14px;white-space:nowrap;color:var(--navy-900);font-weight:600;font-size:12px">
            ${esc(ev.fechaStr)}
          </td>
          <td style="padding:10px 14px;font-weight:600;color:var(--navy-900)">
            ${esc(ev.email)}
          </td>
          <td style="padding:10px 14px;color:var(--text-600)">
            ${esc(ev.nombre)}
          </td>
          <td style="padding:10px 14px;font-size:12px;color:var(--text-600)">
            <strong>${esc(ev.rol)}</strong>
            <div style="font-size:11px;color:var(--text-400)">Mod: ${esc(ev.modalidad)} • REI: ${esc(ev.reis)}</div>
          </td>
          <td style="padding:10px 14px;text-align:center">
            ${ev.statusBadgeHtml}
          </td>
          <td style="padding:10px 14px;color:var(--text-600);font-size:12px">
            ${esc(ev.detalle)}
          </td>
        </tr>
      `).join('');
    };

    // Listeners de búsqueda y filtrado
    searchHistInput.addEventListener('input', renderFilteredHistory);
    filterHistSelect.addEventListener('change', renderFilteredHistory);

    // Exportación a CSV
    btnExportCsv.addEventListener('click', () => {
      const q = (searchHistInput?.value || '').trim().toLowerCase();
      const statusF = filterHistSelect?.value || 'all';

      const dataToExport = allEvents.filter(ev => {
        const matchesQ = !q || ev.email.toLowerCase().includes(q) || ev.nombre.toLowerCase().includes(q) || ev.detalle.toLowerCase().includes(q);
        const matchesStatus = statusF === 'all' || ev.statusKey === statusF;
        return matchesQ && matchesStatus;
      });

      if (!dataToExport.length) {
        showToast('No hay registros para exportar con los filtros actuales.');
        return;
      }

      const headers = ['Fecha y Hora', 'Correo Institucional', 'Nombre', 'Rol', 'Modalidad', 'REIs', 'Estado', 'Detalle'];
      const csvRows = [headers.join(';')];

      dataToExport.forEach(row => {
        const line = [
          `"${row.fechaStr}"`,
          `"${row.email.replace(/"/g, '""')}"`,
          `"${row.nombre.replace(/"/g, '""')}"`,
          `"${row.rol.replace(/"/g, '""')}"`,
          `"${row.modalidad.replace(/"/g, '""')}"`,
          `"${row.reis.replace(/"/g, '""')}"`,
          `"${row.statusKey.toUpperCase()}"`,
          `"${row.detalle.replace(/"/g, '""')}"`
        ];
        csvRows.push(line.join(';'));
      });

      // Añadir BOM (\uFEFF) para garantizar compatibilidad con acentos y tildes en Microsoft Excel
      const csvContent = '\uFEFF' + csvRows.join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `UGEL03_Historial_Usuarios_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      showToast(`Exportados ${dataToExport.length} registros a formato CSV.`);
    });

    // Renderizar inicialmente
    renderFilteredHistory();

  } catch (err) {
    console.error('Error al cargar historial de usuarios:', err);
    contentArea.innerHTML = `
      <div style="text-align:center;padding:36px 20px;color:var(--danger)">
        <div style="font-size:32px;margin-bottom:8px">⚠️</div>
        <strong>No se pudo cargar la bitácora de usuarios.</strong>
        <p style="font-size:12.5px;color:var(--text-600);margin:8px 0 0">${esc(err.message || 'Error de conexión con la base de datos')}</p>
      </div>
    `;
    footerCounter.textContent = 'Error al consultar Firestore.';
  }
}

/**
 * Diálogo Modal para Crear Nuevo Usuario en Firebase Auth + Firestore
 */
/**
 * Renderiza el bloque de previsualización dinámica de instituciones educativas en la jurisdicción del especialista
 * respetando las reglas de EBR (por REI), EBE (toda UGEL 03) y JEC (toda UGEL 03).
 */
/**
 * Genera el texto resumen para el botón desplegable de REDes Educativas
 */
function getReisSummaryText(selectedReis) {
  if (!selectedReis || selectedReis.length === 0) return 'Seleccionar REDes Educativas...';
  if (selectedReis.length === 16) return 'Todas las REDes (16 REIs) ✓';
  if (selectedReis.length <= 3) return selectedReis.map(r => `REI ${r}`).join(', ');
  return `${selectedReis.length} REDes (${selectedReis.slice(0, 2).map(r => `REI ${r}`).join(', ')}...)`;
}

/**
 * Renderiza el bloque de previsualización dinámica de instituciones educativas en la jurisdicción del especialista
 * respetando las reglas de EBR (por REI), EBE (toda UGEL 03) y JEC (toda UGEL 03),
 * con casillas (checkboxes) individuales para que el administrador pueda seleccionar
 * específicamente qué colegios de esos REIs/modalidades estarán a cargo del especialista.
 */
function renderJurisdictionPreviewHtml(allColegios = [], selectedMods = [], selectedReis = [], selectedColIdsSet = null) {
  if (!selectedMods || selectedMods.length === 0) {
    return `
      <div style="background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:8px;padding:12px;text-align:center;color:#64748B;font-size:12px">
        💡 Selecciona al menos una modalidad para previsualizar los colegios asignados.
      </div>
    `;
  }

  const hasEbr = selectedMods.includes('EBR');
  const hasEbe = selectedMods.includes('EBE');
  const hasJec = selectedMods.includes('JEC');

  if (hasEbr && (!selectedReis || selectedReis.length === 0)) {
    return `
      <div style="background:#FEF3C7;border:1px dashed #F59E0B;border-radius:8px;padding:12px;text-align:center;color:#92400E;font-size:12px">
        ⚠️ Despliega el botón de REDes y selecciona al menos una REI para cargar los colegios EBR.
      </div>
    `;
  }

  const matched = computeJurisdictionColegios(allColegios, selectedMods, selectedReis);
  const total = matched.length;

  const countJec = matched.filter(c => Boolean(c.esJec || c.es_jec || String(c.modelo || '').toUpperCase() === 'JEC' || String(c.modalidad || '').toUpperCase().includes('JEC'))).length;
  const countEbe = matched.filter(c => {
    const mod = String(c.modalidad || '').toUpperCase();
    const name = String(c.ie || '').toUpperCase();
    return mod.includes('EBE') || mod.includes('CEBE') || mod.includes('PRITE') || mod.includes('ESPECIAL') || name.includes('CEBE') || name.includes('PRITE');
  }).length;
  const countEbr = total - countJec - countEbe;

  const badges = [];
  if (hasEbr) badges.push(`<span style="background:#E0E7FF;color:#3730A3;font-size:11px;font-weight:700;padding:2px 7px;border-radius:12px">EBR: ${Math.max(0, countEbr)} II.EE. (REI ${selectedReis.join(', ')})</span>`);
  if (hasEbe) badges.push(`<span style="background:#FCE7F3;color:#9D174D;font-size:11px;font-weight:700;padding:2px 7px;border-radius:12px">EBE/PRITE: ${countEbe} II.EE. (Toda UGEL 03)</span>`);
  if (hasJec) badges.push(`<span style="background:#FEF3C7;color:#92400E;font-size:11px;font-weight:700;padding:2px 7px;border-radius:12px">JEC: ${countJec} II.EE. (Toda UGEL 03)</span>`);

  let itemsHtml = '';
  let selectedCount = 0;

  if (total === 0) {
    itemsHtml = `<div style="padding:12px;text-align:center;color:#94A3B8;font-size:11.5px">No se encontraron instituciones educativas con la selección actual.</div>`;
  } else {
    itemsHtml = matched.map(c => {
      const colKey = String(c.id || c.codigoLocal || c.codigoModular || c.ie);
      const isChecked = selectedColIdsSet ? selectedColIdsSet.has(colKey) : true;
      if (isChecked) selectedCount++;

      const reiStr = normalizeReiNumber(c.rei || c.red) || '--';
      const colMod = String(c.modalidad || '').toUpperCase();
      const colName = String(c.ie || '').toUpperCase();
      const isJec = Boolean(c.esJec || c.es_jec || String(c.modelo || '').toUpperCase() === 'JEC' || colMod.includes('JEC'));
      const isEbe = Boolean(colMod.includes('EBE') || colMod.includes('CEBE') || colMod.includes('PRITE') || colMod.includes('ESPECIAL') || colName.includes('CEBE') || colName.includes('PRITE'));
      
      let tagLabel = 'EBR';
      let tagBg = '#E0E7FF';
      let tagColor = '#3730A3';
      if (isJec) {
        tagLabel = 'JEC';
        tagBg = '#FEF3C7';
        tagColor = '#92400E';
      } else if (isEbe) {
        tagLabel = colName.includes('PRITE') ? 'PRITE' : 'CEBE';
        tagBg = '#FCE7F3';
        tagColor = '#9D174D';
      }

      return `
        <label class="jurisdictionColItemRow" style="display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border-bottom:1px solid #F1F5F9;font-size:11.5px;cursor:pointer;background:${isChecked ? '#F8FAFC' : '#FFFFFF'};transition:background 0.15s">
          <div style="display:flex;align-items:center;gap:7px;overflow:hidden;margin-right:6px">
            <input type="checkbox" class="cbJurisdictionCol" data-colid="${esc(colKey)}" ${isChecked ? 'checked' : ''} style="width:15px;height:15px;accent-color:var(--primary);cursor:pointer;flex-shrink:0">
            <span style="font-size:10px;font-weight:700;padding:2px 5px;background:#E2E8F0;border-radius:4px;color:#334155;white-space:nowrap">REI ${esc(reiStr)}</span>
            <span style="color:#0F172A;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(c.ie)}">${esc(c.ie)}</span>
            <span style="font-size:10.5px;color:#64748B;white-space:nowrap">(${esc(c.codigoLocal || c.codigoModular || '')})</span>
          </div>
          <span style="font-size:10px;padding:1px 6px;border-radius:4px;font-weight:700;background:${tagBg};color:${tagColor};white-space:nowrap">${tagLabel}</span>
        </label>
      `;
    }).join('');
  }

  const isMultiScope = selectedMods.length > 1 || (hasEbr && selectedReis.length > 1);

  return `
    <div style="border:1px solid #E2E8F0;border-radius:8px;background:#FFFFFF;overflow:hidden">
      <div style="background:#F8FAFC;padding:8px 12px;border-bottom:1px solid #E2E8F0;display:flex;flex-direction:column;gap:6px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
          <div style="font-size:12px;font-weight:700;color:#0F172A;display:flex;align-items:center;gap:6px">
            <span>🏛️</span>
            <span>Instituciones a su cargo (<span class="countColsSelected">${selectedCount}</span> de ${total})</span>
          </div>
          <div style="display:flex;gap:4px">
            <button type="button" class="btnSelectAllJurisdictionCols btn secondary" style="padding:1px 6px;font-size:10.5px">Todos</button>
            <button type="button" class="btnDeselectAllJurisdictionCols btn secondary" style="padding:1px 6px;font-size:10.5px">Ninguno</button>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:4px">
          ${badges.join('')}
        </div>
        ${isMultiScope ? `
          <div style="font-size:11px;color:#0369A1;background:#EFF6FF;padding:4px 8px;border-radius:5px;border:1px solid #BFDBFE;line-height:1.35">
            ☑️ <strong>Asignación personalizada:</strong> Puedes marcar o desmarcar individualmente qué colegios estarán a cargo de este especialista.
          </div>
        ` : ''}
      </div>
      <div style="max-height:150px;overflow-y:auto;padding:2px 0" class="jurisdictionColsScroll">
        ${itemsHtml}
      </div>
    </div>
  `;
}

function makeRespDocIdFromUser(correo, nombre) {
  const base = (correo || nombre || '').trim().toLowerCase();
  let id = normalizeText(base)
    .replace(/[\/\s\\#?%*:[\]@.]/g, '_')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  if (!id || id.startsWith('__')) id = ('resp_' + id).replace(/^_+|_+$/g, '').slice(0, 120);
  return id || ('resp_' + Date.now());
}

function findLinkedResponsable(userDoc, state) {
  const emailNorm = normalizeText(userDoc?.email || userDoc?.correo || '');
  const nameNorm = normalizeText(userDoc?.nombre || userDoc?.nombresApellidos || '');
  const pool = [...(Array.isArray(state?._rawResponsables) ? state._rawResponsables : []), ...(Array.isArray(state?.responsables) ? state.responsables : [])];
  return pool.find(r =>
    r && (
      (userDoc?.responsableId && r.id === userDoc.responsableId) ||
      (userDoc?.id && r.uid === userDoc.id) ||
      (emailNorm && normalizeText(r.correo || '') === emailNorm) ||
      (nameNorm && normalizeText(r.nombresApellidos || '') === nameNorm)
    )
  ) || null;
}

/**
 * Sincroniza los datos de un usuario (especialista/responsable) con la colección `responsables`
 * evitando duplicados y preservando los datos existentes en el directorio de Responsables.
 */
async function syncUserToResponsable(userDoc, extraFields = {}, state = null, dbNs = null) {
  if (!userDoc || !dbNs) return null;
  const linked = findLinkedResponsable(userDoc, state);
  const shouldSync = Boolean(
    extraFields.syncAsResponsable === true ||
    linked ||
    userDoc.role !== 'admin' ||
    userDoc.userType === 'especialista'
  );
  if (!shouldSync) return null;

  const nombre = (extraFields.nombre ?? userDoc.nombre ?? userDoc.nombresApellidos ?? linked?.nombresApellidos ?? '').trim();
  const correo = (extraFields.correo ?? userDoc.email ?? userDoc.correo ?? linked?.correo ?? '').trim();
  if (!nombre && !correo) return null;

  const isRealDoc = linked && linked.id && !String(linked.id).startsWith('usr_');
  const respId = isRealDoc ? linked.id : makeRespDocIdFromUser(correo, nombre);
  const now = Number(extraFields.now || userDoc.actualizadoEn || Date.now());

  const rawRedInput = extraFields.red !== undefined
    ? extraFields.red
    : (linked?.red || (Array.isArray(userDoc.reis)
      ? (userDoc.reis.includes('TODAS') ? (String(userDoc.modalidad || '').toUpperCase().includes('JEC') ? 'JEC' : 'TODAS') : userDoc.reis.join(', '))
      : ''));
  const normalizedRed = normalizeReiList(rawRedInput) || String(rawRedInput || '').trim();

  const rawModInput = extraFields.modalidad !== undefined
    ? extraFields.modalidad
    : (linked?.modalidad || userDoc.modalidades || userDoc.modalidad || 'EBR');
  const normalizedMod = normalizeResponsableModalidad(rawModInput, {
    red: normalizedRed,
    especialista: extraFields.especialista ?? linked?.especialista ?? userDoc.especialista,
    cargo: extraFields.cargo ?? linked?.cargo ?? userDoc.cargo,
    correo
  });

  const colegiosArr = Array.isArray(extraFields.colegios)
    ? extraFields.colegios
    : (Array.isArray(linked?.colegios) && linked.colegios.length ? linked.colegios : (Array.isArray(userDoc.colegios) ? userDoc.colegios.filter(x => x !== 'TODAS' && x !== 'TODOS') : []));

  const respDocData = cleanForFirestore({
    uid: userDoc.id || linked?.uid || '',
    dni: (extraFields.dni ?? userDoc.dni ?? linked?.dni ?? '').trim(),
    red: normalizedRed,
    distrito: (extraFields.distrito ?? linked?.distrito ?? userDoc.distrito ?? 'UGEL 03').trim(),
    especialista: (extraFields.especialista ?? linked?.especialista ?? userDoc.especialista ?? 'Especialista Pedagógico').trim(),
    nombresApellidos: nombre || linked?.nombresApellidos || correo,
    cargo: (extraFields.cargo ?? linked?.cargo ?? userDoc.cargo ?? 'Especialista').trim(),
    modalidad: normalizedMod,
    celular: (extraFields.celular ?? userDoc.celular ?? userDoc.telefono ?? linked?.celular ?? '').trim(),
    correo: correo,
    colegios: colegiosArr,
    updatedAt: now,
    createdAt: linked?.createdAt || userDoc.createdAt || now
  });

  await dbNs.collection('responsables').doc(respId).set(respDocData, { merge: true });
  await dbNs.collection('roles').doc(userDoc.id).set({ responsableId: respId }, { merge: true }).catch(() => {});

  const mergedDupIds = (linked && Array.isArray(linked._mergedIds))
    ? linked._mergedIds.filter(dupId => dupId && dupId !== respId && !String(dupId).startsWith('usr_'))
    : [];
  for (const dupId of mergedDupIds) {
    await dbNs.collection('responsables').doc(dupId).delete().catch(() => {});
  }

  if (state) {
    if (!Array.isArray(state._rawResponsables)) state._rawResponsables = (state.responsables || []).slice();
    if (mergedDupIds.length) {
      state._rawResponsables = state._rawResponsables.filter(r => !mergedDupIds.includes(r.id));
    }
    const rawIdx = state._rawResponsables.findIndex(r => r.id === respId);
    if (rawIdx >= 0) state._rawResponsables[rawIdx] = { ...state._rawResponsables[rawIdx], ...respDocData, id: respId };
    else state._rawResponsables.push({ ...respDocData, id: respId });

    state.responsables = mergeAndDeduplicateResponsables(state._rawResponsables, state.roles || [], null);
    try { localStorage.setItem('agebre_cache_responsables', JSON.stringify(state.responsables)); } catch (_) {}
  }
  return respId;
}

/**
 * Modal de edición completa de datos del usuario (Admin), sincronizado con Responsables sin duplicar.
 */
export function openEditUserDataModal(userDoc, dbNs, currentUser, stateOrOnComplete, onCompleteCb) {
  const existingModal = document.getElementById('editUserDataModalOverlay');
  if (existingModal) existingModal.remove();

  lockBodyScroll();

  const state = (typeof stateOrOnComplete === 'object' && stateOrOnComplete !== null)
    ? stateOrOnComplete
    : (typeof window !== 'undefined' ? window.state : {});
  const onComplete = (typeof stateOrOnComplete === 'function') ? stateOrOnComplete : onCompleteCb;

  const isSelf = currentUser && (userDoc.id === currentUser.uid || (userDoc.email && userDoc.email.toLowerCase() === (currentUser.email || '').toLowerCase()));
  const linkedResp = findLinkedResponsable(userDoc, state);

  const initNombre = (userDoc.nombre || userDoc.nombresApellidos || linkedResp?.nombresApellidos || '').trim();
  const initEmail = (userDoc.email || linkedResp?.correo || '').trim();
  const initDni = (userDoc.dni || linkedResp?.dni || '').trim();
  const initCelular = (userDoc.celular || userDoc.telefono || linkedResp?.celular || '').trim();
  const initCargo = (linkedResp?.cargo || userDoc.cargo || '').trim();
  const initEsp = (linkedResp?.especialista || userDoc.especialista || '').trim();
  const initDistrito = (linkedResp?.distrito || userDoc.distrito || '').trim();
  const initRed = (linkedResp?.red || (Array.isArray(userDoc.reis) ? userDoc.reis.join(', ') : (userDoc.reis || ''))).trim();
  const initRole = userDoc.role || 'general';

  const normalizedMod = normalizeResponsableModalidad(
    linkedResp?.modalidad || userDoc.modalidades || userDoc.modalidad || 'EBR',
    { red: initRed, especialista: initEsp, cargo: initCargo, correo: initEmail }
  ).toUpperCase();
  const hasModEbr = normalizedMod.includes('EBR') || normalizedMod === 'TODAS';
  const hasModEbe = normalizedMod.includes('EBE') || normalizedMod === 'TODAS';
  const hasModJec = normalizedMod.includes('JEC') || normalizedMod === 'TODAS';

  const overlay = document.createElement('div');
  overlay.className = 'downloadModalOverlay';
  overlay.id = 'editUserDataModalOverlay';

  overlay.innerHTML = `
    <div class="downloadModalCard" style="max-width:600px;background:#FFFFFF;border-radius:14px;box-shadow:0 20px 40px rgba(11,27,54,0.3);overflow:hidden">
      <div class="downloadModalHeader" style="background:var(--navy-900);color:#FFFFFF;padding:16px 20px">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:20px">✏️</span>
          <div>
            <h3 style="margin:0;font-size:16px;font-weight:700;color:#FFFFFF">Editar Datos de Usuario y Responsable</h3>
            <p style="margin:2px 0 0;font-size:12px;color:rgba(255,255,255,0.75)">
              Actualización unificada de cuenta (${esc(userDoc.email || userDoc.id)}) y directorio de Responsables
            </p>
          </div>
        </div>
        <button type="button" class="closeDownloadModal" id="btnCloseModalEditUserData" style="color:#FFFFFF;opacity:0.85" title="Cerrar">✕</button>
      </div>

      <div class="downloadModalBody" style="padding:20px;max-height:78vh;overflow-y:auto">
        <form id="editUserDataForm" style="display:grid;grid-template-columns:1fr 1fr;gap:12px" onsubmit="return false;">
          <div style="grid-column:span 2;display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">Nombres y Apellidos completos <span style="color:var(--danger)">*</span></label>
            <input type="text" id="eud_nombre" value="${esc(initNombre)}" required placeholder="Ej. Fanny Liliana Arias Quiróz" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13.5px" />
          </div>

          <div style="grid-column:span 2;display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">Correo Institucional / Contacto <span style="color:var(--danger)">*</span></label>
            <input type="email" id="eud_email" value="${esc(initEmail)}" required placeholder="usuario@ugel03.gob.pe" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13.5px" />
            <small style="font-size:11px;color:var(--text-600)">Se refleja en la ficha, directorio de Responsables y perfil sin duplicar registros.</small>
          </div>

          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">DNI</label>
            <input type="text" id="eud_dni" maxlength="12" value="${esc(initDni)}" placeholder="8 dígitos" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13.5px" />
          </div>

          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">N.° Celular</label>
            <input type="text" id="eud_celular" value="${esc(initCelular)}" placeholder="Ej. 958032250" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13.5px" />
          </div>

          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">Cargo oficial</label>
            <input type="text" id="eud_cargo" value="${esc(initCargo)}" placeholder="Ej. Especialista / Coordinadora" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13.5px" />
          </div>

          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">Especialista responsable / Área</label>
            <input type="text" id="eud_especialista" value="${esc(initEsp)}" placeholder="Ej. Especialista Pedagógico" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13.5px" />
          </div>

          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">Distrito(s)</label>
            <input type="text" id="eud_distrito" value="${esc(initDistrito)}" placeholder="Ej. BREÑA, LIMA o UGEL 03" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13.5px" />
          </div>

          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">RED / REI asignada(s)</label>
            <input type="text" id="eud_red" value="${esc(initRed)}" placeholder="Ej. 01, 08 o JEC o TODAS" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13.5px" />
          </div>

          <div style="grid-column:span 2;display:flex;flex-direction:column;gap:6px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">Modalidad(es) asignadas</label>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
              <label style="display:flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid var(--border);border-radius:8px;background:#F8FAFC;cursor:pointer;font-size:12.5px;font-weight:600">
                <input type="checkbox" class="eud_mod_cb" value="EBR" ${hasModEbr ? 'checked' : ''} style="width:15px;height:15px"> EBR (Directo REI)
              </label>
              <label style="display:flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid var(--border);border-radius:8px;background:#F8FAFC;cursor:pointer;font-size:12.5px;font-weight:600">
                <input type="checkbox" class="eud_mod_cb" value="EBE" ${hasModEbe ? 'checked' : ''} style="width:15px;height:15px"> EBE (Secundario)
              </label>
              <label style="display:flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid var(--border);border-radius:8px;background:#F8FAFC;cursor:pointer;font-size:12.5px;font-weight:600">
                <input type="checkbox" class="eud_mod_cb" value="JEC" ${hasModJec ? 'checked' : ''} style="width:15px;height:15px"> JEC (Secundario)
              </label>
            </div>
          </div>

          <div style="grid-column:span 2;display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;font-weight:700;color:var(--navy-900)">Rol en el sistema</label>
            <select id="eud_role" ${isSelf ? 'disabled title="No puedes cambiar el rol de tu propia sesión activa"' : ''} style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13.5px;background:#FFFFFF">
              <option value="general"${initRole === 'general' ? ' selected' : ''}>General (Especialista)</option>
              <option value="admin"${initRole === 'admin' ? ' selected' : ''}>Administrador (Control total)</option>
            </select>
          </div>

          <div style="grid-column:span 2">
            <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--navy-900);font-weight:600;cursor:pointer">
              <input type="checkbox" id="eud_sync_resp" ${linkedResp || initRole !== 'admin' ? 'checked' : ''} style="width:15px;height:15px">
              Reflejar / actualizar en la sección Responsables (sin duplicar registro)
            </label>
          </div>

          <div id="eudErrorAlert" style="grid-column:span 2;display:none;background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;border-radius:8px;padding:10px 12px;font-size:12.5px"></div>
        </form>
      </div>

      <div class="downloadModalFooter" style="padding:14px 20px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn secondary" id="btnCancelEditUserData">Cancelar</button>
        <button type="button" class="btn" id="btnSaveEditUserData" style="background:var(--navy-900);border-color:var(--navy-900);color:#FFFFFF">💾 Guardar Cambios</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const closeModal = () => {
    overlay.remove();
    unlockBodyScroll();
  };

  overlay.querySelector('#btnCloseModalEditUserData')?.addEventListener('click', closeModal);
  overlay.querySelector('#btnCancelEditUserData')?.addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });

  const saveBtn = overlay.querySelector('#btnSaveEditUserData');
  const errEl = overlay.querySelector('#eudErrorAlert');

  saveBtn?.addEventListener('click', async () => {
    errEl.style.display = 'none';
    const nombre = (overlay.querySelector('#eud_nombre')?.value || '').trim();
    const email = (overlay.querySelector('#eud_email')?.value || '').trim();
    const dni = (overlay.querySelector('#eud_dni')?.value || '').trim();
    const celular = (overlay.querySelector('#eud_celular')?.value || '').trim();
    const cargo = (overlay.querySelector('#eud_cargo')?.value || '').trim();
    const especialista = (overlay.querySelector('#eud_especialista')?.value || '').trim();
    const distrito = (overlay.querySelector('#eud_distrito')?.value || '').trim();
    const redRaw = (overlay.querySelector('#eud_red')?.value || '').trim();
    const newRole = overlay.querySelector('#eud_role')?.value || initRole;
    const selectedMods = Array.from(overlay.querySelectorAll('.eud_mod_cb:checked')).map(cb => cb.value);
    const syncRespChecked = Boolean(overlay.querySelector('#eud_sync_resp')?.checked);

    if (!nombre) {
      errEl.textContent = 'Ingresa los nombres y apellidos completos.';
      errEl.style.display = 'block';
      return;
    }
    if (!email || !email.includes('@')) {
      errEl.textContent = 'Ingresa un correo electrónico válido.';
      errEl.style.display = 'block';
      return;
    }

    const reiNums = (redRaw.match(/\d+/g) || []).map(normalizeReiNumber).filter(Boolean);
    const reisToSave = reiNums.length ? reiNums : (redRaw ? [redRaw.toUpperCase()] : (userDoc.reis || ['TODAS']));
    const modStr = selectedMods.join(', ') || userDoc.modalidad || 'EBR';
    const now = Date.now();

    try {
      saveBtn.disabled = true;
      saveBtn.textContent = '⏳ Guardando...';

      const rolePatch = {
        nombre,
        nombresApellidos: nombre,
        email,
        dni,
        celular,
        telefono: celular,
        cargo,
        especialista,
        distrito,
        red: normalizeReiList(redRaw) || redRaw,
        reis: reisToSave,
        modalidad: modStr,
        modalidades: selectedMods.length ? selectedMods : (userDoc.modalidades || []),
        role: isSelf ? initRole : newRole,
        userType: (isSelf ? initRole : newRole) === 'admin' ? 'coordinador' : 'especialista',
        actualizadoPor: currentUser?.email || 'admin',
        actualizadoEn: now
      };

      await dbNs.collection('roles').doc(userDoc.id).set(rolePatch, { merge: true });

      const updatedUserDoc = { ...userDoc, ...rolePatch };
      if (state && Array.isArray(state.roles)) {
        const idx = state.roles.findIndex(x => x.id === userDoc.id);
        if (idx >= 0) state.roles[idx] = updatedUserDoc;
        try { localStorage.setItem('agebre_cache_roles', JSON.stringify(state.roles)); } catch (_) {}
      }
      if (typeof window !== 'undefined' && window.state?.currentUserRoleDoc?.id === userDoc.id) {
        Object.assign(window.state.currentUserRoleDoc, rolePatch);
        try { sessionStorage.setItem('agebre_user_doc_' + userDoc.id, JSON.stringify(window.state.currentUserRoleDoc)); } catch (_) {}
      }

      if (syncRespChecked) {
        const respId = await syncUserToResponsable(updatedUserDoc, {
          syncAsResponsable: true,
          now,
          nombre,
          correo: email,
          dni,
          celular,
          cargo,
          especialista,
          distrito,
          red: redRaw,
          modalidad: selectedMods.length ? selectedMods.join(' / ') : modStr
        }, state, dbNs);

        if (respId && Array.isArray(state?.colegios)) {
          for (const col of state.colegios) {
            if (col.responsableId === respId && (col.responsable !== nombre || col.responsableEmail !== email)) {
              col.responsable = nombre;
              col.responsableEmail = email;
              col.updatedAt = now;
              dbNs.collection('colegios').doc(col.id).set({ responsable: nombre, responsableEmail: email, updatedAt: now }, { merge: true }).catch(() => {});
            }
          }
        }
      }

      try {
        await dbNs.collection('logActividades').add({
          tipo: 'EDICION_DATOS_USUARIO',
          usuarioUid: userDoc.id,
          usuarioEmail: email,
          usuarioNombre: nombre,
          modificadoPor: currentUser?.email || 'admin',
          timestamp: now,
          fecha: new Date().toISOString(),
          detalle: `Datos de usuario actualizados por ${currentUser?.email || 'admin'}: ${nombre} (${email}), Mod: [${modStr}], RED: [${redRaw || '—'}]`
        });
      } catch (_) {}

      showToast(`✓ Datos actualizados para ${nombre}.`);
      closeModal();
      if (typeof onComplete === 'function') onComplete();
    } catch (err) {
      console.error('Error al editar datos del usuario:', err);
      errEl.textContent = 'No se pudo guardar en Firestore: ' + (err.message || err);
      errEl.style.display = 'block';
      saveBtn.disabled = false;
      saveBtn.textContent = '💾 Guardar Cambios';
    }
  });
}

/**
 * Modal para modificar la jurisdicción (REIs y Modalidades) de un especialista desde la interfaz
 */
export function openEditUserJurisdictionModal(userDoc, dbNs, currentUser, stateOrOnComplete, onCompleteCb) {
  const existingModal = document.getElementById('editJurisdictionModalOverlay');
  if (existingModal) existingModal.remove();

  lockBodyScroll();

  const state = (typeof stateOrOnComplete === 'object' && stateOrOnComplete !== null) ? stateOrOnComplete : (typeof window !== 'undefined' ? window.state : {});
  const onComplete = (typeof stateOrOnComplete === 'function') ? stateOrOnComplete : onCompleteCb;
  let allColegios = (state?.colegios && state.colegios.length) ? state.colegios : (typeof window !== 'undefined' && window.state?.colegios) || [];
  if (!allColegios.length) {
    try {
      const stored = sessionStorage.getItem('agebre_cache_colegios') || localStorage.getItem('agebre_cache_colegios');
      if (stored) allColegios = JSON.parse(stored);
    } catch (_) {}
  }

  const rawMods = userDoc.modalidades || userDoc.modalidad || 'EBR';
  const userMods = Array.isArray(rawMods) ? rawMods : String(rawMods).split(/[,\s/]+/).map(s => s.trim().toUpperCase());
  
  const rawReis = userDoc.reis || ['01'];
  const userReis = Array.isArray(rawReis) ? rawReis.map(normalizeReiNumber) : String(rawReis).split(/[,\s/]+/).map(normalizeReiNumber);
  const isTodas = Array.isArray(rawReis) ? rawReis.includes('TODAS') : String(rawReis).toUpperCase().includes('TODAS');

  // Inicializar conjunto de colegios seleccionados si ya existían guardados
  let selectedColIdsSet = null;
  if (Array.isArray(userDoc.colegios) && userDoc.colegios.length > 0 && !userDoc.colegios.includes('TODAS') && !userDoc.colegios.includes('TODOS')) {
    selectedColIdsSet = new Set(userDoc.colegios.map(String));
  }

  const overlay = document.createElement('div');
  overlay.className = 'downloadModalOverlay';
  overlay.id = 'editJurisdictionModalOverlay';

  const reisNumbers = Array.from({ length: 16 }, (_, i) => String(i + 1).padStart(2, '0'));

  overlay.innerHTML = `
    <div class="downloadModalCard" style="max-width:560px;background:#FFFFFF;border-radius:14px;box-shadow:0 20px 40px rgba(11,27,54,0.3);overflow:hidden">
      <div class="downloadModalHeader" style="background:var(--navy-900);color:#FFFFFF;border-top-left-radius:14px;border-top-right-radius:14px;padding:16px 20px">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:22px">📍</span>
          <div>
            <h3 style="margin:0;font-size:16px;font-weight:700;color:#FFFFFF">Modificar Jurisdicción de Especialista</h3>
            <p style="margin:2px 0 0;font-size:12px;color:rgba(255,255,255,0.75)">
              Asignación de REDes y Modalidades para <strong>${esc(userDoc.email || userDoc.id)}</strong>
            </p>
          </div>
        </div>
        <button type="button" class="closeDownloadModal" id="btnCloseModalJurisdiction" style="color:#FFFFFF;opacity:0.8" title="Cerrar">✕</button>
      </div>

      <div class="downloadModalBody" style="padding:20px;max-height:78vh;overflow-y:auto">
        <form id="editJurisdictionForm" style="display:flex;flex-direction:column;gap:16px" onsubmit="return false;">
          
          <!-- Modalidad(es) -->
          <div style="display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <label style="font-size:13px;font-weight:700;color:var(--navy-900)">
                Modalidad(es) a su cargo <span style="color:var(--danger)">*</span>
              </label>
              <small style="color:var(--text-400);font-size:11px">Puede abarcar más de una (ej. EBR + EBE)</small>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px">
              <label style="display:flex;align-items:center;gap:6px;padding:8px 10px;background:#F8FAFC;border:1px solid var(--border);border-radius:8px;cursor:pointer">
                <input type="checkbox" name="editMod" value="EBR" ${userMods.includes('EBR') ? 'checked' : ''} style="accent-color:var(--primary);cursor:pointer">
                <span style="font-size:12.5px;font-weight:600;color:var(--navy-900)">EBR</span>
              </label>
              <label style="display:flex;align-items:center;gap:6px;padding:8px 10px;background:#F8FAFC;border:1px solid var(--border);border-radius:8px;cursor:pointer">
                <input type="checkbox" name="editMod" value="EBE" ${userMods.includes('EBE') ? 'checked' : ''} style="accent-color:var(--primary);cursor:pointer">
                <span style="font-size:12.5px;font-weight:600;color:var(--navy-900)">EBE</span>
              </label>
              <label style="display:flex;align-items:center;gap:6px;padding:8px 10px;background:#F8FAFC;border:1px solid var(--border);border-radius:8px;cursor:pointer">
                <input type="checkbox" name="editMod" value="JEC" ${userMods.includes('JEC') ? 'checked' : ''} style="accent-color:var(--primary);cursor:pointer">
                <span style="font-size:12.5px;font-weight:600;color:var(--navy-900)">JEC</span>
              </label>
            </div>
          </div>

          <!-- Contenedor dinámico con BOTÓN DESPLEGABLE de REDes Educativas (REI) -->
          <div id="editReiHostContainer" style="display:flex;flex-direction:column;gap:8px">
            <div id="editReiGridSection" style="display:flex;flex-direction:column;gap:6px">
              <label id="editReiLabel" style="font-size:12.5px;font-weight:700;color:var(--navy-900)">
                RED(es) Educativas asignadas <span style="color:var(--danger)">*</span>
              </label>
              
              <!-- Botón desplegable flotante de selección de REIs -->
              <div style="position:relative;width:100%" id="editReiDropdownHost">
                <button type="button" id="btnEditToggleReiDropdown" style="
                  width: 100%;
                  display: flex;
                  align-items: center;
                  justify-content: space-between;
                  padding: 8px 12px;
                  background: #FFFFFF;
                  border: 1px solid var(--border);
                  border-radius: 8px;
                  font-size: 13px;
                  font-weight: 600;
                  color: var(--navy-900);
                  cursor: pointer;
                  box-shadow: 0 1px 2px rgba(0,0,0,0.04);
                ">
                  <span style="display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    <span style="font-size:15px">📍</span>
                    <span id="editReiSummaryText">Seleccionar REDes...</span>
                  </span>
                  <span id="editReiDropdownArrow" style="font-size:11px;color:#64748B;transition:transform 0.2s">▼</span>
                </button>

                <!-- Menú desplegable flotante -->
                <div id="editReiDropdownPanel" style="
                  display: none;
                  position: absolute;
                  top: calc(100% + 4px);
                  left: 0;
                  right: 0;
                  background: #FFFFFF;
                  border: 1px solid #CBD5E1;
                  border-radius: 10px;
                  box-shadow: 0 14px 28px rgba(11,27,54,0.18);
                  z-index: 1050;
                  padding: 12px;
                  box-sizing: border-box;
                ">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid #F1F5F9">
                    <span style="font-size:12px;font-weight:700;color:var(--navy-900)">Selección de REDes (16 REIs)</span>
                    <div style="display:flex;gap:4px">
                      <button type="button" id="btnEditSelectAllReis" class="btn secondary" style="padding:1px 7px;font-size:10.5px">Todas</button>
                      <button type="button" id="btnEditClearAllReis" class="btn secondary" style="padding:1px 7px;font-size:10.5px">Limpiar</button>
                    </div>
                  </div>
                  <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:6px;max-height:160px;overflow-y:auto;padding:2px" id="editReisGrid">
                    ${reisNumbers.map(n => {
                      const checked = isTodas || userReis.includes(n);
                      return `
                        <label style="display:flex;align-items:center;gap:4px;padding:5px 6px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:5px;cursor:pointer">
                          <input type="checkbox" name="editRei" value="${n}" ${checked ? 'checked' : ''} style="accent-color:var(--primary);cursor:pointer">
                          <span style="font-size:11px;font-weight:600;color:#1E293B">REI ${n}</span>
                        </label>
                      `;
                    }).join('')}
                  </div>
                  <div style="display:flex;justify-content:flex-end;margin-top:8px;padding-top:6px;border-top:1px solid #F1F5F9">
                    <button type="button" id="btnEditCloseReiDropdown" class="btn" style="padding:3px 10px;font-size:11px;background:var(--blue-600);border-color:var(--blue-600)">
                      Listo ✓
                    </button>
                  </div>
                </div>
              </div>
              <small id="editReiHelp" style="color:var(--text-600);font-size:11px">
                Haz clic en el botón desplegable para elegir una o varias REDes Educativas.
              </small>
            </div>

            <div id="editReiNoticeSection" style="display:none;background:#F0FDF4;border:1px solid #86EFAC;border-radius:8px;padding:10px 12px;font-size:12px;color:#166534;line-height:1.4">
              <strong>✨ Cobertura total en UGEL 03:</strong>
              <span id="editReiNoticeText">Las modalidades seleccionadas tienen acceso a nivel general sin selección manual de REI.</span>
            </div>
          </div>

          <!-- Previsualización en vivo con checkboxes individuales de colegios -->
          <div id="editPreviewHostContainer"></div>

          <!-- Permiso de Concursos -->
          <div style="display:flex;align-items:center;gap:8px;padding:10px 12px;background:#F8FAFC;border:1px solid var(--border);border-radius:8px">
            <input type="checkbox" id="editConcursosAccess" ${userDoc.accesoConcursos ? 'checked' : ''} style="cursor:pointer;accent-color:var(--ok)">
            <label for="editConcursosAccess" style="font-size:12.5px;font-weight:600;color:var(--navy-900);cursor:pointer">
              Habilitar acceso directo al Módulo de Concursos Escolares
            </label>
          </div>

          <div id="editJurisdictionErrorAlert" style="display:none;background:#FEF2F2;border:1px solid #FCA5A5;border-radius:8px;padding:10px 14px;font-size:12.5px;color:#991B1B"></div>
        </form>
      </div>

      <div class="downloadModalFooter" style="padding:14px 20px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn secondary" id="btnCancelEditJurisdiction">Cancelar</button>
        <button type="button" class="btn" id="btnSaveJurisdiction" style="background:var(--blue-600);border-color:var(--blue-600)">
          <span>💾</span>
          <span>Guardar Cambios</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const closeModal = () => {
    overlay.remove();
    unlockBodyScroll();
  };

  overlay.querySelector('#btnCloseModalJurisdiction').addEventListener('click', closeModal);
  overlay.querySelector('#btnCancelEditJurisdiction').addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });

  const reiCheckboxes = Array.from(overlay.querySelectorAll('input[name="editRei"]'));
  const modCheckboxes = Array.from(overlay.querySelectorAll('input[name="editMod"]'));
  const reiGridSection = overlay.querySelector('#editReiGridSection');
  const reiNoticeSection = overlay.querySelector('#editReiNoticeSection');
  const reiNoticeText = overlay.querySelector('#editReiNoticeText');
  const reiLabel = overlay.querySelector('#editReiLabel');
  const previewHost = overlay.querySelector('#editPreviewHostContainer');
  const errorAlert = overlay.querySelector('#editJurisdictionErrorAlert');
  const saveBtn = overlay.querySelector('#btnSaveJurisdiction');

  // Control del desplegable de REIs
  const btnToggleReiDropdown = overlay.querySelector('#btnEditToggleReiDropdown');
  const reiDropdownPanel = overlay.querySelector('#editReiDropdownPanel');
  const reiDropdownArrow = overlay.querySelector('#editReiDropdownArrow');
  const reiSummaryText = overlay.querySelector('#editReiSummaryText');
  const btnCloseReiDropdown = overlay.querySelector('#btnEditCloseReiDropdown');

  const toggleReiDropdown = (forceClose = false) => {
    if (!reiDropdownPanel) return;
    const isVisible = reiDropdownPanel.style.display === 'block';
    if (isVisible || forceClose) {
      reiDropdownPanel.style.display = 'none';
      if (reiDropdownArrow) reiDropdownArrow.style.transform = 'rotate(0deg)';
    } else {
      reiDropdownPanel.style.display = 'block';
      if (reiDropdownArrow) reiDropdownArrow.style.transform = 'rotate(180deg)';
    }
  };

  btnToggleReiDropdown?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleReiDropdown();
  });
  btnCloseReiDropdown?.addEventListener('click', () => toggleReiDropdown(true));

  document.addEventListener('click', (e) => {
    if (overlay.contains(e.target) && !overlay.querySelector('#editReiDropdownHost')?.contains(e.target)) {
      toggleReiDropdown(true);
    }
  });

  const getSelectedMods = () => modCheckboxes.filter(cb => cb.checked).map(cb => cb.value);
  const getSelectedReis = () => reiCheckboxes.filter(cb => cb.checked).map(cb => cb.value);

  const bindPreviewCheckboxEvents = () => {
    if (!previewHost) return;

    previewHost.querySelectorAll('.cbJurisdictionCol').forEach(cb => {
      cb.addEventListener('change', () => {
        const colId = cb.dataset.colid;
        if (!selectedColIdsSet) {
          selectedColIdsSet = new Set(Array.from(previewHost.querySelectorAll('.cbJurisdictionCol:checked')).map(c => c.dataset.colid));
        }
        if (cb.checked) {
          selectedColIdsSet.add(colId);
          cb.closest('.jurisdictionColItemRow').style.background = '#F8FAFC';
        } else {
          selectedColIdsSet.delete(colId);
          cb.closest('.jurisdictionColItemRow').style.background = '#FFFFFF';
        }
        const countEl = previewHost.querySelector('.countColsSelected');
        if (countEl) countEl.textContent = String(selectedColIdsSet.size);
      });
    });

    previewHost.querySelector('.btnSelectAllJurisdictionCols')?.addEventListener('click', () => {
      if (!selectedColIdsSet) selectedColIdsSet = new Set();
      previewHost.querySelectorAll('.cbJurisdictionCol').forEach(cb => {
        cb.checked = true;
        selectedColIdsSet.add(cb.dataset.colid);
        cb.closest('.jurisdictionColItemRow').style.background = '#F8FAFC';
      });
      const countEl = previewHost.querySelector('.countColsSelected');
      if (countEl) countEl.textContent = String(selectedColIdsSet.size);
    });

    previewHost.querySelector('.btnDeselectAllJurisdictionCols')?.addEventListener('click', () => {
      if (!selectedColIdsSet) selectedColIdsSet = new Set();
      previewHost.querySelectorAll('.cbJurisdictionCol').forEach(cb => {
        cb.checked = false;
        selectedColIdsSet.delete(cb.dataset.colid);
        cb.closest('.jurisdictionColItemRow').style.background = '#FFFFFF';
      });
      const countEl = previewHost.querySelector('.countColsSelected');
      if (countEl) countEl.textContent = '0';
    });
  };

  const updateJurisdictionUI = (syncNewCols = false) => {
    const selectedMods = getSelectedMods();
    const hasEbr = selectedMods.includes('EBR');
    const hasEbe = selectedMods.includes('EBE');
    const hasJec = selectedMods.includes('JEC');
    const selectedReis = getSelectedReis();

    if (reiSummaryText) {
      reiSummaryText.textContent = getReisSummaryText(selectedReis);
    }

    if (!hasEbr) {
      if (reiGridSection) reiGridSection.style.display = 'none';
      if (reiNoticeSection) {
        reiNoticeSection.style.display = 'block';
        if (hasEbe && hasJec) {
          reiNoticeText.textContent = 'Las modalidades EBE y JEC abarcan todos los CEBE, PRITE y colegios JEC a nivel de toda la UGEL 03 automáticamente.';
        } else if (hasEbe) {
          reiNoticeText.textContent = 'La modalidad EBE abarca todos los colegios CEBE y programas PRITE de la UGEL 03 de forma integral.';
        } else if (hasJec) {
          reiNoticeText.textContent = 'La modalidad JEC abarca los 29 colegios de Jornada Escolar Completa de la UGEL 03 automáticamente.';
        } else {
          reiNoticeText.textContent = 'Selecciona una modalidad para delimitar el alcance del especialista.';
        }
      }
    } else {
      if (reiGridSection) reiGridSection.style.display = 'flex';
      if (reiNoticeSection) reiNoticeSection.style.display = 'none';
      if (reiLabel) {
        reiLabel.innerHTML = (hasEbe || hasJec)
          ? 'RED(es) Educativas asignadas <span style="font-weight:400;color:var(--text-600)">(para colegios EBR)</span> <span style="color:var(--danger)">*</span>'
          : 'RED(es) Educativas asignadas <span style="color:var(--danger)">*</span>';
      }
    }

    const currentReis = hasEbr ? selectedReis : ['TODAS'];

    // Si cambian REIs o modalidades y ya teníamos selección, incorporar nuevos colegios al conjunto
    const matched = computeJurisdictionColegios(allColegios, selectedMods, currentReis);
    if (syncNewCols || selectedColIdsSet === null) {
      if (selectedColIdsSet === null) {
        selectedColIdsSet = new Set(matched.map(c => String(c.id || c.codigoLocal || c.codigoModular || c.ie)));
      } else {
        matched.forEach(c => {
          const k = String(c.id || c.codigoLocal || c.codigoModular || c.ie);
          // Si el colegio pertenece al nuevo ámbito y no estaba explícitamente en el set anterior
          selectedColIdsSet.add(k);
        });
      }
    }

    if (previewHost) {
      previewHost.innerHTML = renderJurisdictionPreviewHtml(allColegios, selectedMods, currentReis, selectedColIdsSet);
      bindPreviewCheckboxEvents();
    }
  };

  overlay.querySelector('#btnEditSelectAllReis').addEventListener('click', () => {
    reiCheckboxes.forEach(cb => cb.checked = true);
    updateJurisdictionUI(true);
  });
  overlay.querySelector('#btnEditClearAllReis').addEventListener('click', () => {
    reiCheckboxes.forEach(cb => cb.checked = false);
    updateJurisdictionUI(false);
  });

  modCheckboxes.forEach(cb => cb.addEventListener('change', () => updateJurisdictionUI(true)));
  reiCheckboxes.forEach(cb => cb.addEventListener('change', () => updateJurisdictionUI(true)));

  // Render inicial del preview y estado
  updateJurisdictionUI(false);

  saveBtn.addEventListener('click', async () => {
    errorAlert.style.display = 'none';
    errorAlert.textContent = '';

    const selectedMods = getSelectedMods();
    const hasEbr = selectedMods.includes('EBR');
    const selectedReis = reiCheckboxes.filter(cb => cb.checked).map(cb => cb.value);
    const hasConcursos = overlay.querySelector('#editConcursosAccess')?.checked || false;

    if (selectedMods.length === 0) {
      errorAlert.textContent = 'Debes seleccionar al menos una modalidad a cargo del especialista.';
      errorAlert.style.display = 'block';
      return;
    }

    if (hasEbr && selectedReis.length === 0) {
      errorAlert.textContent = 'Debes seleccionar al menos una REI a cargo del especialista para la modalidad EBR.';
      errorAlert.style.display = 'block';
      return;
    }

    const finalColegioIds = Array.from(overlay.querySelectorAll('.cbJurisdictionCol:checked')).map(cb => cb.dataset.colid);
    if (finalColegioIds.length === 0) {
      errorAlert.textContent = 'Debes seleccionar al menos una institución educativa a cargo del especialista en la lista de colegios.';
      errorAlert.style.display = 'block';
      return;
    }

    try {
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<span>⏳</span> Guardando en Firestore...';

      const modalidadStr = selectedMods.join(', ');
      const reisToSave = (!hasEbr || selectedReis.length === 16) ? ['TODAS'] : selectedReis;

      await dbNs.collection('roles').doc(userDoc.id).set({
        modalidad: modalidadStr,
        modalidades: selectedMods,
        reis: reisToSave,
        colegios: finalColegioIds,
        accesoConcursos: hasConcursos,
        actualizadoPor: currentUser?.email || 'admin',
        actualizadoEn: Date.now()
      }, { merge: true });

      const updatedJurisUser = {
        ...userDoc,
        modalidad: modalidadStr,
        modalidades: selectedMods,
        reis: reisToSave,
        colegios: finalColegioIds,
        accesoConcursos: hasConcursos,
        actualizadoEn: Date.now()
      };
      if (state && Array.isArray(state.roles)) {
        const uIdx = state.roles.findIndex(r => r.id === userDoc.id);
        if (uIdx >= 0) state.roles[uIdx] = updatedJurisUser;
        try { localStorage.setItem('agebre_cache_roles', JSON.stringify(state.roles)); } catch (_) {}
      }
      await syncUserToResponsable(updatedJurisUser, {
        modalidad: selectedMods.join(' / '),
        red: reisToSave.includes('TODAS') ? (selectedMods.includes('JEC') && !selectedMods.includes('EBR') ? 'JEC' : 'TODAS') : reisToSave.join(', '),
        colegios: finalColegioIds
      }, state, dbNs).catch(e => console.warn('Aviso al sincronizar jurisdicción en responsables:', e));

      // Registrar auditoría en logActividades
      try {
        await dbNs.collection('logActividades').add({
          tipo: 'MODIFICACION_JURISDICCION_ESPECIALISTA',
          usuarioUid: userDoc.id,
          usuarioEmail: userDoc.email || userDoc.id,
          modalidad: modalidadStr,
          modalidades: selectedMods,
          reis: reisToSave,
          colegiosTotal: finalColegioIds.length,
          modificadoPor: currentUser?.email || 'admin',
          timestamp: Date.now(),
          fecha: new Date().toISOString(),
          detalle: `Se modificó la jurisdicción de ${userDoc.email || userDoc.id}: Modalidad(es) [${modalidadStr}], REI(s) [${reisToSave.join(', ')}], Colegios asignados: ${finalColegioIds.length} por ${currentUser?.email || 'admin'}`
        });
      } catch (_) {}

      if (typeof window !== 'undefined' && window.state && window.state.currentUserRoleDoc && window.state.currentUserRoleDoc.id === userDoc.id) {
        window.state.currentUserRoleDoc.modalidad = modalidadStr;
        window.state.currentUserRoleDoc.modalidades = selectedMods;
        window.state.currentUserRoleDoc.reis = reisToSave;
        window.state.currentUserRoleDoc.colegios = finalColegioIds;
        window.state.currentUserRoleDoc.accesoConcursos = hasConcursos;
        try {
          sessionStorage.setItem('agebre_user_doc_' + userDoc.id, JSON.stringify(window.state.currentUserRoleDoc));
        } catch (_) {}
      }

      showToast(`Jurisdicción de ${userDoc.email || 'usuario'} actualizada con éxito (${finalColegioIds.length} colegios).`);
      closeModal();
      if (typeof onComplete === 'function') onComplete();
    } catch (err) {
      console.error('Error al guardar jurisdicción:', err);
      errorAlert.textContent = 'Ocurrió un error al guardar en Firestore: ' + (err.message || err);
      errorAlert.style.display = 'block';
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<span>💾</span> <span>Guardar Cambios</span>';
    }
  });
}


function openCreateUserModal(dbNs, currentUser, stateOrOnComplete, onCompleteCb) {
  const existingModal = document.getElementById('modalCrearUsuario');
  if (existingModal) existingModal.remove();

  lockBodyScroll();

  const state = (typeof stateOrOnComplete === 'object' && stateOrOnComplete !== null) ? stateOrOnComplete : (typeof window !== 'undefined' ? window.state : {});
  const onComplete = (typeof stateOrOnComplete === 'function') ? stateOrOnComplete : onCompleteCb;
  let allColegios = (state?.colegios && state.colegios.length) ? state.colegios : (typeof window !== 'undefined' && window.state?.colegios) || [];
  if (!allColegios.length) {
    try {
      const stored = sessionStorage.getItem('agebre_cache_colegios') || localStorage.getItem('agebre_cache_colegios');
      if (stored) allColegios = JSON.parse(stored);
    } catch (_) {}
  }

  const overlay = document.createElement('div');
  overlay.id = 'modalCrearUsuario';
  overlay.className = 'downloadModalOverlay';

  const defaultSuggestedPass = generateSecurePassword();
  const reisNumbers = Array.from({ length: 16 }, (_, i) => String(i + 1).padStart(2, '0'));
  let selectedColIdsSet = null;

  overlay.innerHTML = `
    <div class="downloadModalCard" style="max-width:560px">
      <!-- Cabecera -->
      <div class="downloadModalHeader">
        <div>
          <h3>Registrar Nuevo Usuario</h3>
          <div class="sub">CREACIÓN DIRECTA EN FIREBASE AUTH Y ASIGNACIÓN DE ROL</div>
        </div>
        <button type="button" class="downloadModalClose" id="btnCloseModalCreateUser" title="Cerrar ventana">✕</button>
      </div>

      <!-- Cuerpo del Modal -->
      <div class="downloadModalBody" id="createUserModalBody" style="gap:16px;max-height:80vh;overflow-y:auto">
        <div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;padding:12px 14px;font-size:12.5px;color:#166534;display:flex;gap:10px;line-height:1.45">
          <span style="font-size:18px;line-height:1">⚡</span>
          <div>
            <strong>Alta directa sin cerrar tu sesión:</strong> La cuenta se registrará en Firebase Authentication y se autorizará en Firestore automáticamente. Tu sesión actual permanecerá intacta.
          </div>
        </div>

        <form id="formCreateUser" style="display:flex;flex-direction:column;gap:14px">
          <!-- Campo Nombres y Apellidos -->
          <div style="display:flex;flex-direction:column;gap:5px">
            <label for="newAccNombre" style="font-size:12.5px;font-weight:700;color:var(--navy-900)">
              Nombres y Apellidos del Especialista <span style="color:var(--danger)">*</span>
            </label>
            <input
              type="text"
              id="newAccNombre"
              required
              placeholder="Ej. Mg. Carlos Manuel Mendoza Ramos"
              style="padding:10px 14px;border:1px solid var(--border);border-radius:8px;font-size:13.5px;width:100%"
              autocomplete="name"
            />
          </div>

          <!-- Campo Correo -->
          <div style="display:flex;flex-direction:column;gap:5px">
            <label for="newAccEmail" style="font-size:12.5px;font-weight:700;color:var(--navy-900)">
              Correo Electrónico Institucional o Personal <span style="color:var(--danger)">*</span>
            </label>
            <input
              type="email"
              id="newAccEmail"
              required
              placeholder="ejemplo@ugel03.gob.pe o usuario@gmail.com"
              style="padding:10px 14px;border:1px solid var(--border);border-radius:8px;font-size:13.5px;width:100%"
              autocomplete="off"
            />
            <small style="color:var(--text-600);font-size:11.5px">
              Se creará la cuenta con este correo para que el especialista pueda iniciar sesión.
            </small>
          </div>

          <!-- Campos DNI y Teléfono -->
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div style="display:flex;flex-direction:column;gap:5px">
              <label for="newAccDni" style="font-size:12.5px;font-weight:700;color:var(--navy-900)">
                DNI <small style="font-weight:400;color:var(--text-400)">(Opcional)</small>
              </label>
              <input
                type="text"
                id="newAccDni"
                maxlength="8"
                pattern="[0-9]*"
                placeholder="8 dígitos"
                style="padding:10px 14px;border:1px solid var(--border);border-radius:8px;font-size:13.5px;width:100%"
                inputmode="numeric"
              />
            </div>
            <div style="display:flex;flex-direction:column;gap:5px">
              <label for="newAccTelefono" style="font-size:12.5px;font-weight:700;color:var(--navy-900)">
                Celular / Teléfono <small style="font-weight:400;color:var(--text-400)">(Opcional)</small>
              </label>
              <input
                type="tel"
                id="newAccTelefono"
                placeholder="Ej. 987654321"
                style="padding:10px 14px;border:1px solid var(--border);border-radius:8px;font-size:13.5px;width:100%"
              />
            </div>
          </div>

          <!-- Campo Rol -->
          <div style="display:flex;flex-direction:column;gap:5px">
            <label for="newAccRole" style="font-size:12.5px;font-weight:700;color:var(--navy-900)">
              Rol y Nivel de Acceso <span style="color:var(--danger)">*</span>
            </label>
            <select id="newAccRole" style="padding:10px 14px;border:1px solid var(--border);border-radius:8px;font-size:13.5px;width:100%;font-weight:500">
              <option value="general" selected>General (Especialista) — Registro de fichas y consulta de reportes</option>
              <option value="admin">Administrador — Acceso total, configuración y gestión de usuarios</option>
            </select>
          </div>

          <!-- Campo Contraseña -->
          <div style="display:flex;flex-direction:column;gap:5px">
            <label for="newAccPass" style="font-size:12.5px;font-weight:700;color:var(--navy-900)">
              Contraseña Inicial de Acceso <span style="color:var(--danger)">*</span>
            </label>
            <div style="display:flex;gap:8px">
              <input
                type="text"
                id="newAccPass"
                required
                minlength="6"
                value="${esc(defaultSuggestedPass)}"
                style="flex:1;padding:10px 14px;border:1px solid var(--border);border-radius:8px;font-size:14px;font-family:monospace;letter-spacing:0.5px"
                placeholder="Mínimo 6 caracteres"
              />
              <button type="button" id="btnRegenPass" class="btn secondary" style="white-space:nowrap;padding:9px 12px;font-size:12.5px" title="Generar otra clave aleatoria">
                🎲 Generar
              </button>
            </div>
            <small style="color:var(--text-600);font-size:11.5px">
              Puedes conservar la contraseña generada automáticamente o escribir una propia (mínimo 6 caracteres).
            </small>
          </div>

          <!-- Jurisdicción condicional para Especialista -->
          <div id="newAccJurisdiccionWrap" style="display:flex;flex-direction:column;gap:12px;background:#F8FAFC;padding:14px;border:1px solid var(--border);border-radius:8px">
            <div style="display:flex;flex-direction:column;gap:6px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <label style="font-size:12.5px;font-weight:700;color:var(--navy-900)">
                  Modalidad(es) a su cargo <span style="color:var(--danger)">*</span>
                </label>
                <small style="color:var(--text-400);font-size:11px">Puede abarcar más de una (ej. EBR + EBE)</small>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:6px">
                <label style="display:flex;align-items:center;gap:6px;padding:7px 10px;background:#FFFFFF;border:1px solid var(--border);border-radius:6px;cursor:pointer">
                  <input type="checkbox" name="newAccMod" value="EBR" checked style="accent-color:var(--primary);cursor:pointer">
                  <span style="font-size:12px;font-weight:600">EBR</span>
                </label>
                <label style="display:flex;align-items:center;gap:6px;padding:7px 10px;background:#FFFFFF;border:1px solid var(--border);border-radius:6px;cursor:pointer">
                  <input type="checkbox" name="newAccMod" value="EBE" style="accent-color:var(--primary);cursor:pointer">
                  <span style="font-size:12px;font-weight:600">EBE</span>
                </label>
                <label style="display:flex;align-items:center;gap:6px;padding:7px 10px;background:#FFFFFF;border:1px solid var(--border);border-radius:6px;cursor:pointer">
                  <input type="checkbox" name="newAccMod" value="JEC" style="accent-color:var(--primary);cursor:pointer">
                  <span style="font-size:12px;font-weight:600">JEC</span>
                </label>
              </div>
            </div>

            <!-- Contenedor dinámico con BOTÓN DESPLEGABLE de REDes Educativas para Nuevo Usuario -->
            <div id="newAccReiHostContainer" style="display:flex;flex-direction:column;gap:6px">
              <div id="newAccReiGridSection" style="display:flex;flex-direction:column;gap:6px">
                <label id="newAccReiLabel" style="font-size:12.5px;font-weight:700;color:var(--navy-900)">
                  RED(es) Educativas asignadas <span style="color:var(--danger)">*</span>
                </label>

                <!-- Botón desplegable flotante de selección de REIs -->
                <div style="position:relative;width:100%" id="newAccReiDropdownHost">
                  <button type="button" id="btnNewAccToggleReiDropdown" style="
                    width: 100%;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 8px 12px;
                    background: #FFFFFF;
                    border: 1px solid var(--border);
                    border-radius: 8px;
                    font-size: 13px;
                    font-weight: 600;
                    color: var(--navy-900);
                    cursor: pointer;
                    box-shadow: 0 1px 2px rgba(0,0,0,0.04);
                  ">
                    <span style="display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                      <span style="font-size:15px">📍</span>
                      <span id="newAccReiSummaryText">REI 01</span>
                    </span>
                    <span id="newAccReiDropdownArrow" style="font-size:11px;color:#64748B;transition:transform 0.2s">▼</span>
                  </button>

                  <!-- Menú desplegable flotante -->
                  <div id="newAccReiDropdownPanel" style="
                    display: none;
                    position: absolute;
                    top: calc(100% + 4px);
                    left: 0;
                    right: 0;
                    background: #FFFFFF;
                    border: 1px solid #CBD5E1;
                    border-radius: 10px;
                    box-shadow: 0 14px 28px rgba(11,27,54,0.18);
                    z-index: 1050;
                    padding: 12px;
                    box-sizing: border-box;
                  ">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid #F1F5F9">
                      <span style="font-size:12px;font-weight:700;color:var(--navy-900)">Selección de REDes (16 REIs)</span>
                      <div style="display:flex;gap:4px">
                        <button type="button" id="btnNewAccAllReis" class="btn secondary" style="padding:1px 7px;font-size:10.5px">Todas</button>
                        <button type="button" id="btnNewAccClearReis" class="btn secondary" style="padding:1px 7px;font-size:10.5px">Limpiar</button>
                      </div>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:6px;max-height:160px;overflow-y:auto;padding:2px" id="newAccReisGrid">
                      ${reisNumbers.map(n => `
                        <label style="display:flex;align-items:center;gap:4px;padding:5px 6px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:5px;cursor:pointer">
                          <input type="checkbox" name="newAccRei" value="${n}" ${n === '01' ? 'checked' : ''} style="accent-color:var(--primary);cursor:pointer">
                          <span style="font-size:11px;font-weight:600;color:#1E293B">REI ${n}</span>
                        </label>
                      `).join('')}
                    </div>
                    <div style="display:flex;justify-content:flex-end;margin-top:8px;padding-top:6px;border-top:1px solid #F1F5F9">
                      <button type="button" id="btnNewAccCloseReiDropdown" class="btn" style="padding:3px 10px;font-size:11px;background:var(--blue-600);border-color:var(--blue-600)">
                        Listo ✓
                      </button>
                    </div>
                  </div>
                </div>
                <small id="newAccReiHelp" style="color:var(--text-600);font-size:11px">
                  Haz clic en el botón desplegable para elegir una o varias REDes Educativas.
                </small>
              </div>

              <div id="newAccReiNoticeSection" style="display:none;background:#F0FDF4;border:1px solid #86EFAC;border-radius:8px;padding:10px 12px;font-size:12px;color:#166534;line-height:1.4">
                <strong>✨ Cobertura total en UGEL 03:</strong>
                <span id="newAccReiNoticeText">Las modalidades seleccionadas tienen acceso a nivel general sin selección manual de REI.</span>
              </div>
            </div>

            <!-- Previsualización en vivo con checkboxes individuales para Nuevo Usuario -->
            <div id="newAccPreviewHostContainer"></div>
          </div>

          <!-- Permiso de Concursos -->
          <div style="display:flex;align-items:center;gap:8px;padding:10px 12px;background:#F8FAFC;border:1px solid var(--border);border-radius:8px">
            <input type="checkbox" id="newAccConcursos" style="cursor:pointer;accent-color:var(--ok)">
            <label for="newAccConcursos" style="font-size:12.5px;font-weight:600;color:var(--navy-900);cursor:pointer">
              Habilitar acceso directo al Módulo de Concursos Escolares
            </label>
          </div>

          <div id="createUserErrorAlert" style="display:none;background:#FEF2F2;border:1px solid #FCA5A5;border-radius:8px;padding:10px 14px;font-size:12.5px;color:#991B1B"></div>
        </form>
      </div>

      <!-- Pie del Modal -->
      <div class="downloadModalFooter" id="createUserModalFooter">
        <button type="button" class="btn secondary" id="btnCancelCreateUser">Cancelar</button>
        <button type="button" class="btn" id="btnSubmitCreateUser" style="background:var(--blue-600);border-color:var(--blue-600)">
          <span>👤➕</span>
          <span>Crear y Autorizar Cuenta</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const closeModal = () => {
    overlay.remove();
    unlockBodyScroll();
    if (typeof onComplete === 'function') onComplete();
  };

  overlay.querySelector('#btnCloseModalCreateUser').addEventListener('click', closeModal);
  overlay.querySelector('#btnCancelCreateUser').addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });

  const passInput = overlay.querySelector('#newAccPass');
  overlay.querySelector('#btnRegenPass').addEventListener('click', () => {
    passInput.value = generateSecurePassword();
  });

  const submitBtn = overlay.querySelector('#btnSubmitCreateUser');
  const errorAlert = overlay.querySelector('#createUserErrorAlert');
  const emailInput = overlay.querySelector('#newAccEmail');
  const roleSelect = overlay.querySelector('#newAccRole');
  const jurisdiccionWrap = overlay.querySelector('#newAccJurisdiccionWrap');
  const newReiCbs = Array.from(overlay.querySelectorAll('input[name="newAccRei"]'));
  const newModCbs = Array.from(overlay.querySelectorAll('input[name="newAccMod"]'));
  const reiGridSection = overlay.querySelector('#newAccReiGridSection');
  const reiNoticeSection = overlay.querySelector('#newAccReiNoticeSection');
  const reiNoticeText = overlay.querySelector('#newAccReiNoticeText');
  const reiLabel = overlay.querySelector('#newAccReiLabel');
  const previewHost = overlay.querySelector('#newAccPreviewHostContainer');

  // Control del desplegable de REIs
  const btnToggleReiDropdown = overlay.querySelector('#btnNewAccToggleReiDropdown');
  const reiDropdownPanel = overlay.querySelector('#newAccReiDropdownPanel');
  const reiDropdownArrow = overlay.querySelector('#newAccReiDropdownArrow');
  const reiSummaryText = overlay.querySelector('#newAccReiSummaryText');
  const btnCloseReiDropdown = overlay.querySelector('#btnNewAccCloseReiDropdown');

  const toggleReiDropdown = (forceClose = false) => {
    if (!reiDropdownPanel) return;
    const isVisible = reiDropdownPanel.style.display === 'block';
    if (isVisible || forceClose) {
      reiDropdownPanel.style.display = 'none';
      if (reiDropdownArrow) reiDropdownArrow.style.transform = 'rotate(0deg)';
    } else {
      reiDropdownPanel.style.display = 'block';
      if (reiDropdownArrow) reiDropdownArrow.style.transform = 'rotate(180deg)';
    }
  };

  btnToggleReiDropdown?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleReiDropdown();
  });
  btnCloseReiDropdown?.addEventListener('click', () => toggleReiDropdown(true));

  document.addEventListener('click', (e) => {
    if (overlay.contains(e.target) && !overlay.querySelector('#newAccReiDropdownHost')?.contains(e.target)) {
      toggleReiDropdown(true);
    }
  });

  const getNewAccMods = () => newModCbs.filter(cb => cb.checked).map(cb => cb.value);
  const getNewAccReis = () => newReiCbs.filter(cb => cb.checked).map(cb => cb.value);

  const bindPreviewCheckboxEvents = () => {
    if (!previewHost) return;

    previewHost.querySelectorAll('.cbJurisdictionCol').forEach(cb => {
      cb.addEventListener('change', () => {
        const colId = cb.dataset.colid;
        if (!selectedColIdsSet) {
          selectedColIdsSet = new Set(Array.from(previewHost.querySelectorAll('.cbJurisdictionCol:checked')).map(c => c.dataset.colid));
        }
        if (cb.checked) {
          selectedColIdsSet.add(colId);
          cb.closest('.jurisdictionColItemRow').style.background = '#F8FAFC';
        } else {
          selectedColIdsSet.delete(colId);
          cb.closest('.jurisdictionColItemRow').style.background = '#FFFFFF';
        }
        const countEl = previewHost.querySelector('.countColsSelected');
        if (countEl) countEl.textContent = String(selectedColIdsSet.size);
      });
    });

    previewHost.querySelector('.btnSelectAllJurisdictionCols')?.addEventListener('click', () => {
      if (!selectedColIdsSet) selectedColIdsSet = new Set();
      previewHost.querySelectorAll('.cbJurisdictionCol').forEach(cb => {
        cb.checked = true;
        selectedColIdsSet.add(cb.dataset.colid);
        cb.closest('.jurisdictionColItemRow').style.background = '#F8FAFC';
      });
      const countEl = previewHost.querySelector('.countColsSelected');
      if (countEl) countEl.textContent = String(selectedColIdsSet.size);
    });

    previewHost.querySelector('.btnDeselectAllJurisdictionCols')?.addEventListener('click', () => {
      if (!selectedColIdsSet) selectedColIdsSet = new Set();
      previewHost.querySelectorAll('.cbJurisdictionCol').forEach(cb => {
        cb.checked = false;
        selectedColIdsSet.delete(cb.dataset.colid);
        cb.closest('.jurisdictionColItemRow').style.background = '#FFFFFF';
      });
      const countEl = previewHost.querySelector('.countColsSelected');
      if (countEl) countEl.textContent = '0';
    });
  };

  const updateCreateJurisdictionUI = (syncNewCols = false) => {
    if (roleSelect.value === 'admin') {
      if (jurisdiccionWrap) jurisdiccionWrap.style.display = 'none';
      return;
    }
    if (jurisdiccionWrap) jurisdiccionWrap.style.display = 'flex';

    const selectedMods = getNewAccMods();
    const hasEbr = selectedMods.includes('EBR');
    const hasEbe = selectedMods.includes('EBE');
    const hasJec = selectedMods.includes('JEC');
    const selectedReis = getNewAccReis();

    if (reiSummaryText) {
      reiSummaryText.textContent = getReisSummaryText(selectedReis);
    }

    if (!hasEbr) {
      if (reiGridSection) reiGridSection.style.display = 'none';
      if (reiNoticeSection) {
        reiNoticeSection.style.display = 'block';
        if (hasEbe && hasJec) {
          reiNoticeText.textContent = 'Las modalidades EBE y JEC abarcan todos los CEBE, PRITE y colegios JEC a nivel de toda la UGEL 03 automáticamente.';
        } else if (hasEbe) {
          reiNoticeText.textContent = 'La modalidad EBE abarca todos los colegios CEBE y programas PRITE de la UGEL 03 de forma integral.';
        } else if (hasJec) {
          reiNoticeText.textContent = 'La modalidad JEC abarca los 29 colegios de Jornada Escolar Completa de la UGEL 03 automáticamente.';
        } else {
          reiNoticeText.textContent = 'Selecciona una modalidad para delimitar el alcance del especialista.';
        }
      }
    } else {
      if (reiGridSection) reiGridSection.style.display = 'flex';
      if (reiNoticeSection) reiNoticeSection.style.display = 'none';
      if (reiLabel) {
        reiLabel.innerHTML = (hasEbe || hasJec)
          ? 'RED(es) Educativas asignadas <span style="font-weight:400;color:var(--text-600)">(para colegios EBR)</span> <span style="color:var(--danger)">*</span>'
          : 'RED(es) Educativas asignadas <span style="color:var(--danger)">*</span>';
      }
    }

    const currentReis = hasEbr ? selectedReis : ['TODAS'];

    // Sincronizar selección de colegios
    const matched = computeJurisdictionColegios(allColegios, selectedMods, currentReis);
    if (syncNewCols || selectedColIdsSet === null) {
      if (selectedColIdsSet === null) {
        selectedColIdsSet = new Set(matched.map(c => String(c.id || c.codigoLocal || c.codigoModular || c.ie)));
      } else {
        matched.forEach(c => {
          const k = String(c.id || c.codigoLocal || c.codigoModular || c.ie);
          selectedColIdsSet.add(k);
        });
      }
    }

    if (previewHost) {
      previewHost.innerHTML = renderJurisdictionPreviewHtml(allColegios, selectedMods, currentReis, selectedColIdsSet);
      bindPreviewCheckboxEvents();
    }
  };

  overlay.querySelector('#btnNewAccAllReis')?.addEventListener('click', () => {
    newReiCbs.forEach(cb => cb.checked = true);
    updateCreateJurisdictionUI(true);
  });
  overlay.querySelector('#btnNewAccClearReis')?.addEventListener('click', () => {
    newReiCbs.forEach(cb => cb.checked = false);
    updateCreateJurisdictionUI(false);
  });

  newModCbs.forEach(cb => cb.addEventListener('change', () => updateCreateJurisdictionUI(true)));
  newReiCbs.forEach(cb => cb.addEventListener('change', () => updateCreateJurisdictionUI(true)));
  roleSelect?.addEventListener('change', () => updateCreateJurisdictionUI(false));

  // Inicializar UI de jurisdicción
  updateCreateJurisdictionUI(false);

  const executeCreate = async () => {
    const nombre = (overlay.querySelector('#newAccNombre')?.value || '').trim();
    const email = (emailInput.value || '').trim().toLowerCase();
    const dni = (overlay.querySelector('#newAccDni')?.value || '').trim();
    const telefono = (overlay.querySelector('#newAccTelefono')?.value || '').trim();
    const password = passInput.value;
    const role = roleSelect.value;

    errorAlert.style.display = 'none';
    errorAlert.textContent = '';

    if (!nombre) {
      errorAlert.textContent = 'Por favor, ingresa los nombres y apellidos del especialista.';
      errorAlert.style.display = 'block';
      overlay.querySelector('#newAccNombre')?.focus();
      return;
    }

    if (!email || !email.includes('@') || !email.includes('.')) {
      errorAlert.textContent = 'Por favor, ingresa un correo electrónico válido.';
      errorAlert.style.display = 'block';
      emailInput.focus();
      return;
    }

    if (!password || password.length < 6) {
      errorAlert.textContent = 'La contraseña debe contener al menos 6 caracteres.';
      errorAlert.style.display = 'block';
      passInput.focus();
      return;
    }

    const selectedMods = (role === 'admin')
      ? ['TODAS']
      : getNewAccMods();
    const hasEbr = selectedMods.includes('EBR');
    const selectedReis = (role === 'admin')
      ? ['TODAS']
      : getNewAccReis();

    if (role !== 'admin') {
      if (selectedMods.length === 0) {
        errorAlert.textContent = 'Debes seleccionar al menos una modalidad a su cargo (ej. EBR, EBE o JEC).';
        errorAlert.style.display = 'block';
        return;
      }
      if (hasEbr && selectedReis.length === 0) {
        errorAlert.textContent = 'Debes seleccionar al menos una RED Educativa a su cargo para la modalidad EBR (o marcar Todas).';
        errorAlert.style.display = 'block';
        return;
      }
    }

    const finalColegioIds = (role === 'admin')
      ? ['TODAS']
      : Array.from(overlay.querySelectorAll('.cbJurisdictionCol:checked')).map(cb => cb.dataset.colid);

    if (role !== 'admin' && finalColegioIds.length === 0) {
      errorAlert.textContent = 'Debes seleccionar al menos una institución educativa a cargo del especialista en la lista de colegios.';
      errorAlert.style.display = 'block';
      return;
    }

    const modalidadStr = (role === 'admin') ? 'TODAS' : selectedMods.join(', ');
    const reisToSave = (role === 'admin' || !hasEbr || selectedReis.length === 16) ? ['TODAS'] : selectedReis;

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>⏳</span> Creando cuenta en Firebase...';

    const tempAppName = `create-user-${Date.now()}`;
    let tempApp = null;

    try {
      // 1. App secundaria para no cerrar la sesión del admin actual
      tempApp = initializeApp(FIREBASE_CONFIG, tempAppName);
      const tempAuth = getAuth(tempApp);

      // 2. Crear usuario en Firebase Auth
      const userCred = await createUserWithEmailAndPassword(tempAuth, email, password);
      const newUid = userCred.user.uid;

      // 3. Cerrar sesión en app secundaria
      try { await signOut(tempAuth); } catch (_) {}
      try { await deleteApp(tempApp); } catch (_) {}
      tempApp = null;

      // 4. Guardar rol en la colección 'roles' con Modalidad, REIs y Colegios asignados
      const hasConcursos = Boolean(document.getElementById('newAccConcursos')?.checked || role === 'admin');

      const newUserRoleDoc = {
        id: newUid,
        email: email,
        nombre: nombre,
        nombresApellidos: nombre,
        dni: dni || '',
        telefono: telefono || '',
        celular: telefono || '',
        role: role,
        accesoConcursos: hasConcursos,
        userType: role === 'admin' ? 'coordinador' : 'especialista',
        modalidad: modalidadStr,
        modalidades: (role === 'admin') ? ['TODAS'] : selectedMods,
        reis: reisToSave,
        colegios: finalColegioIds,
        estado: 'activo',
        estadoVerificacion: 'verificado',
        createdAt: Date.now(),
        creadoPor: currentUser?.email || 'admin'
      };

      await dbNs.collection('roles').doc(newUid).set(newUserRoleDoc);

      if (state && Array.isArray(state.roles)) {
        const existingIdx = state.roles.findIndex(r => r.id === newUid || (r.email && r.email.toLowerCase() === email.toLowerCase()));
        if (existingIdx !== -1) {
          state.roles[existingIdx] = newUserRoleDoc;
        } else {
          state.roles.unshift(newUserRoleDoc);
        }
        try { localStorage.setItem('agebre_cache_roles', JSON.stringify(state.roles)); } catch (_) {}
      }

      if (role !== 'admin') {
        await syncUserToResponsable(newUserRoleDoc, {
          syncAsResponsable: true,
          modalidad: selectedMods.join(' / '),
          red: reisToSave.includes('TODAS') ? (selectedMods.includes('JEC') && !selectedMods.includes('EBR') ? 'JEC' : 'TODAS') : reisToSave.join(', '),
          colegios: finalColegioIds
        }, state, dbNs).catch(e => console.warn('Aviso al sincronizar nuevo especialista en responsables:', e));
      }

      // 5. Registrar en logActividades para el Historial
      try {
        await dbNs.collection('logActividades').add({
          tipo: 'CREACION_USUARIO_ADMIN',
          usuarioUid: newUid,
          usuarioEmail: email,
          usuarioNombre: nombre,
          dni: dni || '',
          telefono: telefono || '',
          rolSolicitado: role === 'admin' ? 'coordinador' : 'especialista',
          modalidad: modalidadStr,
          modalidades: (role === 'admin') ? ['TODAS'] : selectedMods,
          reis: reisToSave,
          colegiosTotal: (role === 'admin') ? 'TODAS' : finalColegioIds.length,
          creadoPor: currentUser?.email || 'admin',
          timestamp: Date.now(),
          fecha: new Date().toISOString(),
          detalle: `Usuario creado y autorizado directamente por el administrador (${currentUser?.email || 'admin'}) con rol ${role}. Especialista: ${nombre}, Modalidad(es): [${modalidadStr}], REI(s): [${reisToSave.join(', ')}], Colegios: ${finalColegioIds.length}`
        });
      } catch (logErr) {
        console.warn('Aviso al registrar log de creación:', logErr);
      }

      // 6. Despachar notificación oficial al correo institucional con sus credenciales de acceso
      submitBtn.innerHTML = '<span>✉️</span> Despachando credenciales por correo...';
      const colCountStr = (role === 'admin') ? 'Todas las instituciones de la UGEL 03' : `${finalColegioIds.length} institución(es)`;
      const reisDesc = (role === 'admin' || !hasEbr || reisToSave.includes('TODAS')) ? 'Todas las REDes (Ámbito General)' : `REI(s): ${reisToSave.join(', ')}`;
      const roleLabel = role === 'admin' ? 'Coordinador / Administrador (Control Total)' : 'Especialista General';
      const platformLoginUrl = (window.location.origin && !window.location.origin.includes('localhost'))
        ? window.location.origin
        : 'https://sistematizacion-fichas.firebaseapp.com';

      try {
        await sendSecurityNotificationEmail({
          to: email,
          nombre: nombre,
          subject: 'Bienvenido(a) al Sistema de Monitoreo - AGEBRE UGEL 03',
          title: 'Tu Cuenta Institucional ha sido Creada',
          message: `
            Te damos la bienvenida a la plataforma oficial de <strong>Sistematización de Monitoreo y Acompañamiento Pedagógico AGEBRE 2026 (UGEL 03)</strong>.<br><br>
            La Administración del Sistema ha creado y autorizado tu cuenta con las siguientes credenciales y ámbito de responsabilidad asignado:<br><br>
            <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;padding:14px;margin:12px 0;">
              <div style="font-size:12px;color:#64748B;margin-bottom:8px;font-weight:700;letter-spacing:0.5px;">TUS DATOS Y CREDENCIALES DE ACCESO:</div>
              <div style="margin-bottom:6px;">• <strong>Especialista:</strong> <span style="font-weight:600;color:#0F172A;">${esc(nombre)}</span></div>
              <div style="margin-bottom:6px;">• <strong>Usuario / Correo:</strong> <span style="font-weight:600;color:#0F172A;">${esc(email)}</span></div>
              <div style="margin-bottom:6px;">• <strong>Contraseña Inicial:</strong> <span style="font-family:monospace;font-size:15px;font-weight:700;color:#0F766E;background:#FFFFFF;border:1px solid #CBD5E1;padding:4px 8px;border-radius:4px;display:inline-block;">${esc(password)}</span></div>
              <div style="margin-bottom:4px;font-size:12.5px;color:#475569;">• <strong>Rol asignado:</strong> ${roleLabel}</div>
              <div style="margin-bottom:4px;font-size:12.5px;color:#475569;">• <strong>Modalidad(es) a su cargo:</strong> <span style="font-weight:600;color:#0F766E;">${modalidadStr}</span></div>
              <div style="margin-bottom:4px;font-size:12.5px;color:#475569;">• <strong>RED(es) Educativa(s):</strong> <span style="font-weight:600;color:#0F766E;">${reisDesc}</span></div>
              <div style="margin-bottom:4px;font-size:12.5px;color:#475569;">• <strong>Instituciones en jurisdicción:</strong> ${colCountStr}</div>
              <div style="font-size:12.5px;color:#475569;">• <strong>Módulo de Concursos:</strong> ${hasConcursos ? 'Habilitado ✓' : 'Sin acceso 🔒 (El Administrador lo habilitará cuando corresponda)'}</div>
            </div>
            Al ingresar al sistema visualizarás tu <strong>Panel de Monitoreo y Seguimiento</strong> con tus instituciones asignadas. Por seguridad institucional, te sugerimos guardar tus credenciales en un lugar seguro.
          `,
          actionUrl: platformLoginUrl,
          actionText: 'Ingresar a la Plataforma'
        });
      } catch (mailErr) {
        console.warn('Aviso al despachar correo de bienvenida con credenciales:', mailErr);
      }

      // 7. Vista de éxito
      renderModalSuccess(overlay, {
        email,
        password,
        role,
        nombre,
        modalidadStr,
        reisDesc,
        colCountStr,
        hasConcursos
      }, closeModal);
      showToast(`Usuario ${email} (${nombre}) creado exitosamente.`);
    } catch (err) {
      console.error('Error al crear usuario:', err);

      if (tempApp) {
        try { await deleteApp(tempApp); } catch (_) {}
      }

      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>👤➕</span> <span>Crear y Autorizar Cuenta</span>';

      let msg = 'Ocurrió un error al registrar el usuario.';
      if (err.code === 'auth/email-already-in-use') {
        msg = `El correo ${email} ya tiene una cuenta registrada en Firebase Authentication. Si deseas modificar su jurisdicción o colegios a cargo, puedes hacerlo directamente desde el botón "📍 Jurisdicción" en la tabla de usuarios.`;
      } else if (err.code === 'auth/invalid-email') {
        msg = 'El formato del correo electrónico no es válido.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'La contraseña debe tener al menos 6 caracteres.';
      } else if (err.message) {
        msg = err.message;
      }

      errorAlert.innerHTML = `<strong>Error:</strong> ${esc(msg)}`;
      errorAlert.style.display = 'block';
    }
  };

  submitBtn.addEventListener('click', executeCreate);
  overlay.querySelector('#formCreateUser').addEventListener('submit', (e) => {
    e.preventDefault();
    executeCreate();
  });
}

/**
 * Muestra la vista de éxito con las credenciales creadas y botón para copiar
 */
function renderModalSuccess(overlay, { email, password, role, nombre, modalidadStr, reisDesc, colCountStr, hasConcursos }, onClose) {
  const modalBody = overlay.querySelector('#createUserModalBody');
  const modalFooter = overlay.querySelector('#createUserModalFooter');

  const roleLabel = role === 'admin' ? 'Administrador (Control Total)' : 'General (Especialista)';
  const loginUrl = window.location.origin + window.location.pathname;

  modalBody.innerHTML = `
    <div style="text-align:center;padding:10px 0 6px">
      <div style="width:58px;height:58px;border-radius:50%;background:#DCFCE7;color:#16A34A;display:inline-flex;align-items:center;justify-content:center;font-size:28px;margin-bottom:12px">
        ✓
      </div>
      <h4 style="margin:0 0 6px 0;font-size:18px;color:var(--navy-900);font-family:var(--serif)">¡Cuenta Creada Exitosamente!</h4>
      <p style="margin:0;font-size:13px;color:var(--text-600)">
        El usuario ha sido registrado en Firebase Authentication y autorizado en el sistema de monitoreo.
      </p>
    </div>

    <!-- Aviso de Notificación por Correo -->
    <div style="background:#F0FDF4;border:1px solid #86EFAC;border-radius:8px;padding:10px 14px;font-size:12.5px;color:#166534;display:flex;align-items:center;gap:10px">
      <span style="font-size:18px">✉️</span>
      <div>
        Se envió la notificación oficial con las credenciales de acceso a <strong>${esc(email)}</strong>.
      </div>
    </div>

    <!-- Tarjeta de Credenciales y Asignación -->
    <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:16px 18px;display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:8px">
        <span style="font-size:12px;color:var(--text-600);font-weight:600">DATOS DE LA CUENTA</span>
        <span class="badge" style="background:#E0F2FE;color:#0369A1;font-weight:700;font-size:11px;padding:3px 8px;border-radius:6px">${esc(roleLabel)}</span>
      </div>
      <div>
        <div style="font-size:11.5px;color:var(--text-600);margin-bottom:2px">Especialista:</div>
        <div style="font-size:14px;font-weight:700;color:var(--navy-900)">${esc(nombre)}</div>
      </div>
      <div>
        <div style="font-size:11.5px;color:var(--text-600);margin-bottom:2px">Correo Electrónico (Usuario):</div>
        <div style="font-size:13.5px;font-weight:600;color:var(--navy-900)">${esc(email)}</div>
      </div>
      <div>
        <div style="font-size:11.5px;color:var(--text-600);margin-bottom:2px">Contraseña Asignada:</div>
        <div style="font-size:14.5px;font-weight:700;color:#0F766E;font-family:monospace;background:#FFFFFF;border:1px solid #CBD5E1;padding:6px 10px;border-radius:6px;display:inline-block">
          ${esc(password)}
        </div>
      </div>
      <div style="font-size:12px;color:var(--text-600);line-height:1.5;border-top:1px solid #E2E8F0;padding-top:8px">
        <div>• <strong>Modalidad(es):</strong> ${esc(modalidadStr)}</div>
        <div>• <strong>RED(es):</strong> ${esc(reisDesc)}</div>
        <div>• <strong>Instituciones:</strong> ${esc(colCountStr)}</div>
        <div>• <strong>Módulo de Concursos:</strong> ${hasConcursos ? 'Habilitado ✓' : 'Sin acceso 🔒'}</div>
      </div>
      <div>
        <div style="font-size:11.5px;color:var(--text-600);margin-bottom:2px">Enlace de Inicio de Sesión:</div>
        <div style="font-size:12px;color:var(--blue-600);word-break:break-all">${esc(loginUrl)}</div>
      </div>
    </div>

    <div style="display:flex;gap:10px">
      <button type="button" id="btnCopyCreds" class="btn secondary" style="flex:1;padding:10px">
        📋 Copiar Credenciales
      </button>
    </div>
  `;

  modalFooter.innerHTML = `
    <button type="button" class="btn" id="btnAcceptSuccess" style="background:var(--navy-900);border-color:var(--navy-900);color:#FFFFFF">
      Aceptar y Finalizar
    </button>
  `;

  const btnCopy = modalBody.querySelector('#btnCopyCreds');
  btnCopy.addEventListener('click', async () => {
    const textToCopy = [
      'SISTEMA DE MONITOREO Y ACOMPAÑAMIENTO 2026 — UGEL 03',
      'Acceso al Sistema Web:',
      `URL: ${loginUrl}`,
      `Especialista: ${nombre}`,
      `Correo: ${email}`,
      `Contraseña: ${password}`,
      `Rol: ${roleLabel}`,
      `Modalidad(es): ${modalidadStr}`,
      `RED(es): ${reisDesc}`,
      `Instituciones: ${colCountStr}`,
      '-------------------------------------------------------',
      'Por seguridad institucional, te sugerimos guardar estas credenciales en un lugar seguro.'
    ].join('\n');

    try {
      await navigator.clipboard.writeText(textToCopy);
      btnCopy.textContent = '✅ ¡Credenciales Copiadas!';
      showToast('Datos copiados al portapapeles.');
      setTimeout(() => { btnCopy.textContent = '📋 Copiar Credenciales'; }, 2500);
    } catch (_) {
      showToast('No se pudo copiar automáticamente. Por favor selecciónalas manualmente.');
    }
  });

  modalFooter.querySelector('#btnAcceptSuccess').addEventListener('click', onClose);
}
