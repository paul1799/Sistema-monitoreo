/**
 * domain/fichas/engine.js
 * Motor central de cálculo de puntajes, porcentaje y estado por regla
 * UGEL 03 · AGEBRE
 */

import { puntajeItem, LEGADO_A_ESCALA } from './scales.js';
import {
  REGLA_NIVEL_JEC,
  REGLA_NIVEL_JEC_3ER_MOMENTO,
  REGLA_NIVEL_JEC_1ER_MOMENTO,
  REGLA_NIVEL_COORD_TUTORIA_JEC,
  REGLA_NIVEL_COORD_PEDAGOGICO
} from './rules.js';
import {
  isFichaJec,
  isFichaJec1erMomento,
  isFichaJec3erMomento,
  getMomentoFichaJec,
  isFichaCoordTutoriaJec,
  isFichaCoordPedagogico,
  isFichaEspecialistaJec,
  isFichaEbrGestionEscolar,
  isFichaEbrEbePrite,
  isFichaMaterialesCebe,
  getMomentoVisitaEbr
} from './detector.js';
import { MATERIALES_CEBE_SECCIONES, JEC_1ER_SECCIONES } from './catalogo-base.js';
import {
  estadoPorRegla,
  getReglaNivelComunEbrEbePrite,
  getReglaNivelEbrGestion
} from './evaluador.js';
import {
  _cleanStr,
  buildResponseValMap,
  resolveItemValue
} from './engine-helpers.js';

export * from './engine-helpers.js';

/**
 * Calcula el puntaje, porcentajes por sección y estado panel de una ficha.
 * Función pura: no toca el DOM ni variables globales.
 *
 * @param {Array<{id: string, valor: string}>} respuestas
 * @param {Object} fichaType - Documento de fichaType (con secciones, tipoRespuesta, regla_nivel)
 * @returns {{
 *   pct: number|null,
 *   puntaje: number,
 *   puntaje_max: number,
 *   conteo_si: number,
 *   conteo_no: number,
 *   total_items: number,
 *   secciones: Array<{nombre, pct, answered, total, conteo_si, puntaje}>,
 *   estado: {nivel, estado_panel, cls}
 * }}
 */
