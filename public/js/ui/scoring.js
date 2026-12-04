/* =========================================================================
   ui/scoring.js — Reglas de puntuación, agregación y visualización de indicadores
   ========================================================================= */

import {
  esc,
  showToast,
  normalizeText,
  normalizeReiNumber,
  isEbeOrPriteResponsable,
  classifyResponsableModalidad
} from './core-utils.js?v=20261126_v2';
import { getAppState, getSessionUser } from './state.js';
import {
  calcScore,
  estadoPorRegla,
  REGLA_NIVEL_JEC,
  REGLA_NIVEL_JEC_3ER_MOMENTO,
  REGLA_NIVEL_JEC_1ER_MOMENTO,
  getNivelJec1erMomento,
  REGLA_NIVEL_COORD_TUTORIA_JEC,
  isFichaCoordTutoriaJec,
  isFichaCoordPedagogico,
  isFichaEspecialistaJec,
  ESPECIALISTA_JEC_OFICIAL,
  REGLA_NIVEL_COORD_PEDAGOGICO,
  isFichaEbrGestionEscolar,
  isFichaEbrEbePrite,
  isFichaJec1erMomento,
  isFichaMaterialesCebe,
  getMomentoFichaJec,
  getReglaNivelComunEbrEbePrite,
  getReglaNivelEbrGestion,
  getNivelEbrGestion,
  getMomentoVisitaEbr
} from '../calcEngine.js?v=20261126_v2';
import * as RepDatos from '../reportes-datos.js?v=20261120_v11';
import { getEbrSeccionesForVisita } from '../ebr-gestion.js';
import { isFichaJec, JEC_SECCIONES, getActiveJecSections } from '../jec-monitoreo.js';
import { JEC_1ER_SECCIONES } from '../jec-1er-monitoreo.js';
import { isFichaCebeGestion, CEBE_SECCIONES } from '../cebe-gestion.js';
import { isFichaPriteGestion, PRITE_SECCIONES } from '../prite-gestion.js';
import { MATERIALES_CEBE_SECCIONES } from '../domain/fichas/catalogo-base.js';

/* ============================= CONSTANTES COMPARTIDAS ============================= */
export const RESPONSE_OPTIONS = {
  si_no: [{ v: 'si', l: 'Sí' }, { v: 'no', l: 'No' }, { v: 'na', l: 'N/A' }],
  escala_1_3: [{ v: '1', l: '1' }, { v: '2', l: '2' }, { v: '3', l: '3' }, { v: 'na', l: 'N/A' }],
  nivel_1_4: [{ v: '1', l: 'I' }, { v: '2', l: 'II' }, { v: '3', l: 'III' }, { v: '4', l: 'IV' }, { v: 'na', l: 'N/A' }],
  ips: [{ v: 'inicio', l: 'Inicio' }, { v: 'proceso', l: 'Proceso' }, { v: 'logrado', l: 'Logrado' }, { v: 'na', l: 'N/A' }],
};
export const RESPONSE_LABELS = {
  si_no: 'Sí / No',
  escala_1_3: 'Escala 1–3',
  nivel_1_4: 'Rúbrica Nivel I–IV',
  ips: 'Inicio / Proceso / Logrado',
};
export const OPTION_COLORS = {
  si_no: { si: 'var(--ok)', no: 'var(--danger)', na: 'var(--neutral)' },
  escala_1_3: { '1': 'var(--danger)', '2': 'var(--warn)', '3': 'var(--ok)', na: 'var(--neutral)' },
  nivel_1_4: { '1': 'var(--danger)', '2': 'var(--warn)', '3': '#34D399', '4': 'var(--ok)', na: 'var(--neutral)' },
  ips: { inicio: 'var(--danger)', proceso: 'var(--warn)', logrado: 'var(--ok)', na: 'var(--neutral)' },
};
RESPONSE_OPTIONS.escala1_3 = RESPONSE_OPTIONS.escala_1_3;
OPTION_COLORS.escala1_3 = OPTION_COLORS.escala_1_3;

export const DESCRIPTORES_NIVEL_1_4 = {
  '4': {
    romano: 'IV',
    pct: 100,
    titulo: 'Cumplimiento integral',
    descripcion: 'Evidencia el cumplimiento integral de los criterios establecidos para el aspecto evaluado. Las acciones desarrolladas son consistentes, sistemáticas y se encuentran debidamente sustentadas con evidencias verificables, contribuyendo al logro de los resultados previstos.'
  },
  '3': {
    romano: 'III',
    pct: 75,
    titulo: 'Cumplimiento de la mayoría',
    descripcion: 'Evidencia el cumplimiento de la mayoría de los criterios establecidos para el aspecto evaluado. Si bien se observan avances significativos y acciones orientadas al logro de resultados, aún existen aspectos que requieren fortalecimiento para asegurar un desempeño plenamente satisfactorio.'
  },
  '2': {
    romano: 'II',
    pct: 50,
    titulo: 'Cumplimiento parcial',
    descripcion: 'Evidencia el cumplimiento parcial de los criterios establecidos para el aspecto evaluado. Las acciones desarrolladas muestran avances incipientes o poco sistemáticos, requiriendo asistencia técnica y seguimiento para consolidar su implementación.'
  },
  '1': {
    romano: 'I',
    pct: 25,
    titulo: 'No evidencia cumplimiento mínimo',
    descripcion: 'No evidencia el cumplimiento de los criterios mínimos establecidos para el aspecto evaluado. Las acciones desarrolladas resultan insuficientes para garantizar el logro de los resultados esperados, refiriéndose acciones prioritarias de fortalecimiento y acompañamiento.'
  }
};


/* ============================= UTILIDADES (ver ./ui/core-utils.js) ============================= */
export function scoreValue(tipo, v) {
  if (v === undefined || v === null || v === '' || v === 'na') return null;
  const vClean = String(v).trim().toLowerCase();
  if (tipo === 'si_no') return vClean === 'si' || vClean === 'sí' ? 1 : (vClean === 'no' ? 0 : null);
  if (tipo === 'escala_1_3') return Math.max(0, Math.min(1, (Number(vClean)) / 3));
  if (tipo === 'nivel_1_4') return Math.max(0, Math.min(1, (Number(vClean)) / 4));
  if (tipo === 'ips') return vClean === 'logrado' ? 1 : (vClean === 'proceso' ? 0.5 : (vClean === 'inicio' ? 0 : null));
  return null;
}
/**
 * Devuelve { label, cls } para mostrar el estado de una ficha.
 * Si se pasa fichaType como segundo argumento, usa su regla_nivel (si existe).
 * Compatible con todos los call-sites existentes (un argumento).
 *
 * @param {number|null} pct - Porcentaje calculado
 * @param {Object|null} [fichaType] - Opcional: documento fichaType con regla_nivel
 * @param {number} [conteo_si] - Opcional: conteo absoluto de respuestas "si"
 * @param {number} [puntaje] - Opcional: puntaje total sumado (ej. 21 a 63)
 */
