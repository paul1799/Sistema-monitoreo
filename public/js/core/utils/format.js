/* =========================================================================
   core/utils/format.js — Formateadores de nombres, directores y metadatos de ficha
   UGEL 03 · Sistema de Monitoreo y Acompañamiento 2026
   ========================================================================= */

import { normalizeText, normalizeReiNumber, normalizeReiList } from './text.js';

/* ── Formateador Unificado de Nombres ───────────────────────────────────── */
export function formatearNombre(p) {
  if (!p) return '—';
  if (typeof p === 'string') {
    const s = p.trim();
    if (s === '[object Object]' || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') return '—';
    return s || '—';
  }
  if (typeof p === 'object') {
    const ap = (p.apellidos || p.apellidoPaterno || '').trim();
    const nom = (p.nombres || p.nombre || p.nombreCompleto || p.nombresApellidos || '').trim();
    if (ap && nom) return `${ap}, ${nom}`;
    return ap || nom || '—';
  }
  return String(p);
}

export function formatPersonName(person) {
  return formatearNombre(person);
}

export function resolveDirectorName(sub = null, colegio = null) {
  if (!sub && !colegio) return '—';
  const dirSource = (sub && sub.director !== undefined && sub.director !== null) ? sub.director : null;
  if (dirSource && typeof dirSource === 'object') {
    const n = (dirSource.nombre || dirSource.nombres || dirSource.nombresApellidos || dirSource.nombreCompleto || '').trim();
    if (n) return n;
  } else if (typeof dirSource === 'string') {
    const s = dirSource.trim();
    if (s && s !== '[object Object]' && s.toLowerCase() !== 'null' && s.toLowerCase() !== 'undefined' && s !== '—') {
      return s;
    }
  }
  if (sub && sub.directorNombre && typeof sub.directorNombre === 'string') {
    const s = sub.directorNombre.trim();
    if (s && s !== '[object Object]' && s !== '—') return s;
  }
  if (colegio && colegio.director) {
    if (typeof colegio.director === 'object') {
      const n = (colegio.director.nombre || colegio.director.nombres || '').trim();
      if (n) return n;
    } else if (typeof colegio.director === 'string') {
      const s = colegio.director.trim();
      if (s && s !== '[object Object]' && s !== '—') return s;
    }
  }
  return '—';
}

/* ── Paleta oficial y deductores de tipos de ficha ────────────────────── */
export const FICHA_PALETTE = [
  { id: 'blue', name: 'Azul Institucional', hex: '#1E40AF', bg: '#EFF6FF', border: '#93C5FD' },
  { id: 'emerald', name: 'Verde Esmeralda', hex: '#047857', bg: '#ECFDF5', border: '#6EE7B7' },
  { id: 'purple', name: 'Púrpura', hex: '#6D28D9', bg: '#F5F3FF', border: '#C4B5FD' },
  { id: 'amber', name: 'Ámbar Dorado', hex: '#B45309', bg: '#FFFBEB', border: '#FCD34D' },
  { id: 'crimson', name: 'Rojo Carmesí', hex: '#B91C1C', bg: '#FEF2F2', border: '#FCA5A5' },
  { id: 'teal', name: 'Turquesa Oscuro', hex: '#0F766E', bg: '#F0FDFA', border: '#5EEAD4' },
  { id: 'indigo', name: 'Índigo', hex: '#4338CA', bg: '#EEF2FF', border: '#A5B4FC' },
  { id: 'cyan', name: 'Cian Profundo', hex: '#0E7490', bg: '#ECFEFF', border: '#67E8F9' },
  { id: 'rose', name: 'Rosa Palo', hex: '#BE185D', bg: '#FDF2F8', border: '#F472B6' },
  { id: 'slate', name: 'Gris Pizarra', hex: '#334155', bg: '#F8FAFC', border: '#94A3B8' },
];

/** Asigna o deduce un color accesible y consistente para un tipo de ficha */
export function getFichaColor(ft, index = 0) {
  if (ft && ft.color) {
    const hex = String(ft.color).trim();
    const found = FICHA_PALETTE.find(p => p.hex.toLowerCase() === hex.toLowerCase() || p.id === hex.toLowerCase());
    if (found) return found;
    return { id: 'custom', name: 'Personalizado', hex: hex, bg: '#F8FAFC', border: hex };
  }
  let hash = 0;
  const str = (ft && (ft.id || ft.nombre)) ? String(ft.id || ft.nombre) : String(index);
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) & 0xffffffff;
  const idx = Math.abs(hash) % FICHA_PALETTE.length;
  return FICHA_PALETTE[idx];
}