export function calcScore(respuestas, fichaType) {
  const sinDatos = {
    pct:         null,
    puntaje:     0,
    puntaje_max: 0,
    conteo_si:   0,
    conteo_no:   0,
    total_items: 0,
    secciones:   [],
    estado:      { nivel: 'Sin datos', estado_panel: 'Sin datos', cls: 'st-none' },
  };

  let respuestasArray = respuestas;
  if (typeof respuestasArray === 'string') {
    try { respuestasArray = JSON.parse(respuestasArray); } catch (_) { respuestasArray = []; }
  }
  if (respuestasArray && typeof respuestasArray === 'object' && !Array.isArray(respuestasArray)) {
    respuestasArray = Object.entries(respuestasArray).map(([id, val]) => ({
      id,
      valor: (val && typeof val === 'object' && val.valor !== undefined) ? val.valor : (val && typeof val === 'object' && val.value !== undefined ? val.value : val)
    }));
  }

  if (!fichaType || !Array.isArray(respuestasArray) || respuestasArray.length === 0) {
    return sinDatos;
  }
  respuestas = respuestasArray;

  const escalaRaw = String(fichaType.escala || '').toUpperCase();
  const tipoRespRaw = String(fichaType.tipoRespuesta || '').toLowerCase();
  const hasSiNoResponses = Array.isArray(respuestasArray) && respuestasArray.some(r => {
    const v = String(r?.valor ?? r?.value ?? '').trim().toLowerCase();
    return v === 'si' || v === 'sí' || v === 'no';
  }) && !respuestasArray.some(r => {
    const v = String(r?.valor ?? r?.value ?? '').trim().toLowerCase();
    return v === 'logrado' || v === 'proceso' || v === 'inicio' || (Number(v) >= 2 && Number(v) <= 4);
  });

  const isJec = isFichaJec(fichaType) || isFichaCoordTutoriaJec(fichaType) || isFichaCoordPedagogico(fichaType) || isFichaEspecialistaJec(fichaType);
  const vJec = isFichaJec(fichaType) ? (getMomentoFichaJec(fichaType) || Number(fichaType.visita) || Number(fichaType.momento) || null) : null;
  const isJec1er = isFichaJec(fichaType) && (vJec === 1 || isFichaJec1erMomento(fichaType));
  const isJec3er = isFichaJec(fichaType) && (vJec === 3 || isFichaJec3erMomento(fichaType));

  const isSiNo = !isJec1er && (tipoRespRaw === 'si_no' || escalaRaw === 'SI_NO' || escalaRaw === 'SI_NO_NA' ||
    tipoRespRaw.includes('si_no') || escalaRaw.includes('SI_NO') || hasSiNoResponses);

  // Resolver escala: preferir el campo 'escala' (v2) o traducir 'tipoRespuesta' (legacy)
  const escala = isJec1er ? 'ESCALA_1_3' : (isSiNo ? 'SI_NO_NA' : (fichaType.escala
    || LEGADO_A_ESCALA[fichaType.tipoRespuesta]
    || ((isFichaCoordPedagogico(fichaType) || isFichaCoordTutoriaJec(fichaType)) ? 'ESCALA_1_3' : 'SI_NO_NA')));

  // Resolver secciones activas considerando multi-visita con indicadores diferenciados
  let activeSections = fichaType.secciones || [];
  if (isFichaMaterialesCebe(fichaType) && (!activeSections || activeSections.length < 5 || activeSections.reduce((acc, s) => acc + (s.items?.length || 0), 0) < 14)) {
    activeSections = MATERIALES_CEBE_SECCIONES;
  }
  let vIdx = 0;
  if (fichaType.visita !== undefined && fichaType.visita !== null) {
    if (typeof fichaType.visita === 'number') vIdx = fichaType.visita - 1;
    else if (typeof fichaType.visita === 'string') {
      const m = fichaType.visita.match(/\d+/);
      if (m) vIdx = parseInt(m[0], 10) - 1;
    }
  }
  if (fichaType.tieneVisitas && fichaType.tipoVisitas === 'items_por_visita' && fichaType.seccionesPorVisita) {
    if (vIdx >= 0 && fichaType.seccionesPorVisita[vIdx] && fichaType.seccionesPorVisita[vIdx].length > 0) {
      activeSections = fichaType.seccionesPorVisita[vIdx];
    }
  }
  if (isJec1er) {
    const s0 = fichaType.seccionesPorVisita?.[0] ?? fichaType.seccionesPorVisita?.['0'];
    const countItems = (arr) => Array.isArray(arr) ? arr.reduce((acc, s) => acc + (s.items?.length || 0), 0) : 0;
    activeSections = (Array.isArray(s0) && s0.length > 0 && countItems(s0) !== 31 && countItems(s0) !== 26)
      ? s0
      : (Array.isArray(fichaType.secciones) && fichaType.secciones.some(s => (s.items || []).some(i => i.id?.startsWith('c') || i.id?.startsWith('it_') || i.id?.startsWith('jec1_'))))
          ? fichaType.secciones
          : JEC_1ER_SECCIONES;
  }

  const isEbr = !isSiNo && isFichaEbrGestionEscolar(fichaType);
  let regla_nivel = fichaType.regla_nivel || null;

  if (isJec1er) {
    regla_nivel = REGLA_NIVEL_JEC_1ER_MOMENTO;
  } else if (isJec3er || (isFichaJec(fichaType) && (vIdx === 2 || (activeSections && activeSections.reduce((a, s) => a + (s.items?.length || 0), 0) === 26)))) {
    regla_nivel = REGLA_NIVEL_JEC_3ER_MOMENTO;
  } else if (fichaType.regla_nivel === 'conteo_rangos' || fichaType.regla_nivel_config) {
    const cfg = fichaType.regla_nivel_config || {};
    regla_nivel = {
      tipo: 'conteo',
      maxConteo: cfg.logrado?.max || 31,
      rangos: [
        { min: cfg.inicio?.min ?? 0, max: cfg.inicio?.max ?? 11, nivel: cfg.inicio?.label || 'Implementación incipiente', estado_panel: 'Inicio' },
        { min: cfg.proceso?.min ?? 12, max: cfg.proceso?.max ?? 23, nivel: cfg.proceso?.label || 'Implementación parcial', estado_panel: 'En proceso' },
        { min: cfg.logrado?.min ?? 24, max: cfg.logrado?.max ?? (cfg.logrado?.max || 31), nivel: cfg.logrado?.label || 'Implementación lograda', estado_panel: 'Logrado' }
      ]
    };
  } else if (isEbr) {
    const v = getMomentoVisitaEbr(fichaType);
    regla_nivel = getReglaNivelEbrGestion(v);
  } else if (isSiNo) {
    // Si la ficha usa escala Sí / No y no tiene conteo por rangos, regla de porcentaje oficial
    regla_nivel = {
      tipo: 'porcentaje',
      escala: 'SI_NO_NA',
      umbrales: [
        { min: 67, nivel: 'Logrado', estado_panel: 'Logrado' },
        { min: 34, max: 66, nivel: 'En proceso', estado_panel: 'En proceso' },
        { min: 0, max: 33, nivel: 'Inicio', estado_panel: 'Inicio' }
      ]
    };
  } else if (!isJec && (isFichaEbrEbePrite(fichaType) || fichaType?.escala === 'IPL' || fichaType?.tipoRespuesta === 'ips' || fichaType?.tipoRespuesta === 'escala1_3')) {
    const totalItems = (fichaType.secciones || []).reduce((acc, s) => acc + (s.items || []).length, 0) || 25;
    regla_nivel = getReglaNivelComunEbrEbePrite(totalItems);
  } else if (!regla_nivel && isFichaJec(fichaType)) {
    regla_nivel = REGLA_NIVEL_JEC;
  } else if (isFichaCoordPedagogico(fichaType)) {
    // Proteger contra plantillas que hayan heredado erróneamente la regla de Tutoría (63 puntos)
    if (!regla_nivel || regla_nivel.maxPuntaje === 63 || (regla_nivel.rangos && regla_nivel.rangos.some(r => r.max === 63 || r.min === 53))) {
      regla_nivel = REGLA_NIVEL_COORD_PEDAGOGICO;
    }
  } else if (!regla_nivel && isFichaCoordTutoriaJec(fichaType)) {
    regla_nivel = REGLA_NIVEL_COORD_TUTORIA_JEC;
  }

  const valMap = buildResponseValMap(respuestas, isJec);

  let totalScore = 0;
  let totalCount = 0;
  let conteo_si_global = 0;
  let puntaje_total_raw = 0;

  const secciones = (activeSections || []).map((sec, sIdx) => {
    let secScore = 0;
    let secCount = 0;
    let secSi    = 0;
    let secPuntos = 0;
    let secNa = 0; // NA en Condiciones JEC 1er: se excluye del denominador

    const isCondSec = isJec1er && (sIdx === 0 || sec.id?.includes('cond') || /condici[oó]n/i.test(sec.nombre || ''));
    const isRubricSec = isJec1er && !isCondSec;
    const secEscala = isCondSec
      ? 'SI_NO_NA'
      : (isRubricSec ? 'ESCALA_1_3' : (isSiNo ? 'SI_NO_NA' : (sec.escala || (sec.tipo ? (LEGADO_A_ESCALA[sec.tipo] || sec.tipo) : null) || escala)));

    for (let iIdx = 0; iIdx < (sec.items || []).length; iIdx++) {
      const it = sec.items[iIdx];
      const v = resolveItemValue(valMap, it, sec, sIdx, iIdx, isJec);

      const sc = puntajeItem(secEscala, v);
      if (sc !== null) {
        secScore += sc;
        secCount++;
        totalScore += sc;
        totalCount++;

        let itemPts = 0;
        const vClean = String(v || '').trim().toLowerCase();
        const numV = Number(vClean);
        if (!isNaN(numV) && numV >= 1) {
          itemPts = numV;
        } else if (vClean === 'logrado') {
          itemPts = 3;
        } else if (vClean === 'proceso') {
          itemPts = 2;
        } else if (vClean === 'inicio') {
          itemPts = 1;
        } else if (vClean === 'si' || vClean === 'sí') {
          itemPts = isEbr ? 3 : 1;
        } else if (vClean === 'no') {
          itemPts = isEbr ? 1 : 0;
        }

        if (itemPts > 0) {
          secPuntos += itemPts;
          if (!isCondSec) {
            puntaje_total_raw += itemPts;
          }
        }
      }
      const vLower = String(v || '').trim().toLowerCase();
      if (vLower === 'si' || vLower === 'sí') {
        secSi++;
        conteo_si_global++;
      } else if (isCondSec && vLower === 'na') {
        secNa++;
      }
    }

    return {
      nombre:    sec.nombre,
      pct:       secCount > 0 ? (isCondSec ? Math.round((secSi / Math.max(1, (sec.items || []).length - secNa)) * 100) : Math.round((secScore / secCount) * 100)) : null,
      answered:  secCount,
      total:     (sec.items || []).length,
      conteo_si: secSi,
      puntaje:   isCondSec ? secSi : (isSiNo ? secSi : secPuntos),
    };
  });

  const maxPuntajeOficial = isEbr
    ? (regla_nivel?.maxPuntaje || (Number(fichaType.visita) === 2 ? 69 : 57))
    : (isJec1er ? 111 : (isSiNo ? (regla_nivel?.maxConteo || totalCount) : (regla_nivel?.maxPuntaje || (totalCount * 3))));

  const pct = isEbr
    ? ((maxPuntajeOficial > 0 && puntaje_total_raw > 0) ? Math.round((puntaje_total_raw / maxPuntajeOficial) * 100) : (totalCount > 0 ? Math.round((totalScore / totalCount) * 100) : null))
    : (isJec1er
      ? (maxPuntajeOficial > 0 ? Math.round((puntaje_total_raw / maxPuntajeOficial) * 100) : 0)
      : (totalCount > 0 ? Math.round((totalScore / totalCount) * 100) : null));

  const resultado = {
    pct,
    conteo_si: conteo_si_global,
    puntaje: isSiNo ? conteo_si_global : puntaje_total_raw,
    puntaje_max: maxPuntajeOficial
  };

  return {
    pct,
    puntaje: isSiNo ? conteo_si_global : puntaje_total_raw,
    puntaje_max: maxPuntajeOficial,
    total_items: totalCount,
    conteo_si: conteo_si_global,
    conteo_no: totalCount - conteo_si_global,
    secciones,
    estado: estadoPorRegla(resultado, regla_nivel),
  };
}