export function statusFromPct(pct, fichaType, conteo_si, puntaje, visita) {
  let regla = (fichaType && fichaType.regla_nivel) ? fichaType.regla_nivel : null;
  const isJec = isFichaJec(fichaType) || isFichaCoordTutoriaJec(fichaType) || isFichaCoordPedagogico(fichaType) || isFichaEspecialistaJec(fichaType);
  const escalaRaw = String(fichaType?.escala || '').toUpperCase();
  const tipoRespRaw = String(fichaType?.tipoRespuesta || '').toLowerCase();
  const isSiNo = (tipoRespRaw === 'si_no' || escalaRaw === 'SI_NO' || escalaRaw === 'SI_NO_NA' || tipoRespRaw.includes('si_no') || escalaRaw.includes('SI_NO'));
  if (isFichaEbrGestionEscolar(fichaType)) {
    const v = visita || getMomentoVisitaEbr(fichaType);
    regla = getReglaNivelEbrGestion(v);
  } else if (isSiNo) {
    if (!regla || regla === 'porcentaje') {
      regla = {
        tipo: 'porcentaje',
        umbrales: [
          { min: 67, nivel: 'Logrado', estado_panel: 'Logrado' },
          { min: 34, max: 66, nivel: 'En proceso', estado_panel: 'En proceso' },
          { min: 0, max: 33, nivel: 'Inicio', estado_panel: 'Inicio' }
        ]
      };
    }
  } else if (!isJec && (isFichaEbrEbePrite(fichaType) || isFichaCebeGestion(fichaType) || isFichaPriteGestion(fichaType) || fichaType?.escala === 'IPL' || fichaType?.tipoRespuesta === 'ips')) {
    const totalItems = (fichaType?.secciones || []).reduce((acc, s) => acc + (s.items || []).length, 0) || 25;
    regla = getReglaNivelComunEbrEbePrite(totalItems);
  } else if (isFichaCoordPedagogico(fichaType)) {
    if (!regla || regla.maxPuntaje === 63 || (regla.rangos && regla.rangos.some(r => r.max === 63 || r.min === 53))) {
      regla = REGLA_NIVEL_COORD_PEDAGOGICO;
    }
  } else if (!regla && isFichaCoordTutoriaJec(fichaType)) {
    regla = REGLA_NIVEL_COORD_TUTORIA_JEC;
  } else if (!regla && isFichaJec(fichaType)) {
    regla = REGLA_NIVEL_JEC;
  }
  const estado = estadoPorRegla({ pct: pct ?? null, conteo_si: conteo_si || 0, puntaje: puntaje ?? null }, regla);
  let finalLbl = estado.nivel;
  let finalPanel = estado.estado_panel;
  let finalCls = estado.cls;
  if (isJec) {
    const l = String(finalLbl || finalPanel || '').toLowerCase();
    if (l.includes('lograd') || l.includes('cumple') || l === 'l') {
      finalLbl = 'Logrado'; finalPanel = 'Logrado'; finalCls = 'st-logrado';
    } else if (l.includes('proces') || l.includes('parcial') || l === 'p') {
      finalLbl = 'Proceso'; finalPanel = 'En proceso'; finalCls = 'st-proceso';
    } else if (l.includes('inici') || l.includes('incipient') || l.includes('no cumple') || l.includes('mejorar') || l === 'i') {
      finalLbl = 'Inicio'; finalPanel = 'Inicio'; finalCls = 'st-inicio';
    }
  }
  return {
    label: finalLbl,
    estado_panel: finalPanel,
    cls: finalCls,
    descripcion: estado.descripcion || '',
    puntaje: estado.puntaje
  };
}
export function colorForPct(pct, fichaType = null) {
  if (pct === null || pct === undefined) return 'var(--neutral)';
  const isJec = isFichaJec(fichaType) || isFichaCoordTutoriaJec(fichaType) || isFichaCoordPedagogico(fichaType) || isFichaEspecialistaJec(fichaType);
  const escalaRaw = String(fichaType?.escala || '').toUpperCase();
  const tipoRespRaw = String(fichaType?.tipoRespuesta || '').toLowerCase();
  const isSiNo = (tipoRespRaw === 'si_no' || escalaRaw === 'SI_NO' || escalaRaw === 'SI_NO_NA' || tipoRespRaw.includes('si_no') || escalaRaw.includes('SI_NO'));
  if (isSiNo || (!isJec && (isFichaEbrGestionEscolar(fichaType) || isFichaEbrEbePrite(fichaType) || isFichaCebeGestion(fichaType) || isFichaPriteGestion(fichaType) || !fichaType))) {
    if (pct >= 67) return 'var(--ok)';
    if (pct >= 34) return 'var(--warn)';
    return 'var(--danger)';
  }
  if (pct >= 85) return 'var(--ok)';
  if (pct >= 70) return 'var(--warn)';
  return 'var(--danger)';
}
/* (normalizeText, normalizeInstName, normalizeReiNumber, normalizeReiList importados de ./ui/core-utils.js) */

/**
 * Obtiene el nombre del responsable de una ficha, resolviendo fallbacks si no fue guardado explícitamente:
 * 1. REGLA OFICIAL JEC: Si es Ficha de Tutoría JEC, Ficha Coordinador Pedagógico o Implementación Modelo JEC,
 *    la encargada asignada es exclusivamente la Especialista de JEC (Fanny Liliana Arias Quiróz).
 * 2. Campo explícito s.responsable (para las demás fichas cuyos colegios están distribuidos por REI)
 * 3. Campo en extras (etiquetas como responsable, especialista, monitor)
 * 4. Especialista asignado a la RED en state.responsables
 * 5. Nombre del usuario en state.users según s.createdBy
 * 6. Usuario de sesión actual si coincide con s.createdBy
 */
