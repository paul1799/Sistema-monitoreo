/* =========================================================================
   features/reportes/cobertura.js — Cobertura de IE en reportes de Gestión
   UGEL 03 · AGEBRE

   Módulo puro (sin DOM ni Firestore). Resuelve qué colegios están a cargo de
   un especialista (REI compartidas incluidas), qué fichas de gestión están
   repetidas y los avisos que acompañan a esas cifras.
   Se importa SIEMPRE sin ?v= para que exista una sola instancia.
   ========================================================================= */

import { normalizeText } from '../../core/utils/text.js';
import { crearIdentidadIE } from '../../core/utils/colegio-identidad.js';

let _memoIdentidad = null;

/** crearIdentidadIE recordando el último resultado (es costoso y se pide muchas veces) */
export function obtenerIdentidadIE(submissions, colegios) {
  const m = _memoIdentidad;
  if (m && m.submissions === submissions && m.nSubs === submissions?.length
    && m.colegios === colegios && m.nCols === colegios?.length) {
    return m.ident;
  }
  const ident = crearIdentidadIE(submissions, colegios);
  _memoIdentidad = { submissions, nSubs: submissions?.length, colegios, nCols: colegios?.length, ident };
  return ident;
}

/** ¿El nombre del responsable responde a lo que se buscó? (tolera orden y nombres parciales) */
export function coincideResponsable(nombre, consulta) {
  const n = normalizeText(nombre);
  const q = normalizeText(consulta);
  if (!n || !q) return false;
  if (n.includes(q)) return true;
  const tn = n.split(' ');
  const tq = q.split(' ');
  if (tq.length >= 2 && tq.every(t => tn.includes(t))) return true;
  return tn.length >= 2 && tn.every(t => tq.includes(t));
}

/** Falso para "Por asignar", vacíos, códigos numéricos o correos */
export function esResponsableReal(nombre) {
  const n = normalizeText(nombre);
  return Boolean(n) && n !== '—' && !n.startsWith('por asignar') && !/^\d+$/.test(n) && !n.includes('@');
}

/** ¿La ficha tiene al menos un indicador evaluado? */
export function tieneRespuestas(st) {
  const secciones = st?.secciones;
  if (Array.isArray(secciones) && secciones.length) {
    return secciones.some(x => x && x.pct !== null && x.pct !== undefined);
  }
  return Number(st?.pct) > 0;
}

function instante(v) {
  if (!v) return 0;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v.seconds === 'number') return v.seconds * 1000;
  return Number(v) || 0;
}

const comparar = (a, b) => (a < b ? -1 : (a > b ? 1 : 0));

/**
 * Orden entre fichas repetidas: primero la que se conserva.
 * Nunca se prefiere una ficha por tener mayor puntaje.
 */
export function compararFichasRepetidas(a, b) {
  return (Number(tieneRespuestas(b.st)) - Number(tieneRespuestas(a.st)))
    || (Number(a.s.esBorrador === true) - Number(b.s.esBorrador === true))
    || comparar(String(b.s.fecha || ''), String(a.s.fecha || ''))
    || (instante(b.s.updatedAt || b.s.createdAt) - instante(a.s.updatedAt || a.s.createdAt))
    || comparar(String(a.s.id || ''), String(b.s.id || ''));
}

/**
 * Deja una sola ficha por I.E. + tipo + visita entre las que cumplen `aplica`.
 * @returns {{ statsList: Array, repetidas: Array<{s, st, conservada}> }}
 */
export function quitarFichasRepetidas(statsList, { ident, aplica, claveTipo, visitaDe }) {
  const grupos = new Map();
  statsList.forEach(x => {
    if (!aplica(x)) return;
    const k = ident.clave(x.s) + '|' + claveTipo(x) + '|' + visitaDe(x);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(x);
  });

  const quitadas = new Set();
  const repetidas = [];
  grupos.forEach(grupo => {
    if (grupo.length < 2) return;
    const [conservada, ...resto] = grupo.slice().sort(compararFichasRepetidas);
    resto.forEach(x => {
      quitadas.add(x);
      repetidas.push({ s: x.s, st: x.st, conservada });
    });
  });

  return { statsList: statsList.filter(x => !quitadas.has(x)), repetidas };
}

