/* =========================================================================
   modales-limpieza.js — Diálogo modal seguro para depurar, seleccionar o vaciar
   fichas registradas de la base de datos de monitoreo.
   UGEL 03 · AGEBRE 2026
   ========================================================================= */

import {
  esc,
  showToast,
  lockBodyScroll,
  unlockBodyScroll,
  normalizeInstName,
  fmtDate
} from './core-utils.js';
import { compararFichasRepetidas, tieneRespuestas } from '../features/reportes/cobertura.js';
import { getSubmissionVisitaNum } from '../domain/fichas/index.js';
import { fichaSinDatos } from '../features/reportes/fichas-vacias.js';

const HORAS_FICHA_RECIENTE = 48;

/** Milisegundos de un Timestamp de Firestore, número o fecha en texto (0 si no hay). */
function aMilisegundos(v) {
  if (!v) return 0;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v.seconds === 'number') return v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
  return Number(v) || Date.parse(v) || 0;
}

/**
 * Abre el modal de administración para limpiar registros de monitoreo.
 * Permite:
 * 1. Depurar únicamente registros duplicados (misma IE + misma visita)
 * 2. Seleccionar registros específicos con casillas de verificación
 * 3. Vaciar todas las fichas registradas con confirmación de seguridad
 * 4. Borrar las fichas guardadas sin datos (de todo el sistema)
 *
 * @param {Object} options
 * @param {Array} options.statsList - Lista actual de { s: submission, st: stats }
 * @param {Object|null} options.ft - Ficha tipo activa o null
 * @param {boolean} options.isAllMode - Si está en modo "Todas las fichas"
 * @param {Object} options.dbNs - Conexión namespaced de Firestore
 * @param {Object} options.state - Estado global de la aplicación
 * @param {Function} options.onCompleted - Callback de actualización tras eliminar
 * @param {Function} [options.claveIE] - Identidad de I.E. (reportes de Gestión); conserva la ficha con respuestas
 */