export function getSubmissionResponsable(s, state = null, currentUser = null) {
  if (!s) return '';

  // 1. REGLA ESPECÍFICA OFICIAL JEC:
  // - Ficha de Monitoreo a las Funciones del Coordinador(a) de Tutoría (JEC)
  // - Ficha de Monitoreo a las funciones que cumple el/la coordinador(a) Pedagógico
  // - Monitoreo y Asistencia Técnica a la Implementación del Modelo JEC
  // La especialista encargada de forma exclusiva es Fanny Liliana Arias Quiróz.
  // Se ignora cualquier valor numérico residual (ej. 28 o 33) y la asignación ordinaria de RED.
  const appState = state || getAppState() || (typeof window !== 'undefined' ? window.state : null) || {};
  if (isFichaEspecialistaJec(s, appState)) {
    return ESPECIALISTA_JEC_OFICIAL.nombresApellidos;
  }

  // 1.1 REGLA OFICIAL CEBE y PRITE:
  // Ficha de Monitoreo y Asistencia Técnica a la Gestión Escolar - CEBE / PRITE
  // Se obtiene del responsable guardado o del especialista de EBE/PRITE registrado en state.responsables
  if (s && (s.fichaTypeId === 'ft_gestion_cebe' || s.fichaTypeId === 'ft_prite_gestion' || (s.fichaTypeNombre && (s.fichaTypeNombre.toLowerCase().includes('cebe') || s.fichaTypeNombre.toLowerCase().includes('prite'))))) {
    if (s.responsable && String(s.responsable).trim() && s.responsable.trim() !== '—' && !s.responsable.includes('@') && !/^\d+$/.test(String(s.responsable).trim())) {
      return String(s.responsable).trim();
    }
    if (appState && Array.isArray(appState.responsables)) {
      const sRei = s.rei || s.red || '';
      const sReiNorm = normalizeText(sRei);
      const ebeList = appState.responsables.filter(r => isEbeOrPriteResponsable(r));
      if (ebeList.length > 0) {
        const matchByRed = sReiNorm ? ebeList.find(r => {
          const rRedNorm = normalizeText(r.red || '');
          return rRedNorm && (rRedNorm.includes(sReiNorm) || sReiNorm.includes(rRedNorm));
        }) : null;
        const chosen = matchByRed || (ebeList.length === 1 ? ebeList[0] : null);
        if (chosen) {
          const n = (chosen.nombresApellidos || chosen.especialista || '').trim();
          if (n) return n;
        }
      }
    }
  }

  // 2. Si s.responsable tiene un nombre humano real (NO vacío, NO sólo números, y NO un correo electrónico como agebre@ugel03.gob.pe):
  if (s.responsable && String(s.responsable).trim() && s.responsable.trim() !== '—') {
    const rVal = String(s.responsable).trim();
    if (!/^\d+$/.test(rVal) && !rVal.includes('@')) {
      return rVal;
    }
  }

  // 3. Extras (verificando que no sea email ni números)
  if (Array.isArray(s.extras)) {
    const ex = s.extras.find(e => {
      const l = (e.label || '').toLowerCase();
      return (l.includes('responsable') || l.includes('especialista') || l.includes('monitor')) &&
        !l.includes('dni') && e.value && String(e.value).trim() && e.value.trim() !== '—' &&
        !/^\d+$/.test(String(e.value).trim()) && !String(e.value).includes('@');
    });
    if (ex && ex.value.trim()) return ex.value.trim();
  }

  // 3.5 Búsqueda por colegio en state.colegios (para obtener su responsable asignado específico antes de fallback de RED)
  if (s && (s.colegioId || s.institucion || s.codigoLocal) && appState && Array.isArray(appState.colegios)) {
    const col = appState.colegios.find(c =>
      (s.colegioId && c.id === s.colegioId) ||
      (s.codigoLocal && (c.codigoLocal === s.codigoLocal || c.codLocal === s.codigoLocal)) ||
      (s.institucion && normalizeText(c.ie || c.nombre || '') === normalizeText(s.institucion))
    );
    if (col) {
      if (col.responsable && !col.responsable.includes('@') && !/^\d+$/.test(col.responsable.trim())) {
        return col.responsable.trim();
      }
      if (col.responsableId && Array.isArray(appState.responsables)) {
        const rMatch = appState.responsables.find(r => r.id === col.responsableId);
        if (rMatch && (rMatch.nombresApellidos || rMatch.especialista)) {
          return (rMatch.nombresApellidos || rMatch.especialista).trim();
        }
      }
      // Chequear si algún especialista tiene asignado este colegio en su rol (priorizando EBR sobre secundarios EBE/JEC)
      const isColEbe = Boolean(
        String(col.modalidad || '').toUpperCase().includes('EBE') ||
        String(col.modalidad || '').toUpperCase().includes('CEBE') ||
        String(col.modalidad || '').toUpperCase().includes('PRITE') ||
        String(col.ie || '').toUpperCase().includes('CEBE') ||
        String(col.ie || '').toUpperCase().includes('PRITE')
      );
      const isSubEbe = isColEbe || (s.fichaTypeId === 'ft_gestion_cebe' || s.fichaTypeId === 'ft_prite_gestion');

      const candRoles = [];
      if (appState?.currentUserRoleDoc) candRoles.push(appState.currentUserRoleDoc);
      if (Array.isArray(appState?.roles)) candRoles.push(...appState.roles);
      const colIdStr = String(col.id || '');
      const colLocStr = String(col.codigoLocal || col.codLocal || '');
      const colModStr = String(col.codigoModular || col.codModular || '');
      const colIeNorm = normalizeText(col.ie || col.nombre || '');

      const matchesRoleCol = (r) => {
        if (!r || r.role === 'admin' || r.userType === 'coordinador' || !Array.isArray(r.colegios) || !r.colegios.length || r.colegios.includes('TODAS')) return false;
        return r.colegios.some(k => {
          const ks = String(k);
          return ks && (ks === colIdStr || ks === colLocStr || ks === colModStr || normalizeText(ks) === colIeNorm);
        });
      };

      const roleColMatches = candRoles.filter(matchesRoleCol);
      const sortedRoleColMatches = roleColMatches.slice().sort((a, b) => {
        const ca = classifyResponsableModalidad(a);
        const cb = classifyResponsableModalidad(b);
        const scoreA = isSubEbe ? (ca.hasEbe ? 2 : (ca.isPrimaryEbr ? 1 : 0)) : (ca.isPrimaryEbr ? 2 : 0);
        const scoreB = isSubEbe ? (cb.hasEbe ? 2 : (cb.isPrimaryEbr ? 1 : 0)) : (cb.isPrimaryEbr ? 2 : 0);
        return scoreB - scoreA;
      });
      const primaryRoleColMatch = sortedRoleColMatches.find(r => {
        const cl = classifyResponsableModalidad(r);
        return isSubEbe ? (cl.hasEbe || cl.isPrimaryEbr) : cl.isPrimaryEbr;
      });
      if (primaryRoleColMatch) {
        const nm = (primaryRoleColMatch.nombre || primaryRoleColMatch.nombresApellidos || primaryRoleColMatch.displayName || '').trim();
        if (nm && !nm.includes('@')) return nm;
      }

      if (Array.isArray(appState.responsables)) {
        const respColMatches = appState.responsables.filter(r => Array.isArray(r.colegios) && r.colegios.some(k => {
          const ks = String(k);
          return ks && (ks === colIdStr || ks === colLocStr || ks === colModStr || normalizeText(ks) === colIeNorm);
        }));
        const primaryRespCol = respColMatches.find(r => {
          const cl = classifyResponsableModalidad(r);
          return isSubEbe ? cl.hasEbe : cl.isPrimaryEbr;
        });
        if (primaryRespCol && (primaryRespCol.nombresApellidos || primaryRespCol.especialista)) {
          return (primaryRespCol.nombresApellidos || primaryRespCol.especialista).trim();
        }
      }
    }
  }

  // 4. Especialista asignado a la RED / REI (priorizando responsables EBR sobre secundarios EBE/JEC)
  const red = s ? (s.red || (s.ie && s.ie.red) || s.rei) : '';
  if (red && red !== 'No aplica' && appState && Array.isArray(appState.responsables)) {
    const redResps = getPrimaryResponsablesForRed(appState.responsables, red, { includeSecondaryFallback: true });
    if (redResps.length === 1) {
      const cand = (redResps[0].nombresApellidos || redResps[0].especialista || '').trim();
      if (cand && !/^\d+$/.test(cand) && !cand.includes('@')) {
        return cand;
      }
    }
  }

  // 5. Búsqueda por colegio en state.colegios (para obtener su RED/REI)
  if (s && (s.colegioId || s.institucion || s.codigoLocal) && appState && Array.isArray(appState.colegios) && Array.isArray(appState.responsables)) {
    const col = appState.colegios.find(c =>
      (s.colegioId && c.id === s.colegioId) ||
      (s.codigoLocal && (c.codigoLocal === s.codigoLocal || c.codLocal === s.codigoLocal)) ||
      (s.institucion && normalizeText(c.ie || c.nombre || '') === normalizeText(s.institucion))
    );
    if (col && (col.red || col.rei)) {
      const redResps = getPrimaryResponsablesForRed(appState.responsables, col.red || col.rei, { col, includeSecondaryFallback: true });
      if (redResps.length === 1) {
        const cand = (redResps[0].nombresApellidos || redResps[0].especialista || '').trim();
        if (cand && !/^\d+$/.test(cand) && !cand.includes('@')) {
          return cand;
        }
      }
    }
  }

  // 6. Si s.responsable o s.createdBy es un correo, verificar si coincide con el correo de un especialista en state.responsables
  const possibleEmail = (s.responsable && s.responsable.includes('@')) ? s.responsable : (s.createdBy && s.createdBy.includes('@') ? s.createdBy : '');
  if (possibleEmail && appState && Array.isArray(appState.responsables)) {
    const emailNorm = normalizeText(possibleEmail);
    const matchedByEmail = appState.responsables.find(r => r.correo && normalizeText(r.correo) === emailNorm);
    if (matchedByEmail) {
      const cand = (matchedByEmail.nombresApellidos || matchedByEmail.especialista || '').trim();
      if (cand && !cand.includes('@')) return cand;
    }
  }

  // 7. state.users por createdBy (SOLO si tiene nombre o displayName humano y NO es email)
  if (s && s.createdBy && appState && Array.isArray(appState.users)) {
    const userObj = appState.users.find(u => u.uid === s.createdBy || u.id === s.createdBy || u.email === s.createdBy);
    if (userObj && (userObj.nombre || userObj.displayName)) {
      const uName = (userObj.nombre || userObj.displayName).trim();
      if (!uName.includes('@')) return uName;
    }
  }

  // 8. currentUser (SOLO si tiene nombre o displayName humano y NO es email)
  const user = currentUser || getSessionUser() || (appState && appState.currentUser) || null;
  if (user && s && s.createdBy && s.createdBy === user.uid && (user.nombre || user.displayName)) {
    const uName = (user.nombre || user.displayName).trim();
    if (!uName.includes('@')) return uName;
  }
  return '—';
}

/**
 * Filtra los especialistas que atienden directamente una RED/REI según modalidad.
 * En II.EE. EBR, los especialistas de modalidad EBR (o EBR/EBE) son los responsables directos;
 * los especialistas exclusivamente EBE o JEC son secundarios y no compiten por la REI EBR.
 */