/** Deduce la modalidad o nivel institucional a partir del nombre o metadatos de la ficha */
export function getFichaModalidad(ft) {
  if (ft && ft.modalidad && String(ft.modalidad).trim()) return String(ft.modalidad).trim();
  const text = ((ft && ft.nombre) || '' + ' ' + ((ft && ft.descripcion) || '')).toUpperCase();
  if (text.includes('CEBE') && text.includes('PRITE')) return 'CEBE / PRITE';
  if (text.includes('CEBE')) return 'CEBE';
  if (text.includes('PRITE')) return 'PRITE';
  if (text.includes('JEC')) return 'JEC';
  if (text.includes('DIRECTIVO')) return 'Directivos';
  if (text.includes('DOCENTE') || text.includes('RÚBRICA') || text.includes('RUBRICA') || text.includes('AULA')) return 'Docentes';
  if (text.includes('TUTORÍA') || text.includes('TUTORIA')) return 'Tutoría (JEC)';
  if (text.includes('EBR')) return 'EBR';
  if (text.includes('EBA')) return 'EBA';
  return 'General';
}

/**
 * Determina si un registro de responsable corresponde a la modalidad EBE y/o PRITE
 * según los datos registrados en el Directorio de Responsables (state.responsables).
 * Excluye especialistas exclusivos de EBR.
 */
export function isEbeOrPriteResponsable(r) {
  if (!r || typeof r !== 'object') return false;
  const mod = normalizeText(r.modalidad || '');
  const esp = normalizeText(r.especialista || '');
  const cargo = normalizeText(r.cargo || '');

  // 1. Verificación directa de modalidad
  if (mod.includes('ebe') || mod.includes('prite')) return true;
  if (mod === 'ambas' || (mod.includes('ebr') && mod.includes('ebe'))) return true;

  // 2. Verificación por área / especialidad o cargo oficial
  if (esp.includes('ebe') || esp.includes('prite')) return true;
  if (cargo.includes('ebe') || cargo.includes('prite')) return true;

  return false;
}

/**
 * Determina si un tipo de ficha se encuentra activo para monitoreo.
 * Por defecto es true (retrocompatible), salvo que se desactive explícitamente con activo === false.
 */
export function isFichaActiva(ft) {
  if (!ft) return false;
  return ft.activo !== false;
}

/**
 * Normaliza la modalidad de un especialista/responsable preservando EBR, EBE, JEC y combinaciones.
 * Corrige casos legados donde la especialista JEC aparecía marcada como 'EBR'.
 */
export function normalizeResponsableModalidad(rawMod, extraHint = null) {
  const rawStr = Array.isArray(rawMod)
    ? rawMod.join(', ')
    : String(rawMod || '');
  const mNorm = normalizeText(rawStr);

  const hintRed = normalizeText(extraHint?.red || (Array.isArray(extraHint?.reis) ? extraHint.reis.join(' ') : '') || '');
  const hintEsp = normalizeText(extraHint?.especialista || '');
  const hintCargo = normalizeText(extraHint?.cargo || '');
  const hintCorreo = normalizeText(extraHint?.correo || extraHint?.email || '');

  const isExplicitJecPerson = Boolean(
    hintCorreo === 'farias@ugel03.gob.pe' ||
    ((hintRed === 'jec' || hintRed.includes('mse jec')) && !(String(extraHint?.red || '').match(/\d+/))) ||
    hintEsp.includes('jec') ||
    hintCargo.includes('jec')
  );

  if (mNorm.includes('todas')) return 'TODAS';

  const hasEbe = mNorm.includes('ebe') || mNorm.includes('prite') || mNorm.includes('cebe') || mNorm.includes('ambas');
  const hasJec = mNorm.includes('jec') || isExplicitJecPerson;
  let hasEbr = mNorm.includes('ebr') || mNorm.includes('ambas');

  if (isExplicitJecPerson && !mNorm.includes('ebe') && !mNorm.includes('jec') && (mNorm === '' || mNorm === 'ebr')) {
    hasEbr = false;
  }

  const parts = [];
  if (hasEbr) parts.push('EBR');
  if (hasEbe) parts.push('EBE');
  if (hasJec) parts.push('JEC');
  if (parts.length > 0) return parts.join(' / ');
  return rawStr.trim();
}