export function openModalLimpiarRegistros({
  statsList = [],
  ft = null,
  isAllMode = false,
  dbNs = null,
  state = null,
  onCompleted = null,
  claveIE = null
} = {}) {
  const existingModal = document.getElementById('modalLimpiarRegistros');
  if (existingModal) {
    existingModal.remove();
    unlockBodyScroll();
  }

  const totalFichas = statsList.length;
  if (totalFichas === 0) {
    showToast('No hay fichas registradas para limpiar en esta vista.');
    return;
  }

  const fichaNombre = isAllMode
    ? 'Todas las fichas registradas'
    : (ft?.nombreCorto || ft?.nombre || 'Ficha seleccionada');

  // 1. Detectar duplicados (misma institución + misma visita + mismo tipo de ficha)
  const dupGroups = new Map();
  statsList.forEach(item => {
    const s = item.s;
    const normInst = normalizeInstName(s.institucion || '');
    const colId = s.colegioId ? `col_${s.colegioId}` : normInst;
    const vis = s.visita !== undefined && s.visita !== null ? String(s.visita).trim() : '1';
    // Con claveIE la vista es de una sola ficha de Gestión: I.E. unificada + visita real
    const key = claveIE
      ? `${claveIE(s)}|${getSubmissionVisitaNum(s, ft)}`
      : `${colId}|${vis}|${s.fichaTypeId || ''}`;

    if (!dupGroups.has(key)) {
      dupGroups.set(key, []);
    }
    dupGroups.get(key).push(item);
  });

  const duplicateItemsToDelete = [];
  const duplicateClusters = [];

  dupGroups.forEach((group) => {
    if (group.length > 1) {
      // Ordenar: el más reciente o con puntaje más alto queda primero (se conserva).
      // Una ficha sin respuestas nunca se conserva en lugar de otra que sí las tiene.
      group.sort(claveIE ? compararFichasRepetidas : (a, b) => {
        const dif = Number(tieneRespuestas(b.st)) - Number(tieneRespuestas(a.st));
        if (dif !== 0) return dif;
        const tB = Number(b.s.updatedAt || b.s.createdAt || 0);
        const tA = Number(a.s.updatedAt || a.s.createdAt || 0);
        if (tB !== tA) return tB - tA;
        return (Number(b.st?.puntaje) || 0) - (Number(a.st?.puntaje) || 0);
      });

      const aConservar = group[0];
      const aEliminar = group.slice(1);
      aEliminar.forEach(dup => duplicateItemsToDelete.push(dup));
      duplicateClusters.push({ aConservar, aEliminar });
    }
  });

  const numDuplicados = duplicateItemsToDelete.length;

  // Fichas en blanco: se buscan en TODO el sistema, no solo en la vista filtrada
  const todasLasFichas = Array.isArray(state?.submissions) ? state.submissions : statsList.map(x => x.s);
  const limiteReciente = Date.now() - HORAS_FICHA_RECIENTE * 3600 * 1000;
  const fichasVacias = todasLasFichas
    .filter(s => s?.id && fichaSinDatos(s))
    .map(s => {
      const guardado = aMilisegundos(s.updatedAt || s.createdAt);
      return {
        s,
        guardado,
        updatedAt: aMilisegundos(s.updatedAt),
        reciente: guardado > limiteReciente
      };
    })
    .sort((a, b) => String(a.s.institucion || '').localeCompare(String(b.s.institucion || ''), 'es'));
  const numVacias = fichasVacias.length;
  const nombreTipoFicha = (s) => s.fichaTypeNombre
    || (state?.fichaTypes || []).find(f => f.id === s.fichaTypeId)?.nombre
    || s.fichaTypeId || '—';

  // 2. Construir el modal en el DOM
  lockBodyScroll();
  const overlay = document.createElement('div');
  overlay.id = 'modalLimpiarRegistros';
  overlay.className = 'downloadModalOverlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');

  overlay.innerHTML = `
    <div class="downloadModalCard" style="max-width:760px;width:95vw;max-height:92vh;display:flex;flex-direction:column;border-radius:12px;overflow:hidden">
      <!-- Encabezado del modal -->
      <div class="downloadModalHeader" style="background:#0F172A;border-bottom:3px solid #EF4444;padding:16px 20px">
        <div>
          <h3 style="color:#FFF;font-size:18px;display:flex;align-items:center;gap:8px;margin:0">
            <span>🗑️</span> Limpiar Registros de Monitoreo
          </h3>
          <div class="sub" style="color:#FCA5A5;font-size:12px;margin-top:3px;text-transform:none">
            ${esc(fichaNombre)} · <strong>${totalFichas}</strong> fichas en la vista actual
          </div>
        </div>
        <button type="button" class="downloadModalClose" id="btnCerrarModalLimpieza" aria-label="Cerrar" style="color:#94A3B8;font-size:22px;border:none;background:transparent;cursor:pointer">✕</button>
      </div>

      <!-- Barra de pestañas -->
      <div style="background:#F8FAFC;border-bottom:1px solid #E2E8F0;display:flex;flex-wrap:wrap;gap:4px;padding:8px 16px;flex-shrink:0">
        <button type="button" class="tabBtnLimpieza active" data-tab="duplicados" style="padding:7px 14px;border:none;background:#FFF;color:#0F172A;font-weight:700;font-size:12.5px;border-radius:6px;cursor:pointer;border:1px solid #CBD5E1">
          🧹 Limpiar duplicados ${numDuplicados > 0 ? `<span class="badge" style="background:#EF4444;color:#FFF;padding:1px 6px;border-radius:10px;font-size:10px;margin-left:4px">${numDuplicados}</span>` : ''}
        </button>
        <button type="button" class="tabBtnLimpieza" data-tab="seleccion" style="padding:7px 14px;border:none;background:transparent;color:#64748B;font-weight:700;font-size:12.5px;border-radius:6px;cursor:pointer">
          📋 Selección manual
        </button>
        <button type="button" class="tabBtnLimpieza" data-tab="vacias" style="padding:7px 14px;border:none;background:transparent;color:#64748B;font-weight:700;font-size:12.5px;border-radius:6px;cursor:pointer">
          📭 Fichas sin datos (${numVacias})
        </button>
        <button type="button" class="tabBtnLimpieza" data-tab="vaciar" style="padding:7px 14px;border:none;background:transparent;color:#DC2626;font-weight:700;font-size:12.5px;border-radius:6px;cursor:pointer">
          ⚠️ Vaciar sección filtrada (${totalFichas})
        </button>
      </div>

      <!-- Cuerpo del modal -->
      <div class="downloadModalBody" style="padding:18px 22px;flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:14px;background:#FFF">

        <!-- PANEL 1: DUPLICADOS -->
        <div id="tabPanelDuplicados" class="tabPanelLimpieza">
          ${numDuplicados > 0 ? `
            <div style="background:#FEF2F2;border:1px solid #FECACA;border-left:4px solid #EF4444;border-radius:8px;padding:12px 14px;margin-bottom:12px">
              <strong style="color:#991B1B;font-size:13px;display:flex;align-items:center;gap:6px">
                <span>⚠️</span> Se detectaron ${numDuplicados} registro(s) duplicado(s)
              </strong>
              <p style="margin:4px 0 0 0;font-size:12px;color:#7F1D1D;line-height:1.4">
                Hay instituciones con más de una ficha registrada para la misma visita. Al ejecutar esta opción se conservará automáticamente el registro con respuestas (si hay varios, el más reciente) y se eliminarán las copias redundantes.
              </p>
            </div>

            <div style="border:1px solid #E2E8F0;border-radius:8px;max-height:260px;overflow-y:auto">
              <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
                <thead style="background:#F1F5F9;position:sticky;top:0">
                  <tr>
                    <th style="padding:7px 10px;border-bottom:1px solid #CBD5E1">Institución Educativa</th>
                    <th style="padding:7px 10px;border-bottom:1px solid #CBD5E1;text-align:center">Visita</th>
                    <th style="padding:7px 10px;border-bottom:1px solid #CBD5E1;text-align:center">Fichas repetidas</th>
                    <th style="padding:7px 10px;border-bottom:1px solid #CBD5E1">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  ${duplicateClusters.map(c => `
                    <tr style="border-bottom:1px solid #F1F5F9">
                      <td style="padding:7px 10px;font-weight:700;color:#0F172A">
                        ${esc(c.aConservar.s.institucion)}
                        <div style="font-size:10.5px;font-weight:normal;color:#64748B">Conserva: ${fmtDate(c.aConservar.s.fecha)} (${c.aConservar.st?.puntaje !== undefined ? c.aConservar.st.puntaje + ' pts' : 'Guardada'})</div>
                      </td>
                      <td style="padding:7px 10px;text-align:center;font-weight:700">V${c.aConservar.s.visita || 1}</td>
                      <td style="padding:7px 10px;text-align:center">
                        <span class="badge" style="background:#FEE2E2;color:#991B1B;padding:2px 6px;font-weight:700">${c.aEliminar.length + 1} registros</span>
                      </td>
                      <td style="padding:7px 10px;color:#DC2626;font-size:11.5px">
                        Elimina ${c.aEliminar.length} copia(s)
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <div style="margin-top:16px;text-align:right">
              <button type="button" id="btnEjecutarLimpiezaDuplicados" style="background:#DC2626;color:#FFF;border:none;border-radius:6px;padding:9px 18px;font-size:13px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px">
                <span>🧹</span> Eliminar ${numDuplicados} duplicado(s) ahora
              </button>
            </div>
          ` : `
            <div style="text-align:center;padding:36px 20px;background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:8px">
              <div style="font-size:32px;margin-bottom:8px">✨</div>
              <strong style="color:#0F172A;font-size:14px;display:block">No se encontraron fichas duplicadas</strong>
              <p style="color:#64748B;font-size:12.5px;margin:4px 0 0 0">
                Cada institución cuenta con un único registro por visita en la lista actual. Si deseas eliminar registros individuales o vaciar la lista, usa las pestañas superiores.
              </p>
            </div>
          `}
        </div>

        <!-- PANEL 2: SELECCIÓN MANUAL -->
        <div id="tabPanelSeleccion" class="tabPanelLimpieza" style="display:none">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px">
            <div style="display:flex;align-items:center;gap:8px">
              <label style="font-size:12px;font-weight:700;color:#0F172A;display:flex;align-items:center;gap:6px;cursor:pointer">
                <input type="checkbox" id="chkMarcarTodas" style="cursor:pointer">
                <span>Seleccionar todas (${totalFichas})</span>
              </label>
              <span id="lblSeleccionadasCount" style="font-size:12px;color:#64748B">· 0 seleccionadas</span>
            </div>
            <input type="text" id="txtBuscarEnLista" placeholder="Filtrar IE en la lista..." style="padding:4px 8px;font-size:12px;border:1px solid #CBD5E1;border-radius:5px;width:200px">
          </div>

          <div style="border:1px solid #E2E8F0;border-radius:8px;max-height:280px;overflow-y:auto">
            <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
              <thead style="background:#F1F5F9;position:sticky;top:0;z-index:2">
                <tr>
                  <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1;width:32px;text-align:center">✓</th>
                  <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1">Institución Educativa</th>
                  <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1;text-align:center">Visita</th>
                  <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1">Fecha</th>
                  <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1">Puntaje</th>
                  <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1">Responsable</th>
                </tr>
              </thead>
              <tbody id="tbodySeleccionFichas">
                ${statsList.map(item => {
                  const s = item.s;
                  const st = item.st;
                  const ptStr = st?.puntaje !== undefined && st?.puntaje !== null ? `${st.puntaje} pts` : (s.puntaje !== undefined ? `${s.puntaje} pts` : '—');
                  return `
                    <tr class="rowItemManual" data-id="${esc(s.id)}" data-name="${esc((s.institucion || '').toLowerCase())}" style="border-bottom:1px solid #F1F5F9;cursor:pointer">
                      <td style="padding:6px 10px;text-align:center">
                        <input type="checkbox" class="chkFichaItem" value="${esc(s.id)}" style="cursor:pointer">
                      </td>
                      <td style="padding:6px 10px;font-weight:700;color:#0F172A">${esc(s.institucion)}</td>
                      <td style="padding:6px 10px;text-align:center;font-weight:700">V${s.visita || 1}</td>
                      <td style="padding:6px 10px;color:#64748B">${fmtDate(s.fecha)}</td>
                      <td style="padding:6px 10px;font-weight:700">${esc(ptStr)}</td>
                      <td style="padding:6px 10px;color:#64748B;font-size:11px">${esc(s.responsable || '—')}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
            <span style="font-size:11.5px;color:#64748B">Haz clic en las filas para marcar o desmarcar fichas.</span>
            <button type="button" id="btnEjecutarLimpiezaSeleccionadas" disabled style="background:#DC2626;color:#FFF;border:none;border-radius:6px;padding:8px 16px;font-size:12.5px;font-weight:700;cursor:not-allowed;opacity:0.5;display:inline-flex;align-items:center;gap:6px">
              <span>🗑️</span> Eliminar seleccionadas (0)
            </button>
          </div>
        </div>

        <!-- PANEL 4: FICHAS SIN DATOS -->
        <div id="tabPanelVacias" class="tabPanelLimpieza" style="display:none">
          ${numVacias > 0 ? `
            <div style="background:#FFFBEB;border:1px solid #FDE68A;border-left:4px solid #F59E0B;border-radius:8px;padding:12px 14px;margin-bottom:12px;font-size:12px;color:#78350F;line-height:1.5">
              <strong style="display:block;font-size:13px">Revisa todas las fichas y visitas del sistema, no solo lo filtrado.</strong>
              Se considera «sin datos» la ficha sin respuestas, observaciones, compromisos ni datos de docentes: solo tiene identificación.
              <strong>El borrado es permanente.</strong> Las guardadas en las últimas ${HORAS_FICHA_RECIENTE} horas aparecen sin marcar, porque alguien puede estar completándolas.
            </div>

            <div style="border:1px solid #E2E8F0;border-radius:8px;max-height:280px;overflow:auto">
              <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
                <thead style="background:#F1F5F9;position:sticky;top:0;z-index:2">
                  <tr>
                    <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1;width:32px;text-align:center">✓</th>
                    <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1">Institución Educativa</th>
                    <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1">Tipo de ficha</th>
                    <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1;text-align:center">Visita</th>
                    <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1">Fecha</th>
                    <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1">Responsable</th>
                    <th style="padding:6px 10px;border-bottom:1px solid #CBD5E1">Último guardado</th>
                  </tr>
                </thead>
                <tbody>
                  ${fichasVacias.map(({ s, guardado, reciente }) => `
                    <tr style="border-bottom:1px solid #F1F5F9">
                      <td style="padding:6px 10px;text-align:center">
                        <input type="checkbox" class="chkFichaVacia" value="${esc(s.id)}" ${guardado && !reciente ? 'checked' : ''} style="cursor:pointer">
                      </td>
                      <td style="padding:6px 10px;font-weight:700;color:#0F172A">${esc(s.institucion || '—')}</td>
                      <td style="padding:6px 10px;color:#64748B;font-size:11px">${esc(nombreTipoFicha(s))}</td>
                      <td style="padding:6px 10px;text-align:center;font-weight:700">V${esc(String(s.visita || 1))}</td>
                      <td style="padding:6px 10px;color:#64748B">${esc(fmtDate(String(s.fecha || '')))}</td>
                      <td style="padding:6px 10px;color:#64748B;font-size:11px">${esc(s.responsable || '—')}</td>
                      <td style="padding:6px 10px;color:#64748B;font-size:11px">
                        ${esc(guardado ? new Date(guardado).toLocaleString('es-PE') : 'Sin fecha')}
                        ${reciente ? '<span class="badge" style="background:#FEF3C7;color:#92400E;padding:1px 6px;font-weight:700;margin-left:4px">Reciente</span>' : ''}
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <div style="margin-top:14px;text-align:right">
              <button type="button" id="btnEjecutarLimpiezaVacias" style="background:#DC2626;color:#FFF;border:none;border-radius:6px;padding:8px 16px;font-size:12.5px;font-weight:700;cursor:pointer">
                🗑️ Eliminar ${fichasVacias.filter(f => f.guardado && !f.reciente).length} ficha(s) sin datos
              </button>
            </div>
          ` : `
            <div style="text-align:center;padding:36px 20px;background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:8px">
              <div style="font-size:32px;margin-bottom:8px">✨</div>
              <strong style="color:#0F172A;font-size:14px;display:block">No hay fichas sin datos</strong>
              <p style="color:#64748B;font-size:12.5px;margin:4px 0 0 0">
                Se revisaron todas las fichas y visitas del sistema y todas tienen algún dato registrado.
              </p>
            </div>
          `}
        </div>

        <!-- PANEL 3: VACIAR TODO -->
        <div id="tabPanelVaciar" class="tabPanelLimpieza" style="display:none">
          <div style="background:#FFF1F2;border:1px solid #FECDD3;border-left:4px solid #E11D48;border-radius:8px;padding:14px 16px">
            <div style="display:flex;align-items:center;gap:8px;color:#9F1239;font-weight:800;font-size:14px">
              <span>⚠️</span> Acción destructiva: Vaciar registros filtrados
            </div>
            <p style="margin:8px 0 0 0;font-size:12.5px;color:#881337;line-height:1.5">
              Se eliminarán de forma permanente las <strong>${totalFichas} fichas registradas</strong> mostradas actualmente para:
              <br><strong style="font-size:13px;color:#0F172A">«${esc(fichaNombre)}»</strong>
            </p>
            <p style="margin:8px 0 0 0;font-size:12px;color:#9F1239">
              Esta acción no se puede deshacer y actualizará de inmediato la base de datos de Firestore y los reportes institucionales.
            </p>
          </div>

          <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;padding:14px 16px;margin-top:12px">
            <label for="txtConfirmacionEliminar" style="display:block;font-size:12.5px;font-weight:700;color:#0F172A;margin-bottom:6px">
              Para confirmar el borrado total, escribe la palabra <span style="color:#E11D48;font-family:monospace;font-size:13px">ELIMINAR</span> a continuación:
            </label>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
              <input type="text" id="txtConfirmacionEliminar" placeholder="Escribe ELIMINAR" style="padding:7px 12px;border:2px solid #CBD5E1;border-radius:6px;font-size:13px;font-weight:700;text-transform:uppercase;max-width:240px;outline:none">
              <button type="button" id="btnEjecutarVaciarTodo" disabled style="background:#BE123C;color:#FFF;border:none;border-radius:6px;padding:8px 18px;font-size:13px;font-weight:700;cursor:not-allowed;opacity:0.4;display:inline-flex;align-items:center;gap:6px">
                <span>⚠️</span> Sí, vaciar las ${totalFichas} fichas de esta sección
              </button>
            </div>
          </div>
        </div>

      </div>

      <!-- Pie del modal -->
      <div class="downloadModalFooter" style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:12px 20px;display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:11.5px;color:#64748B">Solo administradores pueden realizar limpiezas en la base de datos.</span>
        <button type="button" class="btn secondary small" id="btnCancelarModalLimpieza" style="padding:6px 14px;font-size:12.5px;border-radius:6px;cursor:pointer">
          Cerrar
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  // =========================================================================
  // CONTROLADORES Y LÓGICA DE EVENTOS DEL MODAL
  // =========================================================================
  const closeModal = () => {
    overlay.remove();
    unlockBodyScroll();
  };

  overlay.querySelector('#btnCerrarModalLimpieza').addEventListener('click', closeModal);
  overlay.querySelector('#btnCancelarModalLimpieza').addEventListener('click', closeModal);

  // Cerrar al hacer clic en el backdrop oscuro
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });

  // Cerrar con Escape
  const escHandler = (e) => {
    if (e.key === 'Escape') {
      closeModal();
      document.removeEventListener('keydown', escHandler);
    }
  };
  document.addEventListener('keydown', escHandler);

  // Cambio de pestañas
  const tabButtons = overlay.querySelectorAll('.tabBtnLimpieza');
  const tabPanels = {
    duplicados: overlay.querySelector('#tabPanelDuplicados'),
    seleccion: overlay.querySelector('#tabPanelSeleccion'),
    vacias: overlay.querySelector('#tabPanelVacias'),
    vaciar: overlay.querySelector('#tabPanelVaciar')
  };

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabButtons.forEach(b => {
        b.style.background = 'transparent';
        b.style.color = b.dataset.tab === 'vaciar' ? '#DC2626' : '#64748B';
        b.style.border = 'none';
      });
      btn.style.background = '#FFF';
      btn.style.color = '#0F172A';
      btn.style.border = '1px solid #CBD5E1';

      Object.keys(tabPanels).forEach(k => {
        if (tabPanels[k]) tabPanels[k].style.display = (k === target ? 'block' : 'none');
      });
    });
  });

  // -------------------------------------------------------------------------
  // FUNCIÓN AUXILIAR PARA ELIMINAR DE FIRESTORE EN LOTES SEGUROS
  // -------------------------------------------------------------------------
  const executeDeleteIds = async (idsToDelete, actionLabel) => {
    if (!Array.isArray(idsToDelete) || idsToDelete.length === 0) return;

    const count = idsToDelete.length;
    showToast(`Eliminando ${count} registro(s)...`);

    try {
      if (dbNs) {
        // Lotes de 400 para respetar el límite de 500 operaciones de Firestore
        const chunkSize = 400;
        for (let i = 0; i < idsToDelete.length; i += chunkSize) {
          const chunk = idsToDelete.slice(i, i + chunkSize);
          const batch = dbNs.batch();
          chunk.forEach(id => {
            batch.delete(dbNs.collection('submissions').doc(id));
          });
          await batch.commit();
        }
      }

      // Actualizar estado local
      const deletedSet = new Set(idsToDelete);
      if (state && Array.isArray(state.submissions)) {
        state.submissions = state.submissions.filter(s => !deletedSet.has(s.id));
      }

      closeModal();
      showToast(`Se eliminaron ${count} registro(s) exitosamente (${actionLabel}).`);

      if (typeof onCompleted === 'function') {
        onCompleted();
      }
    } catch (err) {
      console.error('Error al eliminar registros en lote:', err);
      showToast('Error al eliminar los registros: ' + (err.message || 'Error de red'));
    }
  };

  // -------------------------------------------------------------------------
  // ACCIÓN 1: ELIMINAR DUPLICADOS
  // -------------------------------------------------------------------------
  const btnDuplicados = overlay.querySelector('#btnEjecutarLimpiezaDuplicados');
  if (btnDuplicados) {
    btnDuplicados.addEventListener('click', async () => {
      const ids = duplicateItemsToDelete.map(x => x.s.id);
      if (ids.length === 0) return;
      if (!confirm(`¿Confirmas eliminar ${ids.length} registro(s) duplicado(s)? Se mantendrá la versión más reciente de cada IE.`)) {
        return;
      }
      btnDuplicados.disabled = true;
      btnDuplicados.innerText = 'Eliminando...';
      await executeDeleteIds(ids, 'Depuración de duplicados');
    });
  }

  // -------------------------------------------------------------------------
  // ACCIÓN 2: SELECCIÓN MANUAL DE REGISTROS
  // -------------------------------------------------------------------------
  const chkAll = overlay.querySelector('#chkMarcarTodas');
  const chkItems = overlay.querySelectorAll('.chkFichaItem');
  const lblCount = overlay.querySelector('#lblSeleccionadasCount');
  const btnEliminarSel = overlay.querySelector('#btnEjecutarLimpiezaSeleccionadas');
  const txtBuscar = overlay.querySelector('#txtBuscarEnLista');
  const rowsManual = overlay.querySelectorAll('.rowItemManual');

  const updateSelectionState = () => {
    const selected = Array.from(chkItems).filter(c => c.checked).map(c => c.value);
    const cnt = selected.length;
    if (lblCount) lblCount.textContent = `· ${cnt} seleccionadas`;
    if (btnEliminarSel) {
      btnEliminarSel.innerText = `🗑️ Eliminar seleccionadas (${cnt})`;
      if (cnt > 0) {
        btnEliminarSel.disabled = false;
        btnEliminarSel.style.cursor = 'pointer';
        btnEliminarSel.style.opacity = '1';
      } else {
        btnEliminarSel.disabled = true;
        btnEliminarSel.style.cursor = 'not-allowed';
        btnEliminarSel.style.opacity = '0.5';
      }
    }
  };

  if (chkAll) {
    chkAll.addEventListener('change', () => {
      const isChecked = chkAll.checked;
      chkItems.forEach(chk => {
        const row = chk.closest('tr');
        if (!row || row.style.display !== 'none') {
          chk.checked = isChecked;
        }
      });
      updateSelectionState();
    });
  }

  chkItems.forEach(chk => {
    chk.addEventListener('change', updateSelectionState);
  });

  // Clic en la fila marca el checkbox
  rowsManual.forEach(row => {
    row.addEventListener('click', (e) => {
      if (e.target.tagName.toLowerCase() === 'input') return;
      const chk = row.querySelector('.chkFichaItem');
      if (chk) {
        chk.checked = !chk.checked;
        updateSelectionState();
      }
    });
  });

  // Filtro de búsqueda rápida en el panel manual
  if (txtBuscar) {
    txtBuscar.addEventListener('input', () => {
      const q = txtBuscar.value.toLowerCase().trim();
      rowsManual.forEach(r => {
        const name = r.dataset.name || '';
        r.style.display = (!q || name.includes(q)) ? '' : 'none';
      });
    });
  }

  if (btnEliminarSel) {
    btnEliminarSel.addEventListener('click', async () => {
      const ids = Array.from(chkItems).filter(c => c.checked).map(c => c.value);
      if (ids.length === 0) return;
      if (!confirm(`¿Confirmas eliminar permanentemente los ${ids.length} registros seleccionados?`)) {
        return;
      }
      btnEliminarSel.disabled = true;
      btnEliminarSel.innerText = 'Eliminando...';
      await executeDeleteIds(ids, 'Selección manual');
    });
  }

  // -------------------------------------------------------------------------
  // ACCIÓN 4: ELIMINAR FICHAS SIN DATOS
  // -------------------------------------------------------------------------
  const btnVacias = overlay.querySelector('#btnEjecutarLimpiezaVacias');
  const chkVacias = overlay.querySelectorAll('.chkFichaVacia');
  const marcadasVacias = () => Array.from(chkVacias).filter(c => c.checked).map(c => c.value);

  const updateVaciasState = () => {
    if (!btnVacias) return;
    const cnt = marcadasVacias().length;
    btnVacias.innerText = `🗑️ Eliminar ${cnt} ficha(s) sin datos`;
    btnVacias.disabled = cnt === 0;
    btnVacias.style.cursor = cnt === 0 ? 'not-allowed' : 'pointer';
    btnVacias.style.opacity = cnt === 0 ? '0.5' : '1';
  };

  // Revisa cada ficha contra el servidor (la caché local puede estar desactualizada).
  // La transacción puede reintentarse: solo devuelve el resultado.
  const borrarSiSigueVacia = (id, updatedAtListado) => dbNs.runTransaction(async (tx) => {
    const ref = dbNs.collection('submissions').doc(id);
    const snap = await tx.get(ref);
    if (!snap.exists) return 'inexistente';
    const data = snap.data();
    if (!fichaSinDatos({ ...data, id }) || aMilisegundos(data.updatedAt) !== updatedAtListado) return 'conservada';
    tx.delete(ref);
    return 'borrada';
  });

  const executeDeleteVacias = async (ids) => {
    const listado = new Map(fichasVacias.map(f => [f.s.id, f.updatedAt]));
    const conteo = { borrada: 0, inexistente: 0, conservada: 0, fallida: 0 };
    const quitar = new Set();
    showToast(`Revisando y eliminando ${ids.length} ficha(s)...`);

    for (let i = 0; i < ids.length; i += 5) {
      const tanda = ids.slice(i, i + 5);
      const resultados = await Promise.allSettled(tanda.map(id => borrarSiSigueVacia(id, listado.get(id))));
      resultados.forEach((r, j) => {
        if (r.status === 'rejected') {
          console.error('Error al eliminar ficha sin datos:', tanda[j], r.reason);
          conteo.fallida++;
          return;
        }
        conteo[r.value]++;
        if (r.value !== 'conservada') quitar.add(tanda[j]);
      });
    }

    if (state && Array.isArray(state.submissions)) {
      state.submissions = state.submissions.filter(s => !quitar.has(s.id));
    }

    if (overlay.isConnected !== false) closeModal();
    showToast([
      `${conteo.borrada} ficha(s) sin datos eliminada(s)`,
      conteo.inexistente ? `${conteo.inexistente} ya no existían` : '',
      conteo.conservada ? `${conteo.conservada} conservada(s) porque ahora tienen datos o cambiaron` : '',
      conteo.fallida ? `${conteo.fallida} fallida(s)` : ''
    ].filter(Boolean).join(' · ') + '.');

    if (typeof onCompleted === 'function') {
      onCompleted();
    }
  };

  if (btnVacias) {
    chkVacias.forEach(chk => chk.addEventListener('change', updateVaciasState));
    updateVaciasState();

    btnVacias.addEventListener('click', async () => {
      const ids = marcadasVacias();
      if (ids.length === 0) return;
      if (typeof dbNs?.runTransaction !== 'function') {
        showToast('Sin conexión con la base de datos: no se eliminó ninguna ficha.');
        return;
      }
      if (!confirm(`¿Confirmas eliminar ${ids.length} ficha(s) sin datos? Esta acción no se puede deshacer.`)) {
        return;
      }
      btnVacias.disabled = true;
      btnVacias.innerText = 'Eliminando...';
      await executeDeleteVacias(ids);
    });
  }

  // -------------------------------------------------------------------------
  // ACCIÓN 3: VACIAR TODOS LOS REGISTROS
  // -------------------------------------------------------------------------
  const txtConfirm = overlay.querySelector('#txtConfirmacionEliminar');
  const btnVaciarTodo = overlay.querySelector('#btnEjecutarVaciarTodo');

  if (txtConfirm && btnVaciarTodo) {
    txtConfirm.addEventListener('input', () => {
      const val = txtConfirm.value.trim().toUpperCase();
      if (val === 'ELIMINAR') {
        btnVaciarTodo.disabled = false;
        btnVaciarTodo.style.cursor = 'pointer';
        btnVaciarTodo.style.opacity = '1';
        btnVaciarTodo.style.background = '#DC2626';
      } else {
        btnVaciarTodo.disabled = true;
        btnVaciarTodo.style.cursor = 'not-allowed';
        btnVaciarTodo.style.opacity = '0.4';
        btnVaciarTodo.style.background = '#BE123C';
      }
    });

    btnVaciarTodo.addEventListener('click', async () => {
      const allIds = statsList.map(x => x.s.id);
      if (allIds.length === 0) return;
      if (!confirm(`¡ADVERTENCIA FINAL!\nEstás a punto de vaciar ${allIds.length} fichas registradas de la base de datos.\n¿Deseas continuar?`)) {
        return;
      }
      btnVaciarTodo.disabled = true;
      btnVaciarTodo.innerText = 'Vaciando registros...';
      await executeDeleteIds(allIds, 'Vaciado total');
    });
  }
}