export function getPrimaryResponsablesForRed(responsables = [], redVal = '', opts = {}) {
  const { col = null, ft = null, includeSecondaryFallback = false } = opts || {};
  const list = Array.isArray(responsables) ? responsables : [];
  const colNum = normalizeReiNumber(redVal);
  const colRedNorm = normalizeText(redVal);
  if (!colNum && !colRedNorm) return [];

  const matched = list.filter(r => {
    if (!r || !r.red) return false;
    const rRedUp = String(r.red).toUpperCase().trim();
    if (rRedUp === 'TODAS' || rRedUp.includes('MSE JEC')) return false;
    if (colNum) {
      const rNums = (String(r.red).match(/\d+/g) || []).map(n => normalizeReiNumber(n));
      if (rNums.includes(colNum)) return true;
    }
    const rRedNorm = normalizeText(r.red);
    return colRedNorm && rRedNorm && (rRedNorm.includes(colRedNorm) || colRedNorm.includes(rRedNorm));
  });

  if (matched.length === 0) return [];

  const colModUp = String(col?.modalidad || '').toUpperCase();
  const colNameUp = String(col?.ie || col?.nombre || '').toUpperCase();
  const isTargetEbe = Boolean(
    (ft && (isFichaCebeGestion(ft) || isFichaPriteGestion(ft))) ||
    colModUp.includes('EBE') || colModUp.includes('CEBE') || colModUp.includes('PRITE') ||
    colNameUp.includes('CEBE') || colNameUp.includes('PRITE')
  );

  if (isTargetEbe) {
    const ebePrimary = matched.filter(r => classifyResponsableModalidad(r).hasEbe);
    if (ebePrimary.length > 0) return ebePrimary;
    return includeSecondaryFallback ? matched : [];
  }

  // En ámbito EBR/general, los especialistas asignados con modalidad EBR son primarios;
  // los especialistas exclusivamente EBE o JEC son secundarios.
  const ebrPrimary = matched.filter(r => classifyResponsableModalidad(r).isPrimaryEbr);
  if (ebrPrimary.length > 0) return ebrPrimary;
  return includeSecondaryFallback ? matched : [];
}

/**
 * Obtiene el especialista responsable asignado a una institución educativa
 * según su asignación directa (responsable/responsableId) o según su RED/REI oficial.
 * Prioriza a los especialistas EBR de la REI como responsables directos (EBE y JEC son secundarios).
 */
export function getResponsableForColegio(col, ft, state = null) {
  if (!col) return '—';
  const appState = state || getAppState() || (typeof window !== 'undefined' ? window.state : null) || {};

  // 1. Caso JEC oficial (siempre Especialista de JEC para fichas exclusivas del Modelo JEC)
  if (ft && isFichaEspecialistaJec(ft)) {
    const jecResp = Array.isArray(appState.responsables)
      ? appState.responsables.find(r => classifyResponsableModalidad(r).hasJec && !classifyResponsableModalidad(r).isPrimaryEbr)
      : null;
    return (jecResp && jecResp.nombresApellidos) ? jecResp.nombresApellidos.trim() : ESPECIALISTA_JEC_OFICIAL.nombresApellidos;
  }

  const colModUp = String(col.modalidad || '').toUpperCase();
  const colNameUp = String(col.ie || col.nombre || '').toUpperCase();
  const isEbeCol = Boolean(
    (ft && (isFichaCebeGestion(ft) || isFichaPriteGestion(ft))) ||
    colModUp.includes('EBE') || colModUp.includes('CEBE') || colModUp.includes('PRITE') ||
    colNameUp.includes('CEBE') || colNameUp.includes('PRITE')
  );

  // 2. PRIORIDAD MÁXIMA: Asignación explícita directa al colegio (responsableId o nombre en el padrón de colegios)
  if (col.responsableId && appState && Array.isArray(appState.responsables)) {
    const matched = appState.responsables.find(r => r.id === col.responsableId);
    if (matched && (matched.nombresApellidos || matched.especialista)) {
      return (matched.nombresApellidos || matched.especialista).trim();
    }
  }
  if (col.responsable && String(col.responsable).trim() && col.responsable.trim() !== '—') {
    const cResp = String(col.responsable).trim();
    if (!/^\d+$/.test(cResp) && !cResp.includes('@')) {
      return cResp;
    }
  }

  // 3. Caso CEBE y PRITE (si no tuvo asignación explícita anterior, priorizar especialistas EBE)
  if (isEbeCol && appState && Array.isArray(appState.responsables)) {
    const colRei = normalizeText(col.rei || col.red || '');
    const ebeList = appState.responsables.filter(r => isEbeOrPriteResponsable(r));
    if (ebeList.length > 0) {
      const matchByRed = colRei ? ebeList.find(r => {
        const rRedNorm = normalizeText(r.red || '');
        return rRedNorm && (rRedNorm.includes(colRei) || colRei.includes(rRedNorm));
      }) : null;
      const chosen = matchByRed || (ebeList.length === 1 ? ebeList[0] : null);
      if (chosen) {
        const n = (chosen.nombresApellidos || chosen.especialista || '').trim();
        if (n) return n;
      }
    }
  }

  // 4. Búsqueda directa por lista `colegios` asignada al especialista (priorizando EBR primario sobre secundarios EBE/JEC)
  const candRolesCol = [];
  if (appState?.currentUserRoleDoc) candRolesCol.push(appState.currentUserRoleDoc);
  if (Array.isArray(appState?.roles)) candRolesCol.push(...appState.roles);
  const colIdStrCol = String(col.id || '');
  const colLocStrCol = String(col.codigoLocal || col.codLocal || '');
  const colModStrCol = String(col.codigoModular || col.codModular || '');
  const colIeNormCol = normalizeText(col.ie || col.nombre || '');

  const matchInColegiosArr = (r) => Array.isArray(r?.colegios) && r.colegios.length > 0 && !r.colegios.includes('TODAS') && r.colegios.some(k => {
    const s = String(k);
    return s && (s === colIdStrCol || s === colLocStrCol || s === colModStrCol || normalizeText(s) === colIeNormCol);
  });

  if (appState && Array.isArray(appState.responsables)) {
    const respColMatches = appState.responsables.filter(matchInColegiosArr);
    const primaryResp = respColMatches.find(r => isEbeCol ? classifyResponsableModalidad(r).hasEbe : classifyResponsableModalidad(r).isPrimaryEbr);
    if (primaryResp && (primaryResp.nombresApellidos || primaryResp.especialista)) {
      return (primaryResp.nombresApellidos || primaryResp.especialista).trim();
    }
  }

  const roleColMatches = candRolesCol.filter(r => r && r.role !== 'admin' && r.userType !== 'coordinador' && matchInColegiosArr(r));
  const primaryRoleMatch = roleColMatches.find(r => isEbeCol ? classifyResponsableModalidad(r).hasEbe : classifyResponsableModalidad(r).isPrimaryEbr);
  if (primaryRoleMatch) {
    const nm = (primaryRoleMatch.nombre || primaryRoleMatch.nombresApellidos || primaryRoleMatch.displayName || '').trim();
    if (nm && !nm.includes('@')) return nm;
  }

  // 5. Búsqueda por REI / RED en appState.responsables (especialistas EBR de la REI son responsables directos; EBE/JEC son secundarios)
  const colRed = col.rei || col.red || '';
  if (colRed && appState && Array.isArray(appState.responsables)) {
    const matchedResps = getPrimaryResponsablesForRed(appState.responsables, colRed, { col, ft, includeSecondaryFallback: false });

    if (matchedResps.length === 1) {
      // Solo 1 especialista primario EBR para esta RED -> Asignación directa automática
      const cand = (matchedResps[0].nombresApellidos || matchedResps[0].especialista || '').trim();
      if (cand && !/^\d+$/.test(cand) && !cand.includes('@')) {
        return cand;
      }
    } else if (matchedResps.length > 1) {
      // RED COMPARTIDA entre 2+ especialistas primarios EBR
      return 'Por asignar (RED compartida)';
    }

    // Respaldo secundario (solo si no existe ningún especialista EBR asignado a esa REI)
    const secondaryResps = getPrimaryResponsablesForRed(appState.responsables, colRed, { col, ft, includeSecondaryFallback: true });
    if (secondaryResps.length === 1) {
      const cand = (secondaryResps[0].nombresApellidos || secondaryResps[0].especialista || '').trim();
      if (cand && !/^\d+$/.test(cand) && !cand.includes('@')) {
        return cand;
      }
    }
  }

  return 'Por asignar';
}