/**
 * Clasifica si un responsable es primario para EBR/REIs o secundario (EBE / JEC).
 */
export function classifyResponsableModalidad(r) {
  if (!r || typeof r !== 'object') {
    return { hasEbr: false, hasEbe: false, hasJec: false, isPrimaryEbr: false, isSecondaryForEbr: false };
  }
  const normalized = normalizeResponsableModalidad(r.modalidades || r.modalidad, r);
  const up = normalized.toUpperCase();
  const hasEbr = up.includes('EBR') || up === 'TODAS';
  const hasEbe = up.includes('EBE') || isEbeOrPriteResponsable(r) || up === 'TODAS';
  const hasJec = up.includes('JEC') || up === 'TODAS';
  return {
    normalized,
    hasEbr,
    hasEbe,
    hasJec,
    isPrimaryEbr: hasEbr,
    isSecondaryForEbr: !hasEbr && (hasEbe || hasJec)
  };
}

/**
 * Deduplica responsables por correo/nombre y los sincroniza con usuarios activos (roles)
 * sin generar duplicados y preservando los datos completos de la sección Responsables.
 */
export function mergeAndDeduplicateResponsables(responsablesList = [], rolesList = [], jecFallback = null) {
  const byKey = new Map();
  const emailToKey = new Map();
  const nameToKey = new Map();

  const pickVal = (a, b, preferSecond = false) => {
    const sa = (a === undefined || a === null) ? '' : String(a).trim();
    const sb = (b === undefined || b === null) ? '' : String(b).trim();
    const validA = sa && sa !== '—' && sa !== '-';
    const validB = sb && sb !== '—' && sb !== '-';
    if (preferSecond) return validB ? sb : (validA ? sa : '');
    return validA ? sa : (validB ? sb : '');
  };

  const mergeColegios = (c1, c2) => {
    const set = new Set();
    (Array.isArray(c1) ? c1 : []).forEach(x => { if (x && x !== 'TODAS' && x !== 'TODOS') set.add(String(x)); });
    (Array.isArray(c2) ? c2 : []).forEach(x => { if (x && x !== 'TODAS' && x !== 'TODOS') set.add(String(x)); });
    return Array.from(set);
  };

  const mergeTwo = (base, inc, preferInc = false) => {
    const isBaseSynthetic = !base.id || base.id === 'resp_jec_fanny_arias' || base._fromUserRole === true;
    const isIncSynthetic = !inc.id || inc.id === 'resp_jec_fanny_arias' || inc._fromUserRole === true;
    const baseUpdated = Number(base.updatedAt || base.actualizadoEn || 0);
    const incUpdated = Number(inc.updatedAt || inc.actualizadoEn || 0);
    const incIsNewer = incUpdated > baseUpdated;
    const useInc = Boolean(preferInc || (incIsNewer && !isIncSynthetic));
    const chosenId = (!isBaseSynthetic && !isIncSynthetic)
      ? (incIsNewer ? inc.id : base.id)
      : ((!isBaseSynthetic) ? base.id : ((!isIncSynthetic) ? inc.id : (base.id || inc.id)));

    const mergedBase = {
      ...base,
      ...(useInc ? inc : {}),
      id: chosenId,
      uid: base.uid || inc.uid || '',
      dni: pickVal(base.dni, inc.dni, useInc),
      correo: pickVal(base.correo || base.email, inc.correo || inc.email, useInc),
      nombresApellidos: pickVal(base.nombresApellidos || base.nombre, inc.nombresApellidos || inc.nombre, useInc),
      cargo: pickVal(base.cargo, inc.cargo, useInc),
      especialista: pickVal(base.especialista, inc.especialista, useInc),
      distrito: (() => {
        const dA = String(base.distrito || '').trim();
        const dB = String(inc.distrito || '').trim();
        if (useInc && dB && dB !== '—' && dB !== 'UGEL 03') return dB;
        if (dA && dA !== '—' && dA !== 'UGEL 03') return dA;
        if (dB && dB !== '—') return dB;
        return dA || dB || '';
      })(),
      celular: pickVal(base.celular || base.telefono, inc.celular || inc.telefono, useInc),
      red: (() => {
        const rA = String(base.red || '').trim();
        const rB = String(inc.red || '').trim();
        const isGenericA = !rA || rA === '—' || rA.toUpperCase() === 'TODAS' || rA.toUpperCase().includes('MSE JEC');
        const isGenericB = !rB || rB === '—' || rB.toUpperCase() === 'TODAS' || rB.toUpperCase().includes('MSE JEC');
        if (!isGenericA && isGenericB) return rA;
        if (isGenericA && !isGenericB) return rB;
        return pickVal(rA, rB, useInc);
      })(),
      colegios: mergeColegios(base.colegios, inc.colegios),
      createdAt: Math.min(Number(base.createdAt) || Date.now(), Number(inc.createdAt) || Date.now()),
      updatedAt: Math.max(baseUpdated, incUpdated),
      _mergedIds: Array.from(new Set([...(base._mergedIds || (base.id ? [base.id] : [])), ...(inc.id ? [inc.id] : [])]))
    };
    const modA = normalizeResponsableModalidad(base.modalidades || base.modalidad, base);
    const modB = normalizeResponsableModalidad(inc.modalidades || inc.modalidad, inc);
    mergedBase.modalidad = pickVal(modA, modB, useInc || (modB === 'JEC' && modA === 'EBR'));
    delete mergedBase._fromUserRole;
    if (isBaseSynthetic && isIncSynthetic && (base._fromUserRole || inc._fromUserRole)) {
      mergedBase._fromUserRole = true;
    }
    return mergedBase;
  };

  const registerRecord = (rec, preferInc = false) => {
    if (!rec || typeof rec !== 'object') return;
    const emailNorm = normalizeText(rec.correo || rec.email || '');
    const nameNorm = normalizeText(rec.nombresApellidos || rec.nombre || '');
    if (!emailNorm && !nameNorm) return;

    let key = (emailNorm && emailToKey.get(emailNorm)) || (nameNorm && nameToKey.get(nameNorm));
    if (!key) {
      key = emailNorm || ('name:' + nameNorm);
      byKey.set(key, {
        ...rec,
        correo: String(rec.correo || rec.email || '').trim(),
        nombresApellidos: String(rec.nombresApellidos || rec.nombre || '').trim(),
        modalidad: normalizeResponsableModalidad(rec.modalidades || rec.modalidad, rec),
        _mergedIds: rec.id ? [rec.id] : []
      });
    } else {
      const existing = byKey.get(key);
      byKey.set(key, mergeTwo(existing, rec, preferInc));
    }
    const cur = byKey.get(key);
    const finalEmail = normalizeText(cur.correo || '');
    const finalName = normalizeText(cur.nombresApellidos || '');
    if (finalEmail) emailToKey.set(finalEmail, key);
    if (finalName) nameToKey.set(finalName, key);
  };

  // 1. Consolidar todos los registros existentes en la colección `responsables`
  (Array.isArray(responsablesList) ? responsablesList : []).forEach(r => registerRecord(r, false));

  // 2. Sincronizar especialistas/responsables registrados desde `roles` sin duplicar
  const activeRoles = (Array.isArray(rolesList) ? rolesList : []).filter(u => {
    if (!u || u.eliminado === true) return false;
    const st = String(u.estado || '').toLowerCase();
    return st !== 'inactivo' && st !== 'revocado' && st !== 'eliminado' && st !== 'baja';
  });

  activeRoles.forEach(u => {
    const emailNorm = normalizeText(u.email || u.correo || '');
    const nameNorm = normalizeText(u.nombre || u.nombresApellidos || '');
    const alreadyInResp = Boolean(
      (emailNorm && emailToKey.has(emailNorm)) ||
      (nameNorm && nameToKey.has(nameNorm))
    );
    const isSpecialistRole = (u.role && u.role !== 'admin') || u.userType === 'especialista' || !u.role;
    if (!alreadyInResp && !isSpecialistRole) return;

    const uReisStr = Array.isArray(u.reis)
      ? (u.reis.includes('TODAS') ? (String(u.modalidad || '').toUpperCase().includes('JEC') ? 'JEC' : 'TODAS') : u.reis.map(normalizeReiNumber).filter(Boolean).join(', '))
      : (normalizeReiList(u.red || u.reis) || String(u.red || u.reis || '').trim());

    const mappedFromUser = {
      id: u.responsableId || ('usr_' + (u.id || emailNorm)),
      uid: u.id || '',
      correo: (u.email || u.correo || '').trim(),
      nombresApellidos: (u.nombresApellidos || u.nombre || '').trim(),
      dni: (u.dni || '').trim(),
      celular: (u.celular || u.telefono || '').trim(),
      cargo: (u.cargo || '').trim() || (alreadyInResp ? '' : 'Especialista'),
      especialista: (u.especialista || '').trim() || (alreadyInResp ? '' : 'Especialista Pedagógico'),
      distrito: (u.distrito || '').trim() || (alreadyInResp ? '' : 'UGEL 03'),
      modalidad: normalizeResponsableModalidad(u.modalidades || u.modalidad, { ...u, red: u.red || uReisStr }),
      red: u.red || uReisStr || '',
      colegios: Array.isArray(u.colegios) ? u.colegios.filter(x => x !== 'TODAS' && x !== 'TODOS') : [],
      createdAt: u.createdAt || Date.now(),
      updatedAt: u.actualizadoEn || u.updatedAt || u.createdAt || 0,
      _fromUserRole: !alreadyInResp
    };

    const existingKey = (emailNorm && emailToKey.get(emailNorm)) || (nameNorm && nameToKey.get(nameNorm));
    const existingRec = existingKey ? byKey.get(existingKey) : null;
    const preferUser = Boolean(existingRec && (Number(u.actualizadoEn || 0) > Number(existingRec.updatedAt || 0)));
    registerRecord(mappedFromUser, preferUser);
  });

  // 3. Garantizar respaldo oficial JEC solo si Fanny no existe aún
  if (jecFallback && !emailToKey.has(normalizeText(jecFallback.correo || 'farias@ugel03.gob.pe'))) {
    const hasFannyByName = Array.from(nameToKey.keys()).some(n => n.includes('fanny') && n.includes('arias'));
    if (!hasFannyByName) {
      registerRecord({
        id: 'resp_jec_fanny_arias',
        nombresApellidos: jecFallback.nombresApellidos,
        cargo: jecFallback.cargo,
        especialista: jecFallback.area || jecFallback.especialidad,
        modalidad: jecFallback.modalidad || 'JEC',
        red: jecFallback.red,
        distrito: jecFallback.distrito || 'UGEL 03',
        entidad: jecFallback.entidad || 'UGEL 03',
        correo: jecFallback.correo || 'farias@ugel03.gob.pe'
      }, false);
    }
  }

  return Array.from(byKey.values()).sort((a, b) =>
    (a.nombresApellidos || a.especialista || '').localeCompare(b.nombresApellidos || b.especialista || '', 'es')
  );
}

/**
 * Determina si una institución educativa tiene dependencia o gestión de Convenio,
 * Parroquial o Pública de gestión privada.
 */
export function isColegioConvenioOParroquial(col) {
  if (!col || typeof col !== 'object') return false;
  const dep = normalizeText(col.dependencia || '');
  const ges = normalizeText(col.tipoGestion || '');
  const combined = `${dep} ${ges}`.trim();
  if (!combined) return false;
  return (
    combined.includes('convenio') ||
    combined.includes('parroquial') ||
    combined.includes('publica de gestion privada')
  );
}

