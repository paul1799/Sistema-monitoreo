/* =========================================================================
   features/reportes/comparativa-visitas.js — Modal "Comparativa por visita"
   UGEL 03 · AGEBRE
   Muestra cómo evoluciona una ficha de Visita 1 → 2 → 3 (general, por REI y
   por institución) usando SOLO los datos ya cargados en memoria (sin Firestore).

   Las funciones de filters.js (aplicarFiltrosReporte, getEnrichedFichaType, …)
   se reciben por parámetro (deps) para no crear una importación circular ni
   una segunda instancia del módulo de filtros (que se importa con ?v=…).
   ========================================================================= */

import {
  esc,
  normalizeText,
  normalizeInstName,
  normalizeReiNumber,
  lockBodyScroll,
  unlockBodyScroll,
  isFichaActiva,
  showToast
} from '../../core/utils/index.js';
import { getUserAssignedReis, isFichaTypeInUserScope } from '../../core/user-scope.js?v=20261119_v14';
import {
  isFichaCoordTutoriaJec,
  isFichaCoordPedagogico,
  isFichaEbrGestionEscolar
} from '../../domain/fichas/index.js';
import { isFichaJec } from '../../jec-monitoreo.js';
import { isFichaCebeGestion } from '../../cebe-gestion.js';
import { isFichaPriteGestion } from '../../prite-gestion.js';
import { exportEvolucionVisitasPdf } from './evolucion-pdf.js?v=20261215_cmp2';
import { buildColegioIndex, matchColegio } from '../../ui/colegios-tab.js';

const MODAL_ID = 'cmpVisModal';
const VISITAS = [1, 2, 3];
const EBR_CANON_ID = 'ft_gestion_ugel03_ebr';
const JEC_CANON_ID = 'ft_msejec_2do';

/* ---------------------------- utilidades ---------------------------- */

function resolveIsAdmin(isAdmin) {
  if (typeof isAdmin === 'boolean') return isAdmin;
  if (typeof isAdmin === 'function') { try { return Boolean(isAdmin()); } catch (_) { return false; } }
  return (typeof window !== 'undefined' && typeof window.isAdmin === 'function') ? Boolean(window.isAdmin()) : false;
}

function resolveUserDoc(state, user) {
  return state?.currentUserRoleDoc ||
    (typeof window !== 'undefined' && window.state?.currentUserRoleDoc) ||
    (() => {
      try {
        const uid = user?.uid || (typeof window !== 'undefined' && window.currentUser?.uid);
        if (uid) {
          const raw = sessionStorage.getItem('agebre_user_doc_' + uid);
          if (raw) return JSON.parse(raw);
        }
      } catch (_) { }
      return null;
    })();
}

function isJecUnificada(ft) {
  return Boolean(ft && isFichaJec(ft) && !isFichaCoordTutoriaJec(ft) && !isFichaCoordPedagogico(ft));
}

/** Fichas cuyas visitas evalúan indicadores distintos */
function hasIndicadoresDistintos(ft) {
  return Boolean(ft && (isFichaEbrGestionEscolar(ft) || isJecUnificada(ft)));
}

function isGestionConConvenio(ft) {
  return Boolean(ft && (isFichaEbrGestionEscolar(ft) || isFichaCebeGestion(ft) || isFichaPriteGestion(ft)));
}

function fmtPct(v) {
  return (v === null || v === undefined || isNaN(v)) ? '—' : `${Math.round(v)}%`;
}

function pctOf(n, total) {
  return total > 0 ? Math.round((n / total) * 100) : 0;
}

function deltaHtml(d, suffix = ' pp') {
  if (d === null || d === undefined || isNaN(d)) return '<span class="cmpVisDelta cmpVisDeltaNone">—</span>';
  const r = Math.round(d);
  if (r > 0) return `<span class="cmpVisDelta cmpVisDeltaUp" title="Mejora">▲ +${r}${suffix}</span>`;
  if (r < 0) return `<span class="cmpVisDelta cmpVisDeltaDown" title="Retroceso">▼ ${r}${suffix}</span>`;
  return `<span class="cmpVisDelta cmpVisDeltaEq" title="Sin variación">= 0${suffix}</span>`;
}