/* ============================= HELPERS DE RENDER ============================= */
export function bar(pct, customClsOrStatus, fichaType = null) {
  const w = pct === null || pct === undefined ? 0 : Math.max(0, Math.min(100, pct));
  let cls = 'none';
  const targetFt = fichaType || (typeof customClsOrStatus === 'object' && customClsOrStatus ? customClsOrStatus : null);
  if (customClsOrStatus && typeof customClsOrStatus === 'string') {
    const s = String(customClsOrStatus).toLowerCase().trim();
    if (s.includes('ok') || s.includes('lograd') || s.includes('cumple')) cls = 'ok';
    else if (s.includes('warn') || s.includes('proces') || s.includes('parcial')) cls = 'warn';
    else if (s.includes('danger') || s.includes('inici') || s.includes('mejorar') || s.includes('no cumple')) cls = 'danger';
    else cls = customClsOrStatus;
  } else if (pct !== null && pct !== undefined) {
    const isJec = isFichaJec(targetFt) || isFichaCoordTutoriaJec(targetFt) || isFichaCoordPedagogico(targetFt) || isFichaEspecialistaJec(targetFt);
    const escalaRaw = String(targetFt?.escala || '').toUpperCase();
    const tipoRespRaw = String(targetFt?.tipoRespuesta || '').toLowerCase();
    const isSiNo = (tipoRespRaw === 'si_no' || escalaRaw === 'SI_NO' || escalaRaw === 'SI_NO_NA' || tipoRespRaw.includes('si_no') || escalaRaw.includes('SI_NO'));
    if (isSiNo || (!isJec && (isFichaEbrGestionEscolar(targetFt) || isFichaEbrEbePrite(targetFt) || isFichaCebeGestion(targetFt) || isFichaPriteGestion(targetFt) || !targetFt))) {
      cls = pct >= 67 ? 'ok' : (pct >= 34 ? 'warn' : 'danger');
    } else {
      cls = pct >= 85 ? 'ok' : (pct >= 70 ? 'warn' : 'danger');
    }
  }
  return '<div class="barTrack" title="' + (pct === null ? 'Sin datos' : pct + '%') + '"><div class="barFill ' + cls + '" style="width:' + w + '%"></div></div>';
}

export function donutChart(parts, opts) {
  opts = opts || {};
  const size = opts.size || 150, stroke = opts.stroke || 22, r = (size / 2) - stroke / 2;
  const cx = size / 2, cy = size / 2, circ = 2 * Math.PI * r;
  const total = parts.reduce((a, p) => a + p.value, 0);
  let offset = 0;
  const segs = total
    ? parts.filter(p => p.value > 0).map(p => {
      const dash = (p.value / total) * circ;
      const html = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r +
        '" fill="none" stroke="' + p.color + '" stroke-width="' + stroke +
        '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (circ - dash).toFixed(2) +
        '" stroke-dashoffset="' + (-offset).toFixed(2) +
        '" transform="rotate(-90 ' + cx + ' ' + cy + ')"><title>' +
        esc(p.label || '') + ': ' + p.value + '</title></circle>';
      offset += dash;
      return html;
    }).join('')
    : '<circle cx="' + cx + '" cy="' + cy + '" r="' + r +
    '" fill="none" stroke="var(--border)" stroke-width="' + stroke + '"></circle>';

  const centerLabel = opts.centerLabel !== undefined ? opts.centerLabel : (total || '');
  const centerSub = opts.centerSub || '';
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img">' +
    segs +
    '<text x="' + cx + '" y="' + (cy - (centerSub ? 4 : -4)) +
    '" text-anchor="middle" font-family="var(--serif)" font-weight="700" font-size="24" fill="var(--navy-900)">' +
    esc(String(centerLabel)) + '</text>' +
    (centerSub
      ? '<text x="' + cx + '" y="' + (cy + 17) +
      '" text-anchor="middle" font-family="var(--sans)" font-size="11" font-weight="600" fill="var(--text-600)">' +
      esc(centerSub) + '</text>'
      : '') +
    '</svg>';
}

export function stackedBar(counts, total, tipoRespuesta) {
  const opts = RESPONSE_OPTIONS[tipoRespuesta];
  const colors = OPTION_COLORS[tipoRespuesta];
  if (!total) return '<div class="segbar" style="height:12px"></div>';
  const segs = opts.map(o => {
    const c = counts[o.v] || 0;
    if (!c) return '';
    const pct = total ? Math.round((c / total) * 100) : 0;
    return '<div style="width:' + (c / total * 100) + '%;background:' + colors[o.v] + '" title="' + o.l + ': ' + c + ' (' + pct + '%)"></div>';
  }).join('');
  return '<div class="segbar" style="height:12px">' + segs + '</div>';
}

/**
 * Calcula el puntaje de una ficha registrada.
 * Usa calcEngine para soportar reglas de nivel por plantilla (Fase 1).
 * El contrato de retorno es retrocompatible: siempre devuelve { pct, secciones }.
 * Ahora agrega también { estado, conteo_si } para nuevos consumidores.
 *
 * @param {{ respuestas: Array }} sub - Ficha registrada (submission)
 * @param {Object} ft - fichaType
 * @returns {{ pct: number|null, secciones: Array, estado: Object, conteo_si: number }}
 */
// Caché de alto rendimiento para evitar recalcular innecesariamente en cada render
const _computeStatsCache = new Map();