/**
 * Colegios a cargo del responsable filtrado.
 * Orden de prioridad: tiene ficha en la vista → asignación del padrón →
 * responsable de su ficha más reciente (RED compartida sin asignación).
 */
export function calcularColegiosACargo({
  colegios = [], submissionsFicha = [], statsList = [], responsable = '',
  ident, responsableColegio, responsableFicha
}) {
  const ids = new Set();
  const sinAsignarIds = new Set();
  const nombres = new Map();
  const sinId = new Set();

  const grupos = new Map();
  colegios.forEach(c => {
    if (!c) return;
    if (!c.id) {
      const n = responsableColegio(c);
      if (esResponsableReal(n) && coincideResponsable(n, responsable)) sinId.add(c);
      return;
    }
    const k = String(ident.idCanonico(c.id));
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(c);
  });

  const agrupar = (lista) => {
    const mapa = new Map();
    lista.forEach(s => {
      const id = ident.colegio(s)?.id;
      if (id === undefined || id === null) return;
      const k = String(id);
      if (!mapa.has(k)) mapa.set(k, []);
      mapa.get(k).push(s);
    });
    return mapa;
  };
  const enVista = agrupar(statsList.map(x => x.s));
  const historial = agrupar(submissionsFicha);

  const nombreEnFichas = (lista) => {
    const ordenadas = (lista || []).slice().sort((a, b) =>
      comparar(String(b.fecha || ''), String(a.fecha || '')) || (instante(b.createdAt) - instante(a.createdAt)));
    for (const s of ordenadas) {
      const n = responsableFicha(s);
      if (esResponsableReal(n)) return n;
    }
    return '';
  };

  grupos.forEach((filas, canon) => {
    const delPadron = filas.map(c => responsableColegio(c)).filter(esResponsableReal);
    let nombre = delPadron.find(n => coincideResponsable(n, responsable)) || delPadron[0] || '';
    if (!nombre) nombre = nombreEnFichas(historial.get(canon));

    const conFicha = enVista.has(canon);
    const aCargo = conFicha || (Boolean(nombre) && coincideResponsable(nombre, responsable));
    if (!nombre && conFicha) nombre = nombreEnFichas(enVista.get(canon));

    filas.forEach(c => {
      if (nombre) nombres.set(c.id, nombre);
      if (aCargo) ids.add(c.id);
      else if (!nombre) sinAsignarIds.add(c.id);
    });
  });

  return { ids, sinAsignarIds, nombres, incluye: (c) => (c.id ? ids.has(c.id) : sinId.has(c)) };
}

function fechaCorta(f) {
  const m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (f || 'sin fecha');
}

function listar(items, separador, max = 15) {
  const resto = items.length - max;
  return items.slice(0, max).join(separador) + (resto > 0 ? `${separador}y ${resto} más` : '');
}

/**
 * Avisos en texto plano (pantalla y PDF) sobre lo que no entra en las cifras.
 * @param {Object} p
 * @param {Array<{nombre, visita, fecha, responsable}>} p.repetidas
 * @param {string[]} p.sinAsignar - nombres de I.E. sin especialista ni ficha
 * @returns {string[]}
 */
export function construirNotasCobertura({ repetidas = [], sinAsignar = [] } = {}) {
  const notas = [];
  if (repetidas.length) {
    const detalle = repetidas.map(r =>
      `${r.nombre} (V${r.visita}, ${fechaCorta(r.fecha)}, ${r.responsable || 'sin responsable'})`);
    notas.push(`${repetidas.length === 1 ? '1 ficha repetida no se cuenta' : `${repetidas.length} fichas repetidas no se cuentan`} (misma I.E. y visita): ${listar(detalle, '; ')}.`);
  }
  if (sinAsignar.length) {
    const uno = sinAsignar.length === 1;
    notas.push(`${sinAsignar.length} IE de este ámbito no ${uno ? 'tiene' : 'tienen'} especialista asignado ni ficha, por eso no se ${uno ? 'cuenta' : 'cuentan'} en este total: ${listar(sinAsignar, ', ')}. ${uno ? 'Asígnala' : 'Asígnalas'} en la pestaña Colegios (✎ Editar → «Especialista responsable asignado»).`);
  }
  return notas;
}