function normLevel(lbl) {
  const l = normalizeText(lbl || '');
  if (!l) return '';
  if (l.includes('lograd') || (l.includes('cumple') && !l.includes('no cumple'))) return 'Logrado';
  if (l.includes('proces') || l.includes('parcial')) return 'En proceso';
  if (l.includes('inici') || l.includes('no cumple') || l.includes('incipient') || l.includes('mejorar')) return 'Inicio';
  return String(lbl);
}

function levelClass(lbl) {
  const l = normLevel(lbl);
  if (l === 'Logrado') return 'cmpVisLvlLogrado';
  if (l === 'En proceso') return 'cmpVisLvlProceso';
  if (l === 'Inicio') return 'cmpVisLvlInicio';
  return 'cmpVisLvlNone';
}

/**
 * Agrupador de fichas por institución educativa.
 * Una misma I.E. puede llegar con claves distintas entre visitas (p. ej. V1 con colegioId
 * y V2 sin él, colegioId de otro registro del padrón, o sin código modular). Por eso cada
 * ficha aporta TODAS sus claves (id del padrón → código modular/local → nombre normalizado
 * + UGEL) y las fichas que comparten alguna clave se unen en un solo grupo (union-find).
 */
function createInstGrouper(state) {
  const idx = buildColegioIndex(state);
  const parent = new Map();
  const find = (k) => {
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r);
    let c = k;
    while (parent.get(c) !== r) { const n = parent.get(c); parent.set(c, r); c = n; }
    return r;
  };
  const add = (k) => { if (!parent.has(k)) parent.set(k, k); };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(rb, ra); };

  function keysFor(s) {
    let col = null;
    try { col = matchColegio(s, idx); } catch (_) { col = null; }
    const keys = [];
    const ugel = normalizeText((col && col.ugel) || s.ugel || 'UGEL 03');
    if (col && col.id) keys.push('col:' + col.id);
    else if (s.colegioId) keys.push('col:' + s.colegioId);
    const codMod = normalizeText((col && col.codigoModular) || s.codigoModular || s.codModular || s.cod_mod || '');
    if (codMod) keys.push('mod:' + codMod);
    const codLoc = normalizeText((col && col.codigoLocal) || s.codigoLocal || s.codLocal || s.cod_local || '');
    if (codLoc) keys.push('loc:' + codLoc);
    [s.institucion, col && col.ie].forEach(n => {
      const nn = normalizeInstName(n || '');
      if (nn) {
        keys.push('name:' + nn + '|' + ugel);
        // Variante sin prefijos "IE" / "N°" ("I.E. N° 31" ≡ "31")
        const core = nn.replace(/^ie\s+/, '').replace(/^n\s+(?=\d)/, '').trim();
        if (core && core !== nn) keys.push('name:' + core + '|' + ugel);
      }
    });
    if (!keys.length) keys.push('sub:' + (s.id || Math.random().toString(36).slice(2)));
    return { keys, col };
  }

  return {
    /** Registra la ficha y devuelve una función que resuelve su grupo final */
    register(s) {
      const { keys, col } = keysFor(s);
      keys.forEach(add);
      for (let i = 1; i < keys.length; i++) union(keys[0], keys[i]);
      return { resolve: () => find(keys[0]), col, primary: keys[0] };
    }
  };
}

/** Lista de fichas (mismo criterio que el catálogo de Reportes: activas + alcance + unificación EBR/JEC) */
function buildFichaOptions(state, getFichaType, uDoc, isUserAdmin, deps) {
  let list = (state.fichaTypes || []).filter(isFichaActiva);
  if (!isUserAdmin && uDoc) list = list.filter(ft => isFichaTypeInUserScope(ft, uDoc, false));
  const out = [];
  const seen = new Set();
  list.forEach(raw => {
    const ft = deps.getEnrichedFichaType(raw);
    if (!ft) return;
    let id = ft.id;
    let label = ft.nombreCorto || ft.nombre || ft.id;
    let grupo = ft.grupo || 'Otras fichas';
    let orden = ft.orden || 99;
    if (isJecUnificada(ft)) {
      id = JEC_CANON_ID; label = 'Monitoreo a la Implementación del Modelo JEC'; grupo = 'Modelo JEC'; orden = 10;
    } else if (isFichaEbrGestionEscolar(ft)) {
      id = EBR_CANON_ID; label = 'Gestión Escolar EBR'; grupo = 'EBR'; orden = 20;
    }
    if (seen.has(id)) return;
    seen.add(id);
    const usesVisitas = Boolean(ft.tieneVisitas || deps.isFichaDocenteReporte(ft));
    out.push({ id, label, grupo, orden, usesVisitas });
  });
  out.sort((a, b) => a.grupo.localeCompare(b.grupo, 'es') || a.orden - b.orden || a.label.localeCompare(b.label, 'es'));
  return out;
}