export function computeStats(sub, ft) {
  if (!ft || !sub) {
    return {
      pct: null,
      secciones: [],
      estado: { label: 'Sin datos', cls: 'st-none' },
      conteo_si: 0,
      puntaje: 0,
      puntaje_max: 0,
    };
  }

  const cacheKey = (sub.id || '') ? `${sub.id}_${sub.updatedAt || sub.createdAt || ''}_${sub.visita || ''}_${ft.id || ''}_${ft.visita || ''}` : null;
  if (cacheKey && _computeStatsCache.has(cacheKey)) {
    return _computeStatsCache.get(cacheKey);
  }

  let respuestasArray = sub.respuestas || sub.respuestasArray || sub.items;
  if (typeof respuestasArray === 'string') {
    try { respuestasArray = JSON.parse(respuestasArray); } catch (_) { respuestasArray = null; }
  }
  if (!respuestasArray && sub.respuestasObj && typeof sub.respuestasObj === 'object') {
    respuestasArray = Object.entries(sub.respuestasObj).map(([id, val]) => ({
      id,
      valor: (val && typeof val === 'object' && val.valor !== undefined) ? val.valor : (val && typeof val === 'object' && val.value !== undefined ? val.value : val)
    }));
  }
  if (respuestasArray && typeof respuestasArray === 'object' && !Array.isArray(respuestasArray)) {
    respuestasArray = Object.entries(respuestasArray).map(([id, val]) => ({
      id,
      valor: (val && typeof val === 'object' && val.valor !== undefined) ? val.valor : (val && typeof val === 'object' && val.value !== undefined ? val.value : val)
    }));
  }
  let respCombined = Array.isArray(respuestasArray) ? [...respuestasArray] : [];
  if (sub.respuestasCondiciones && typeof sub.respuestasCondiciones === 'object') {
    Object.entries(sub.respuestasCondiciones).forEach(([cId, cVal]) => {
      const val = (cVal && typeof cVal === 'object' && cVal.valor !== undefined) ? cVal.valor : cVal;
      if (!respCombined.some(r => r.id === cId)) {
        respCombined.push({ id: cId, valor: val });
      }
    });
  }
  if (sub.respuestasObj && typeof sub.respuestasObj === 'object') {
    Object.entries(sub.respuestasObj).forEach(([rId, rVal]) => {
      const val = (rVal && typeof rVal === 'object' && rVal.valor !== undefined) ? rVal.valor : rVal;
      if (!respCombined.some(r => r.id === rId)) {
        respCombined.push({ id: rId, valor: val });
      }
    });
  }
  if (sub.puntajes && typeof sub.puntajes === 'object') {
    Object.entries(sub.puntajes).forEach(([pId, pVal]) => {
      const val = (pVal && typeof pVal === 'object' && pVal.valor !== undefined) ? pVal.valor : pVal;
      if (!respCombined.some(r => r.id === pId)) {
        respCombined.push({ id: pId, valor: val });
      }
    });
  }
  if (sub.condiciones && typeof sub.condiciones === 'object') {
    Object.entries(sub.condiciones).forEach(([cId, cVal]) => {
      const val = (cVal && typeof cVal === 'object' && cVal.valor !== undefined) ? cVal.valor : cVal;
      if (!respCombined.some(r => r.id === cId)) {
        respCombined.push({ id: cId, valor: val });
      }
    });
  }
  if (respCombined.length > 0) {
    respuestasArray = respCombined;
  }

  // Fallback si la ficha no trae respuestas desagregadas pero tiene métricas oficiales guardadas
  if (!respuestasArray || !Array.isArray(respuestasArray) || respuestasArray.length === 0) {
    const rawPct = sub.pct ?? sub.porcentaje ?? sub.promedio ?? null;
    const rawPts = sub.puntaje ?? sub.puntajeTotal ?? null;
    const rawNivel = sub.estado_panel || sub.nivel || sub.estado?.label || sub.estado || null;
    if (rawPct !== null || rawPts !== null || rawNivel !== null) {
      const v = sub ? getMomentoVisitaEbr(sub) : undefined;
      const estadoCalc = rawNivel ? {
        label: rawNivel,
        estado_panel: rawNivel,
        cls: (String(rawNivel).toLowerCase().includes('lograd') || String(rawNivel).toLowerCase().includes('cumple')) ? 'st-logrado'
          : ((String(rawNivel).toLowerCase().includes('proces') || String(rawNivel).toLowerCase().includes('parcial')) ? 'st-proceso' : 'st-inicio')
      } : statusFromPct(rawPct, ft, null, rawPts, v);
      return {
        pct: rawPct !== null ? Number(rawPct) : (rawPts && sub.maxPuntaje ? Math.round((Number(rawPts) / Number(sub.maxPuntaje)) * 100) : null),
        puntaje: rawPts !== null ? Number(rawPts) : 0,
        puntaje_max: sub.maxPuntaje || sub.puntaje_max || 0,
        total_items: 0,
        secciones: [],
        conteo_si: 0,
        estado: estadoCalc
      };
    }
    return {
      pct: null,
      secciones: [],
      estado: { label: 'Sin datos', cls: 'st-none' },
      conteo_si: 0,
      puntaje: 0,
      puntaje_max: 0,
    };
  }

  // Para la ficha EBR Gestion Escolar, JEC o Coordinador de Tutoría JEC, usar las secciones y reglas especializadas
  let ftForCalc = ft;
  const escalaRaw = String(ft?.escala || sub?.escala || '').toUpperCase();
  const tipoRespRaw = String(ft?.tipoRespuesta || sub?.tipoRespuesta || '').toLowerCase();

  // Detectar si la ficha JEC es del 1er Momento ANTES de evaluar hasSiNoResponses,
  // ya que el 1er Momento es híbrido (condiciones SI/NO + rúbricas 1-3) y NO debe tratarse como SI_NO
  const isJec1erPrecheck = isFichaJec(ft || sub) && (() => {
    const vj = getMomentoFichaJec(sub || ft) || Number(sub?.visita) || Number(ft?.visita);
    if (vj === 1) return true;
    if (sub?.condicionesCumplidas !== undefined) return true;
    if (sub?.respuestasCondiciones && sub?.respuestasObj) return true;
    if (Array.isArray(sub?.respuestas || []) && (sub?.puntajeTotal > 7 || sub?.maxPuntaje === 111)) return true;
    if (Array.isArray(respuestasArray) && respuestasArray.some(r => {
      const rid = String(r?.id || '');
      return rid.match(/^it_\d+$/) && (r?.valor === 1 || r?.valor === 2 || r?.valor === 3 || r?.valor === '1' || r?.valor === '2' || r?.valor === '3');
    })) return true;
    return false;
  })();

  const hasSiNoResponses = !isJec1erPrecheck && Array.isArray(respuestasArray) && respuestasArray.some(r => {
    const v = String(r?.valor || '').trim().toLowerCase();
    return v === 'si' || v === 'sí' || v === 'no';
  }) && !respuestasArray.some(r => {
    const v = String(r?.valor || '').trim().toLowerCase();
    return v === 'logrado' || v === 'proceso' || v === 'inicio' || (Number(v) >= 2 && Number(v) <= 4);
  });
  const isSiNo = !isJec1erPrecheck && (tipoRespRaw === 'si_no' || escalaRaw === 'SI_NO' || escalaRaw === 'SI_NO_NA' ||
    tipoRespRaw.includes('si_no') || escalaRaw.includes('SI_NO') || hasSiNoResponses);
  const isEbr = !isSiNo && isFichaEbrGestionEscolar(ft || sub);
  if (isEbr && respuestasArray && (Array.isArray(respuestasArray) ? respuestasArray.length > 0 : true)) {
    const visita = getMomentoVisitaEbr(sub);
    const seccionesEbr = getEbrSeccionesForVisita(visita, ft);
    const reglaEbr = getReglaNivelEbrGestion(visita);
    ftForCalc = { ...ft, secciones: seccionesEbr, tipoRespuesta: 'ips', escala: 'IPL', visita, regla_nivel: reglaEbr };
  } else if (isFichaCoordTutoriaJec(ft || sub) && respuestasArray && respuestasArray.length > 0) {
    ftForCalc = { ...ft, regla_nivel: ft?.regla_nivel || REGLA_NIVEL_COORD_TUTORIA_JEC };
  } else if (isFichaCoordPedagogico(ft || sub) && respuestasArray && respuestasArray.length > 0) {
    ftForCalc = { ...ft, regla_nivel: ft?.regla_nivel || REGLA_NIVEL_COORD_PEDAGOGICO };
  } else if (isFichaJec(ft || sub) && respuestasArray && respuestasArray.length > 0) {
    const vJec = getMomentoFichaJec(sub || ft) || Number(sub?.visita) || Number(ft?.visita) || 2;
    const hasJec1Items = Array.isArray(respuestasArray) && respuestasArray.some(r => {
      const rid = String(r?.id || '');
      return rid.startsWith('jec1_') || rid.startsWith('cond_') || (rid.startsWith('it_') && Number(sub?.visita || ft?.visita || 1) === 1);
    });
    if (vJec === 1 || isFichaJec1erMomento(sub || ft) || hasJec1Items) {
      ftForCalc = {
        ...ft,
        id: 'ft_msejec_1er',
        visita: 1,
        momento: 1,
        secciones: (ft?.seccionesPorVisita?.[0] || ft?.seccionesPorVisita?.['0'] || (ft?.id === 'ft_msejec_1er' && ft?.secciones?.length ? ft.secciones : JEC_1ER_SECCIONES)),
        tipoRespuesta: 'escala_1_3',
        escala: 'ESCALA_1_3',
        regla_nivel: REGLA_NIVEL_JEC_1ER_MOMENTO
      };
      delete ftForCalc.regla_nivel_config;
    } else {
      const secJec = getActiveJecSections(ft, vJec);
      ftForCalc = {
        ...ft,
        visita: vJec,
        momento: vJec,
        secciones: secJec,
        tipoRespuesta: 'si_no',
        escala: 'SI_NO_NA',
        regla_nivel: ft?.regla_nivel || (vJec === 3 ? REGLA_NIVEL_JEC_3ER_MOMENTO : REGLA_NIVEL_JEC)
      };
    }
  } else if (ft?.tieneVisitas && ft?.tipoVisitas === 'items_por_visita' && ft?.seccionesPorVisita) {
    const vNum = Number(sub?.visita || ft?.visita || 1);
    const vIdx = vNum - 1;
    const secVis = ft.seccionesPorVisita[vIdx] || ft.seccionesPorVisita[String(vIdx)] || ft.secciones || [];
    ftForCalc = { ...ft, secciones: secVis };
  } else if (!isSiNo && isFichaCebeGestion(ft || sub) && respuestasArray && respuestasArray.length > 0) {
    ftForCalc = { ...ft, secciones: (ft?.secciones?.length ? ft.secciones : CEBE_SECCIONES), tipoRespuesta: 'ips', escala: 'IPL' };
  } else if (!isSiNo && isFichaPriteGestion(ft || sub) && respuestasArray && respuestasArray.length > 0) {
    ftForCalc = { ...ft, secciones: (ft?.secciones?.length ? ft.secciones : PRITE_SECCIONES), tipoRespuesta: 'ips', escala: 'IPL' };
  } else if (isFichaMaterialesCebe(ft || sub) && respuestasArray && respuestasArray.length > 0) {
    ftForCalc = {
      ...ft,
      secciones: (ft?.secciones?.length ? ft.secciones : MATERIALES_CEBE_SECCIONES),
      tipoRespuesta: 'si_no',
      escala: 'SI_NO_NA',
      regla_nivel: ft?.regla_nivel || {
        tipo: 'porcentaje',
        escala: 'SI_NO_NA',
        umbrales: [
          { min: 67, nivel: 'Logrado', estado_panel: 'Logrado' },
          { min: 34, max: 66, nivel: 'En proceso', estado_panel: 'En proceso' },
          { min: 0, max: 33, nivel: 'Inicio', estado_panel: 'Inicio' }
        ]
      }
    };
  }
  const result = calcScore(respuestasArray, ftForCalc);
  let finalEstado = {
    label: result.estado.nivel,
    estado_panel: result.estado.estado_panel,
    cls: result.estado.cls,
    descripcion: result.estado.descripcion || '',
    puntaje: result.estado.puntaje ?? result.puntaje
  };

  if (isEbr && result.puntaje !== null && result.puntaje !== undefined) {
    // Para EBR Gestión Escolar, proyectar puntaje si hay ítems N/A
    const maxAplicable = (result.total_items && result.total_items > 0) ? (result.total_items * 3) : null;
    const nivelEbr = getNivelEbrGestion(result.puntaje, ftForCalc.visita, maxAplicable);

    finalEstado.label = nivelEbr.estado_panel || nivelEbr.nivel;
    finalEstado.estado_panel = nivelEbr.estado_panel;
    finalEstado.cls = nivelEbr.cls;
    finalEstado.descripcion = nivelEbr.descripcion || '';
    result.pct = nivelEbr.pct; // Alinear el porcentaje general al puntaje
  } else if (!isSiNo && (ftForCalc.escala === 'IPL' || ftForCalc.tipoRespuesta === 'ips' || isFichaEbrEbePrite(ftForCalc)) && result.pct !== null) {
    if (result.pct >= 67) {
      finalEstado.label = 'Logrado';
      finalEstado.estado_panel = 'Logrado';
      finalEstado.cls = 'st-logrado';
    } else if (result.pct >= 34) {
      finalEstado.label = 'Proceso';
      finalEstado.estado_panel = 'En proceso';
      finalEstado.cls = 'st-proceso';
    } else {
      finalEstado.label = 'Inicio';
      finalEstado.estado_panel = 'Inicio';
      finalEstado.cls = 'st-inicio';
    }
  }

  const isJecVisita1 = isFichaJec(ft || sub) && (getMomentoFichaJec(sub || ft) === 1 || Number(sub?.visita) === 1 || Number(ft?.visita) === 1);
  if (isJecVisita1) {
    const rawPts = (result.puntaje && result.puntaje > 0) ? result.puntaje : (sub.puntaje ?? sub.puntajeTotal ?? null);
    if (rawPts !== null && rawPts !== undefined && (result.puntaje === 0 || !result.puntaje || result.pct === null || result.pct === undefined || result.pct === 0 || finalEstado.label === 'Sin datos' || finalEstado.estado_panel === 'Sin datos' || (Number(rawPts) > 0 && (finalEstado.label === 'Inicio' || finalEstado.label === 'Implementación incipiente')))) {
      const nivJec1 = getNivelJec1erMomento(rawPts);
      finalEstado.label = nivJec1.estado_panel || nivJec1.nivel;
      finalEstado.estado_panel = nivJec1.estado_panel;
      finalEstado.cls = nivJec1.nivel === 'LOGRADO' ? 'st-logrado' : (nivJec1.nivel === 'PROCESO' ? 'st-proceso' : 'st-inicio');
      finalEstado.descripcion = nivJec1.descripcion || '';
      result.pct = Math.round((Number(rawPts) / 111) * 100);
      result.puntaje = Number(rawPts);
      result.puntaje_max = 111;
    }
  }

  if (result.pct === null && sub.pct !== undefined && sub.pct !== null) {
    result.pct = Number(sub.pct);
  }
  if ((finalEstado.label === 'Sin datos' || finalEstado.estado_panel === 'Sin datos') && (sub.estado_panel || sub.nivel)) {
    const subNiv = sub.estado_panel || sub.nivel;
    finalEstado.label = subNiv;
    finalEstado.estado_panel = subNiv;
    finalEstado.cls = (String(subNiv).toLowerCase().includes('lograd') || String(subNiv).toLowerCase().includes('cumple')) ? 'st-logrado'
      : ((String(subNiv).toLowerCase().includes('proces') || String(subNiv).toLowerCase().includes('parcial')) ? 'st-proceso' : 'st-inicio');
  }

  if (isFichaJec(ft || sub)) {
    const l = String(finalEstado.label || finalEstado.estado_panel || '').toLowerCase();
    if (l.includes('lograd') || l.includes('cumple') || l === 'l') {
      finalEstado.label = 'Logrado';
      finalEstado.estado_panel = 'Logrado';
      finalEstado.cls = 'st-logrado';
    } else if (l.includes('proces') || l.includes('parcial') || l === 'p') {
      finalEstado.label = 'Proceso';
      finalEstado.estado_panel = 'En proceso';
      finalEstado.cls = 'st-proceso';
    } else if (l.includes('inici') || l.includes('incipient') || l.includes('no cumple') || l.includes('mejorar') || l === 'i') {
      finalEstado.label = 'Inicio';
      finalEstado.estado_panel = 'Inicio';
      finalEstado.cls = 'st-inicio';
    }
  }

  const output = {
    pct: result.pct,
    puntaje: result.puntaje,
    puntaje_max: result.puntaje_max,
    total_items: result.total_items,
    secciones: result.secciones,
    conteo_si: result.conteo_si,
    estado: finalEstado,
  };
  if (cacheKey) {
    if (_computeStatsCache.size > 3000) _computeStatsCache.clear();
    _computeStatsCache.set(cacheKey, output);
  }
  return output;
}
if (typeof window !== 'undefined') {
  window.computeStats = computeStats;
}

export function computeItemAgg(subs, ft, targetVisita = null) {
  return RepDatos.computeItemAgg(subs, ft, targetVisita);
}

export function renderItemReportHtml(itemAgg, tipoRespuesta, ft = null) {
  const isJec = isFichaJec(ft) || isFichaCoordTutoriaJec(ft) || isFichaCoordPedagogico(ft) || isFichaEspecialistaJec(ft);
  const isJecVisita1 = isFichaJec(ft) && (Number(ft?.visita) === 1 || getMomentoFichaJec(ft) === 1 || String(tipoRespuesta).includes('1_3'));
  const isSiNo = !isJecVisita1 && (tipoRespuesta === 'si_no' || ft?.tipoRespuesta === 'si_no' || ft?.escala === 'SI_NO' || ft?.escala === 'SI_NO_NA' || String(ft?.tipoRespuesta || '').includes('si_no') || String(ft?.escala || '').toUpperCase().includes('SI_NO'));
  let effectiveTipoResp = isJecVisita1 ? 'escala_1_3' : (isSiNo ? 'si_no' : (tipoRespuesta || 'ips'));
  if (effectiveTipoResp === 'escala1_3') effectiveTipoResp = 'escala_1_3';
  const isEbr = !isJec && !isSiNo && (isFichaEbrGestionEscolar(ft) || isFichaEbrEbePrite(ft) || isFichaCebeGestion(ft) || isFichaPriteGestion(ft));
  const logCut = (isEbr || isSiNo) ? 67 : 85;
  const procCut = (isEbr || isSiNo) ? 34 : 70;

  const legendMap = effectiveTipoResp === 'nivel_1_4' ? {
    '1': 'I = No evidencia cumplimiento mínimo (25%)',
    '2': 'II = Cumplimiento parcial (50%)',
    '3': 'III = Cumplimiento de la mayoría (75%)',
    '4': 'IV = Cumplimiento integral (100%)',
    'na': 'N/A = No aplica'
  } : {
    '1': '1 = No logrado / Inicio',
    '2': '2 = En proceso',
    '3': '3 = Logrado',
    'na': 'N/A = No aplica',
    'si': 'Sí = Cumple',
    'no': 'No = No cumple',
    'inicio': isEbr ? 'Inicio = Nivel inicio' : 'Inicio = Por mejorar',
    'proceso': 'Proceso = En proceso',
    'logrado': 'Logrado = Cumplido'
  };

  const activeOpts = effectiveTipoResp === 'nivel_1_4'
    ? (RESPONSE_OPTIONS.nivel_1_4 || []).filter(o => o.v !== 'na')
    : (RESPONSE_OPTIONS[effectiveTipoResp] || []);

  const legend = isJecVisita1 ? (
    '<span><span class="dot" style="background:var(--ok)"></span>3 = Logrado</span>' +
    '<span><span class="dot" style="background:var(--warn)"></span>2 = En proceso</span>' +
    '<span><span class="dot" style="background:var(--danger)"></span>1 = No logrado / Inicio</span>' +
    '<span><span class="dot" style="background:var(--neutral)"></span>N/A = No aplica</span>' +
    '<span style="display:inline-flex;align-items:center;margin-left:12px;padding-left:12px;border-left:1px solid var(--line-light, #cbd5e1);gap:10px">' +
    '<span><span class="dot" style="background:var(--ok)"></span>Sí = Cumple</span>' +
    '<span><span class="dot" style="background:var(--danger)"></span>No = No cumple</span>' +
    '</span>'
  ) : activeOpts.map(o => {
    const text = legendMap[o.v] || o.l;
    const col = (OPTION_COLORS[effectiveTipoResp] && OPTION_COLORS[effectiveTipoResp][o.v]) || 'var(--neutral)';
    return '<span><span class="dot" style="background:' + col + '"></span>' + esc(text) + '</span>';
  }).join('');

  const sections = itemAgg.map((sec, si) => {
    const isCondSec = isJecVisita1 && (si === 0 || sec.nombre?.toLowerCase().includes('condicion'));
    const secTipoResp = isCondSec ? 'si_no' : (isJecVisita1 ? 'escala_1_3' : effectiveTipoResp);

    const secStatus = statusFromPct(sec.avg, ft);
    const pctVal = sec.avg === null || sec.avg === undefined ? 0 : Math.min(Math.max(sec.avg, 0), 100);
    const barCls = sec.avg === null || sec.avg === undefined ? 'none' : (sec.avg >= logCut ? 'ok' : (sec.avg >= procCut ? 'warn' : 'danger'));
    const pctText = sec.avg === null ? '—' : `${sec.avg} %`;
    const secAriaLabel = `Avance de ${sec.nombre}: ${sec.avg !== null ? sec.avg + '%' : 'Sin datos'}`;

    const tableRows = sec.items.map((it, idx) => {
      const itStatus = statusFromPct(it.pct, ft);

      // Calcular porcentajes por nivel asegurando que la sumatoria alcance exactamente el 100%
      const activeOptions = (RESPONSE_OPTIONS[secTipoResp] || []).filter(o => (it.counts[o.v] || 0) > 0);
      const totalItem = it.total || 0;
      const pctMap = {};
      if (totalItem > 0) {
        let sumFloor = 0;
        const remainders = activeOptions.map(o => {
          const c = it.counts[o.v] || 0;
          const exact = (c / totalItem) * 100;
          const floorVal = Math.floor(exact);
          sumFloor += floorVal;
          return { key: o.v, floorVal, rem: exact - floorVal };
        });
        remainders.sort((a, b) => b.rem - a.rem);
        let diff = Math.round(100 - sumFloor);
        remainders.forEach(r => {
          pctMap[r.key] = r.floorVal + (diff > 0 ? 1 : 0);
          if (diff > 0) diff--;
        });
      }

      const isSecSiNo = secTipoResp === 'si_no';
      const respPills = (RESPONSE_OPTIONS[secTipoResp] || []).map(o => {
        const cnt = it.counts[o.v] || 0;
        // Para plantillas de Sí / No, mostrar siempre Sí y No (incluso con 0%) para máxima claridad
        if (!cnt) {
          if (isSecSiNo && (o.v === 'si' || o.v === 'no')) {
            // Permitir mostrar conteo 0
          } else {
            return '';
          }
        }
        const pct = pctMap[o.v] !== undefined ? pctMap[o.v] : (totalItem > 0 ? Math.round((cnt / totalItem) * 100) : 0);
        const col = (OPTION_COLORS[secTipoResp] && OPTION_COLORS[secTipoResp][o.v]) || 'var(--neutral)';
        return '<span style="display:inline-flex;align-items:center;gap:3px;margin-right:6px;font-size:11px"><span class="dot" style="width:8px;height:8px;background:' + col + '"></span>' + esc(o.l) + ': <strong>' + cnt + ' (' + pct + '%)</strong></span>';
      }).join('');

      return '<tr>' +
        '<td style="text-align:center;font-weight:700;color:var(--primary)">' + (idx + 1) + '</td>' +
        '<td><strong>' + esc(it.texto) + '</strong></td>' +
        '<td style="text-align:center"><span class="badge ' + itStatus.cls + '">' + itStatus.label + '</span></td>' +
        '<td><div style="margin-bottom:3px">' + stackedBar(it.counts, it.total, secTipoResp) + '</div>' + respPills + '</td>' +
        '<td style="text-align:right;font-weight:700;font-variant-numeric:tabular-nums">' + (it.pct === null ? '—' : it.pct + '%') + '</td>' +
        '</tr>';
    }).join('');

    const bodyId = 'sec_body_' + si;
    const summaryId = 'sec_summary_' + si;
    const secVal = sec.avg === null || sec.avg === undefined ? 0 : Math.min(Math.max(sec.avg, 0), 100);
    const secFillCls = sec.avg === null || sec.avg === undefined
      ? 'none'
      : (sec.avg >= logCut ? 'ok' : (sec.avg >= procCut ? 'warn' : 'danger'));

    return '<details class="secDetails" data-secitem="' + si + '">' +
      '<summary id="' + summaryId + '" class="secSummary" role="button" tabindex="0" aria-expanded="false" aria-controls="' + bodyId + '">' +
      '<div class="secSummaryLeft">' +
      '<span class="secChevron" aria-hidden="true">▶</span>' +
      '<div class="secSummaryTitleWrap">' +
      '<span class="secSummaryName">' + esc(sec.nombre) + '</span>' +
      ' <span class="secSummaryCount">(' + sec.items.length + ' ' + (sec.items.length === 1 ? 'indicador' : 'indicadores') + ')</span>' +
      '</div>' +
      '</div>' +
      '<div class="secSummaryRight">' +
      '<div class="secBarContainer">' +
      '<div class="secBarTrack" role="progressbar" aria-valuenow="' + (sec.avg !== null ? sec.avg : 0) + '" aria-valuemin="0" aria-valuemax="100" aria-label="' + esc(sec.nombre) + '" title="' + (sec.avg === null ? 'Sin datos' : sec.avg + '%') + '">' +
      '<div class="secBarFill ' + secFillCls + '" style="width:' + secVal + '%"></div>' +
      '</div>' +
      '</div>' +
      '<span class="secSummaryPct">' + (sec.avg === null ? '—' : sec.avg + ' %') + '</span>' +
      '<span class="badge ' + secStatus.cls + '">' + secStatus.label + '</span>' +
      '</div>' +
      '</summary>' +
      '<div class="secDetailsBody" id="' + bodyId + '" role="region" aria-labelledby="' + summaryId + '">' +
      '<div class="tblWrap"><table class="itemTable"><thead><tr>' +
      '<th style="width:40px;text-align:center">N.°</th>' +
      '<th>Indicador / Ítem</th>' +
      '<th style="width:110px;text-align:center">Resultado</th>' +
      '<th style="min-width:200px">Distribución (n=' + (sec.items[0] ? sec.items[0].total : 0) + ')</th>' +
      '<th style="width:60px;text-align:right">%</th>' +
      '</tr></thead><tbody>' + tableRows + '</tbody></table></div>' +
      '</div>' +
      '</details>';
  }).join('');

  return '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">' +
    '<div class="itemReportLegend" style="margin-bottom:0">' + legend + '</div>' +
    '<button type="button" class="btn secondary small" id="toggleAllItemsBtn">⊞ Expandir todo</button>' +
    '</div>' + sections;
}

/* (seedSuggestions, csvEscape, downloadCsv importados de ./ui/core-utils.js) */

/* ============================= EXPORTAR PDF ============================= */
export async function exportReportPdf(el, title, btnEl) {
  if (!el) { showToast('No hay reporte para exportar.'); return; }
  const originalText = btnEl ? btnEl.textContent : null;
  if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Generando PDF...'; }
  try {
    showToast('Generando documento oficial en PDF...');
  } catch (err) {
    console.error('PDF export error', err);
    showToast('No se pudo generar el PDF.');
  } finally {
    if (btnEl) { btnEl.disabled = false; btnEl.textContent = originalText; }
  }
}