function canonicalFichaId(id, getFichaType, options) {
  if (!id || id === '__ALL__') return '';
  if (options.some(o => o.id === id)) return id;
  const ft = getFichaType(id) || { id };
  if (isJecUnificada(ft) && options.some(o => o.id === JEC_CANON_ID)) return JEC_CANON_ID;
  if (isFichaEbrGestionEscolar(ft) && options.some(o => o.id === EBR_CANON_ID)) return EBR_CANON_ID;
  return id;
}

/** Opciones de REI: mismas que el filtro de Reportes (especialista: solo sus REI asignadas) */
function buildReiOptions(state, assignedReis) {
  if (!assignedReis.includes('TODAS')) return assignedReis.slice();
  const set = new Set(Array.from({ length: 16 }, (_, i) => String(i + 1).padStart(2, '0')));
  (state.submissions || []).forEach(s => { const n = normalizeReiNumber(s.red || s.rei); if (n) set.add(n); });
  (state.colegios || []).forEach(c => { const n = normalizeReiNumber(c.red || c.rei); if (n) set.add(n); });
  return Array.from(set).sort((a, b) => Number(a) - Number(b));
}

/* ----------------------------- cálculo ----------------------------- */

function summarize(res) {
  const n = res.statsList.length;
  const d = res.dist || { logrado: 0, proceso: 0, inicio: 0, none: 0 };
  return {
    n,
    ies: res.instCount || 0,
    avg: res.avgPct,
    logrado: d.logrado, proceso: d.proceso, inicio: d.inicio, none: d.none,
    pLogrado: pctOf(d.logrado, n), pProceso: pctOf(d.proceso, n), pInicio: pctOf(d.inicio, n)
  };
}

function lastWithData(arr) {
  for (let i = arr.length - 1; i >= 0; i--) if (arr[i] !== null && arr[i] !== undefined) return i;
  return -1;
}

/** Δ = última visita con datos − V1 (requiere V1 y al menos otra visita con datos) */
function deltaVsV1(pcts) {
  const li = lastWithData(pcts);
  if (li <= 0 || pcts[0] === null || pcts[0] === undefined) return null;
  return pcts[li] - pcts[0];
}

/* ------------------------------ modal ------------------------------ */

/**
 * Abre el modal "Comparativa por visita".
 * @param {Object} opts
 * @param {Object} opts.state
 * @param {Function} opts.getFichaType
 * @param {Object} opts.user
 * @param {boolean|Function} opts.isAdmin
 * @param {string} opts.fichaTypeId - ficha seleccionada en Reportes
 * @param {string} opts.red - REI seleccionada en Reportes ('' = todas)
 * @param {Object} opts.extraFilters - { excluirConvenio }
 * @param {Object} opts.deps - { aplicarFiltrosReporte, getEnrichedFichaType, isFichaDocenteReporte,
 *                               getSubmissionStatusClean, getGlobalRed, setGlobalRed }
 */
export function openComparativaVisitasModal({ state, getFichaType, user, isAdmin, fichaTypeId, red = '', extraFilters = {}, deps } = {}) {
  if (!state || typeof getFichaType !== 'function' || !deps || typeof deps.aplicarFiltrosReporte !== 'function') {
    console.error('[comparativa-visitas] Parámetros incompletos');
    return;
  }

  const old = document.getElementById(MODAL_ID);
  if (old && typeof old._cmpClose === 'function') old._cmpClose();
  else if (old) old.remove();

  const isUserAdmin = resolveIsAdmin(isAdmin);
  const uDoc = resolveUserDoc(state, user);
  const assignedReis = (!isUserAdmin && uDoc) ? getUserAssignedReis(uDoc, false) : ['TODAS'];
  const isSpecialistLocked = Boolean(!isUserAdmin && uDoc && !assignedReis.includes('TODAS'));
  const reiOptions = buildReiOptions(state, assignedReis);
  const fichaOptions = buildFichaOptions(state, getFichaType, uDoc, isUserAdmin, deps);

  const initialRed = normalizeReiNumber(red || '') || '';
  const ui = {
    tipo: canonicalFichaId(fichaTypeId, getFichaType, fichaOptions) || (fichaOptions[0] && fichaOptions[0].id) || '',
    red: (initialRed && reiOptions.includes(initialRed)) ? initialRed : '',
    excluirConvenio: Boolean(extraFilters && extraFilters.excluirConvenio),
    search: ''
  };
  let lastData = null;

  /** Ejecuta aplicarFiltrosReporte con una copia de filtros, preservando el estado global */
  function runFilter(visita, redVal) {
    const savedRed = typeof deps.getGlobalRed === 'function' ? deps.getGlobalRed() : undefined;
    try {
      const f = {
        tipo: ui.tipo,
        visita: String(visita),
        red: redVal || '',
        excluirConvenio: ui.excluirConvenio
      };
      return deps.aplicarFiltrosReporte(state.submissions || [], { ...f }, state, getFichaType, user, isAdmin);
    } finally {
      if (typeof deps.setGlobalRed === 'function' && savedRed !== undefined) deps.setGlobalRed(savedRed);
    }
  }

  function compute() {
    const rawFt = getFichaType(ui.tipo);
    const ft = deps.getEnrichedFichaType(rawFt || { id: ui.tipo });
    const opt = fichaOptions.find(o => o.id === ui.tipo);
    const usesVisitas = Boolean((opt && opt.usesVisitas) || (ft && (ft.tieneVisitas || deps.isFichaDocenteReporte(ft))));
    if (!usesVisitas) return { ft, usesVisitas: false };

    // Bloque 1 + base del bloque 3
    const results = VISITAS.map(v => runFilter(v, ui.red));
    const visitas = results.map(summarize);

    // Bloque 2: por REI (solo cuando REI = Todas)
    let porRei = null;
    if (!ui.red) {
      porRei = [];
      reiOptions.forEach(r => {
        const sums = VISITAS.map(v => summarize(runFilter(v, r)));
        if (sums.every(x => x.n === 0)) return;
        const pcts = sums.map(x => (x.n ? x.avg : null));
        porRei.push({ rei: r, sums, pcts, delta: deltaVsV1(pcts) });
      });
    }

    // Bloque 3: por institución (agrupación unificada entre visitas)
    const grouper = createInstGrouper(state);
    const regs = [];
    results.forEach((res, idx) => {
      res.statsList.forEach(x => regs.push({ x, idx, tFt: res.targetFt || ft, reg: grouper.register(x.s) }));
    });
    const instMap = new Map();
    regs.forEach(({ x, idx, tFt, reg }) => {
      {
        const s = x.s;
        const k = reg.resolve();
        const col = reg.col;
        if (!instMap.has(k)) {
          instMap.set(k, {
            key: k,
            nombre: (col && col.ie) || s.institucion || '(Sin nombre)',
            rei: normalizeReiNumber(s.red || s.rei || (col && (col.rei || col.red))) || '',
            ugel: s.ugel || 'UGEL 03',
            v: VISITAS.map(() => ({ pcts: [], label: '', n: 0 }))
          });
        }
        const it = instMap.get(k);
        if (col && col.ie && it.nombre !== col.ie && String(col.ie).length > String(it.nombre).length) it.nombre = col.ie;
        const cell = it.v[idx];
        cell.n++;
        if (x.st && x.st.pct !== null && x.st.pct !== undefined) cell.pcts.push(x.st.pct);
        // statsList viene ordenado del más reciente al más antiguo: el primero define el nivel
        if (!cell.label) {
          let lbl = '';
          try { lbl = deps.getSubmissionStatusClean ? deps.getSubmissionStatusClean(s, x.st, tFt, getFichaType) : ''; } catch (_) { lbl = ''; }
          cell.label = normLevel(lbl);
        }
      }
    });
    // Diagnóstico: I.E. cuyas fichas llegaron con claves distintas y se unificaron
    try {
      const primaries = new Map();
      regs.forEach(({ reg }) => {
        const g = reg.resolve();
        if (!primaries.has(g)) primaries.set(g, new Set());
        primaries.get(g).add(reg.primary);
      });
      const merged = Array.from(primaries.entries()).filter(([, set]) => set.size > 1)
        .map(([g, set]) => ({ ie: (instMap.get(g) || {}).nombre || g, claves: Array.from(set).join(' | ') }));
      if (merged.length && typeof console !== 'undefined' && console.info) {
        console.info(`[Evolución] ${merged.length} I.E. unificadas (fichas con claves distintas entre visitas):`, merged);
      }
    } catch (_) { }
    // N° de I.E. por visita con la misma agrupación unificada (evita contar dos veces la misma I.E.)
    VISITAS.forEach((_, i) => {
      if (visitas[i]) visitas[i].ies = Array.from(instMap.values()).filter(it => it.v[i].n > 0).length;
    });
    const instituciones = Array.from(instMap.values()).map(it => {
      const pcts = it.v.map(c => (c.pcts.length ? Math.round(c.pcts.reduce((a, b) => a + b, 0) / c.pcts.length) : null));
      return { ...it, pcts, delta: deltaVsV1(pcts), searchKey: normalizeText(it.nombre + ' ' + it.rei + ' ' + it.ugel) };
    }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));

    return { ft, usesVisitas: true, visitas, porRei, instituciones };
  }

  /* --------------------------- render HTML --------------------------- */

  function renderControls() {
    const ftSel = getFichaType(ui.tipo);
    const showConvenio = isGestionConConvenio(ftSel || { id: ui.tipo });
    return `
      <div class="cmpVisControls">
        <div class="cmpVisField cmpVisFieldFicha">
          <label for="cmpVisFicha">Ficha</label>
          <select id="cmpVisFicha">
            ${fichaOptions.map(o => `<option value="${esc(o.id)}"${o.id === ui.tipo ? ' selected' : ''}>${esc(o.label)}${o.usesVisitas ? '' : ' (sin visitas)'}</option>`).join('')}
          </select>
        </div>
        <div class="cmpVisField">
          <label for="cmpVisRei">REI</label>
          <select id="cmpVisRei">
            <option value="">${isSpecialistLocked ? esc(`Todas mis REI (${assignedReis.join(', ')})`) : 'Todas'}</option>
            ${reiOptions.map(r => `<option value="${esc(r)}"${r === ui.red ? ' selected' : ''}>RED ${esc(r)}</option>`).join('')}
          </select>
        </div>
        ${showConvenio ? `
        <label class="cmpVisCheck" title="Igual que en Reportes: solo excluye del conteo de pendientes las IE de Convenio/Parroquial sin monitoreo. No modifica los promedios de las fichas registradas.">
          <input type="checkbox" id="cmpVisConvenio"${ui.excluirConvenio ? ' checked' : ''}>
          <span>Excluir Convenio / Parroquial</span>
        </label>` : ''}
        <button type="button" class="btnDownloadAction btnPdf cmpVisPdfBtn" id="cmpVisPdf" disabled title="Descargar en PDF la evolución que se muestra">📥 Descargar PDF</button>
      </div>
    `;
  }

  function stackedBarHtml(v) {
    if (!v.n) return '';
    const pNone = Math.max(0, 100 - v.pLogrado - v.pProceso - v.pInicio);
    return `
      <div class="cmpVisBar" role="img" aria-label="Logrado ${v.pLogrado}%, En proceso ${v.pProceso}%, Inicio ${v.pInicio}%">
        ${v.pLogrado ? `<span class="cmpVisBarSeg cmpVisSegLogrado" style="width:${v.pLogrado}%" title="Logrado ${v.logrado} (${v.pLogrado}%)"></span>` : ''}
        ${v.pProceso ? `<span class="cmpVisBarSeg cmpVisSegProceso" style="width:${v.pProceso}%" title="En proceso ${v.proceso} (${v.pProceso}%)"></span>` : ''}
        ${v.pInicio ? `<span class="cmpVisBarSeg cmpVisSegInicio" style="width:${v.pInicio}%" title="Inicio ${v.inicio} (${v.pInicio}%)"></span>` : ''}
        ${pNone ? `<span class="cmpVisBarSeg cmpVisSegNone" style="width:${pNone}%" title="Sin nivel"></span>` : ''}
      </div>
    `;
  }

  function renderBloqueEvolucion(data) {
    let prevAvg = null;
    let prevIdx = -1;
    const rows = data.visitas.map((v, i) => {
      const label = `Visita ${i + 1}`;
      if (!v.n) {
        return `<tr class="cmpVisRowEmpty"><th scope="row">${label}</th><td colspan="6" class="cmpVisEmpty">Sin registros</td></tr>`;
      }
      const delta = (prevAvg !== null && v.avg !== null) ? v.avg - prevAvg : null;
      const deltaLbl = prevIdx >= 0 ? `<div class="cmpVisMuted">vs V${prevIdx + 1}</div>` : '';
      const out = `
        <tr>
          <th scope="row">${label}</th>
          <td class="cmpVisNum">${v.n}</td>
          <td class="cmpVisNum">${v.ies}</td>
          <td class="cmpVisNum cmpVisStrong">${fmtPct(v.avg)}</td>
          <td class="cmpVisDist">
            ${stackedBarHtml(v)}
            <div class="cmpVisLegend">
              <span class="cmpVisLvlLogrado">Logrado ${v.logrado} (${v.pLogrado}%)</span>
              <span class="cmpVisLvlProceso">Proceso ${v.proceso} (${v.pProceso}%)</span>
              <span class="cmpVisLvlInicio">Inicio ${v.inicio} (${v.pInicio}%)</span>
            </div>
          </td>
          <td class="cmpVisNum">${prevIdx >= 0 ? deltaHtml(delta) : '<span class="cmpVisMuted">Base</span>'}${deltaLbl}</td>
        </tr>`;
      if (v.avg !== null) { prevAvg = v.avg; prevIdx = i; }
      return out;
    }).join('');
    return `
      <section class="cmpVisBlock">
        <h4 class="cmpVisBlockTitle">1. Evolución por visita</h4>
        <div class="cmpVisTableWrap">
          <table class="cmpVisTable">
            <thead><tr><th>Visita</th><th>N° fichas</th><th>N° I.E.</th><th>% promedio</th><th>Logrado / Proceso / Inicio</th><th>Variación</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderBloqueRei(data) {
    if (!data.porRei) return '';
    if (!data.porRei.length) {
      return `<section class="cmpVisBlock"><h4 class="cmpVisBlockTitle">2. Por REI</h4><p class="cmpVisEmpty">Sin registros en ninguna REI.</p></section>`;
    }
    const rows = data.porRei.map(r => `
      <tr class="cmpVisRowClick" data-cmp-rei="${esc(r.rei)}" tabindex="0" title="Ver solo la RED ${esc(r.rei)}">
        <th scope="row">RED ${esc(r.rei)}</th>
        ${r.sums.map(s => `<td class="cmpVisNum">${s.n ? `<span class="cmpVisStrong">${fmtPct(s.avg)}</span><div class="cmpVisMuted">${s.n} ficha${s.n === 1 ? '' : 's'}</div>` : '<span class="cmpVisMuted">Sin registros</span>'}</td>`).join('')}
        <td class="cmpVisNum">${deltaHtml(r.delta)}</td>
      </tr>`).join('');
    return `
      <section class="cmpVisBlock">
        <h4 class="cmpVisBlockTitle">2. Por REI <span class="cmpVisMuted">(clic en una fila para filtrar)</span></h4>
        <div class="cmpVisTableWrap">
          <table class="cmpVisTable">
            <thead><tr><th>REI</th><th>Visita 1</th><th>Visita 2</th><th>Visita 3</th><th>Δ (última − V1)</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderInstRows(list) {
    const q = normalizeText(ui.search || '');
    const filtered = q ? list.filter(it => it.searchKey.includes(q)) : list;
    if (!filtered.length) return `<tr><td colspan="5" class="cmpVisEmpty">${list.length ? 'Ninguna institución coincide con la búsqueda.' : 'Sin registros'}</td></tr>`;
    return filtered.map(it => `
      <tr>
        <th scope="row" class="cmpVisInstName">
          <div>${esc(it.nombre)}</div>
          <div class="cmpVisMuted">${it.rei ? `RED ${esc(it.rei)} · ` : ''}${esc(it.ugel)}</div>
        </th>
        ${it.v.map((c, i) => {
          if (!c.n) return '<td class="cmpVisNum"><span class="cmpVisMuted">—</span></td>';
          const extra = c.n > 1 ? `<div class="cmpVisMuted">${c.n} fichas (prom.)</div>` : '';
          return `<td class="cmpVisNum"><span class="cmpVisStrong">${fmtPct(it.pcts[i])}</span>${c.label ? `<div><span class="cmpVisLvl ${levelClass(c.label)}">${esc(c.label)}</span></div>` : ''}${extra}</td>`;
        }).join('')}
        <td class="cmpVisNum">${deltaHtml(it.delta)}</td>
      </tr>`).join('');
  }

  function renderBloqueInst(data) {
    return `
      <section class="cmpVisBlock">
        <div class="cmpVisBlockHead">
          <h4 class="cmpVisBlockTitle">3. Por institución <span class="cmpVisMuted">(${data.instituciones.length} I.E.)</span></h4>
          <input type="search" id="cmpVisSearch" class="cmpVisSearch" placeholder="Buscar institución, REI…" value="${esc(ui.search)}" aria-label="Buscar institución">
        </div>
        <div class="cmpVisTableWrap cmpVisScroll">
          <table class="cmpVisTable">
            <thead><tr><th>Institución</th><th>Visita 1</th><th>Visita 2</th><th>Visita 3</th><th>Δ (última − V1)</th></tr></thead>
            <tbody id="cmpVisInstBody">${renderInstRows(data.instituciones)}</tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderContent(data) {
    if (!ui.tipo) return '<div class="cmpVisNotice">No hay fichas disponibles en tu alcance.</div>';
    if (!data.usesVisitas) {
      return '<div class="cmpVisNotice">ℹ️ Esta ficha no trabaja por visitas (V1, V2, V3), por lo que no se puede comparar su evolución. Elige otra ficha.</div>';
    }
    const nota = hasIndicadoresDistintos(data.ft)
      ? '<div class="cmpVisNote">ℹ️ Cada visita evalúa indicadores distintos; la comparación es por % de logro y nivel alcanzado.</div>'
      : '';
    const totalN = data.visitas.reduce((a, v) => a + v.n, 0);
    if (!totalN) return `${nota}<div class="cmpVisNotice">Sin registros para esta ficha con la REI seleccionada.</div>`;
    return `
      ${nota}
      <div class="cmpVisMuted cmpVisScope">Se consideran solo la ficha, la REI y tu alcance de usuario (no se aplican los demás filtros de Reportes). Δ en puntos porcentuales (pp).</div>
      ${renderBloqueEvolucion(data)}
      ${renderBloqueRei(data)}
      ${renderBloqueInst(data)}
    `;
  }

  /* ----------------------------- montaje ----------------------------- */

  const overlay = document.createElement('div');
  overlay.id = MODAL_ID;
  overlay.className = 'downloadModalOverlay cmpVisOverlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'cmpVisTitle');
  overlay.innerHTML = `
    <div class="downloadModalCard cmpVisCard">
      <div class="downloadModalHeader">
        <div>
          <h3 id="cmpVisTitle">📈 Evolución por visita</h3>
          <div class="sub">Comparativa Visita 1 → 2 → 3</div>
        </div>
        <button type="button" class="downloadModalClose" id="cmpVisClose" title="Cerrar ventana" aria-label="Cerrar">✕</button>
      </div>
      <div class="downloadModalBody cmpVisBody">
        <div id="cmpVisControlsHost"></div>
        <div id="cmpVisContent"></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  lockBodyScroll();

  const controlsHost = overlay.querySelector('#cmpVisControlsHost');
  const contentHost = overlay.querySelector('#cmpVisContent');
  let closed = false;
  let renderToken = 0;

  function onKeyDown(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  }
  function onOverlayClick(e) {
    if (e.target === overlay) close();
  }
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKeyDown, true);
    overlay.removeEventListener('click', onOverlayClick);
    overlay.remove();
    unlockBodyScroll();
  }
  overlay._cmpClose = close;
  document.addEventListener('keydown', onKeyDown, true);
  overlay.addEventListener('click', onOverlayClick);
  overlay.querySelector('#cmpVisClose').addEventListener('click', close);

  function currentFichaLabel() {
    const o = fichaOptions.find(x => x.id === ui.tipo);
    return o ? o.label : '';
  }

  function updateTitle() {
    const h = overlay.querySelector('#cmpVisTitle');
    const lbl = currentFichaLabel();
    if (h) h.textContent = lbl ? `📈 Evolución — ${lbl}` : '📈 Evolución por visita';
  }

  function hasPdfData(d) {
    return Boolean(d && d.usesVisitas && Array.isArray(d.visitas) && d.visitas.some(v => v.n > 0));
  }

  async function onPdfClick(btn) {
    if (!hasPdfData(lastData)) { showToast('No hay registros para generar el PDF.'); return; }
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '⏳ Generando…';
    try {
      const res = await exportEvolucionVisitasPdf({
        fichaLabel: currentFichaLabel() || ui.tipo,
        red: ui.red,
        reiLabel: ui.red ? `REI ${ui.red}` : (isSpecialistLocked ? `Todas mis REI (${assignedReis.join(', ')})` : 'Todas'),
        usuario: (uDoc && (uDoc.nombresApellidos || uDoc.nombre || uDoc.displayName)) || (user && (user.displayName || user.email)) || '',
        notaIndicadores: hasIndicadoresDistintos(lastData.ft),
        excluirConvenio: ui.excluirConvenio && isGestionConConvenio(getFichaType(ui.tipo) || { id: ui.tipo }),
        data: lastData
      });
      showToast(`✓ PDF generado (${res && res.fileName ? res.fileName : 'Evolución'})`);
    } catch (err) {
      console.error('[comparativa-visitas] Error al generar PDF:', err);
      showToast('Error al generar el PDF: ' + (err && err.message ? err.message : 'error desconocido'));
    } finally {
      if (!closed) {
        btn.innerHTML = original;
        btn.disabled = !hasPdfData(lastData);
      }
    }
  }

  function bindControls() {
    updateTitle();
    const btnPdf = controlsHost.querySelector('#cmpVisPdf');
    if (btnPdf) btnPdf.addEventListener('click', () => onPdfClick(btnPdf));
    const selFicha = controlsHost.querySelector('#cmpVisFicha');
    const selRei = controlsHost.querySelector('#cmpVisRei');
    const chkConv = controlsHost.querySelector('#cmpVisConvenio');
    if (selFicha) selFicha.addEventListener('change', () => { ui.tipo = selFicha.value; ui.search = ''; refresh(); });
    if (selRei) selRei.addEventListener('change', () => { ui.red = selRei.value; refresh(); });
    if (chkConv) chkConv.addEventListener('change', () => { ui.excluirConvenio = chkConv.checked; refresh(); });
  }

  function bindContent() {
    contentHost.querySelectorAll('[data-cmp-rei]').forEach(row => {
      const go = () => { ui.red = row.getAttribute('data-cmp-rei') || ''; refresh(); };
      row.addEventListener('click', go);
      row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    const search = contentHost.querySelector('#cmpVisSearch');
    if (search && lastData && lastData.instituciones) {
      search.addEventListener('input', () => {
        ui.search = search.value;
        const body = contentHost.querySelector('#cmpVisInstBody');
        if (body) body.innerHTML = renderInstRows(lastData.instituciones);
      });
    }
  }

  function refresh() {
    if (closed) return;
    controlsHost.innerHTML = renderControls();
    bindControls();
    contentHost.innerHTML = '<div class="cmpVisLoading">⏳ Calculando comparativa…</div>';
    const token = ++renderToken;
    setTimeout(() => {
      if (closed || token !== renderToken) return;
      try {
        lastData = ui.tipo ? compute() : { usesVisitas: false };
        contentHost.innerHTML = renderContent(lastData);
        bindContent();
        const btnPdf = controlsHost.querySelector('#cmpVisPdf');
        if (btnPdf) btnPdf.disabled = !hasPdfData(lastData);
      } catch (err) {
        console.error('[comparativa-visitas] Error al calcular:', err);
        contentHost.innerHTML = `<div class="cmpVisNotice cmpVisError">No se pudo calcular la comparativa: ${esc(err && err.message ? err.message : 'error desconocido')}</div>`;
      }
    }, 0);
  }

  refresh();
  const closeBtn = overlay.querySelector('#cmpVisClose');
  if (closeBtn) closeBtn.focus();
}
