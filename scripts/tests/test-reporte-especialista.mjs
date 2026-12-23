/**
 * scripts/tests/test-reporte-especialista.mjs
 * Reportes de Gestión Escolar con RED compartida entre especialistas y fichas repetidas.
 * Usa los módulos reales con un DOM mínimo simulado (sin red ni Firestore). Datos inventados.
 * Uso: node scripts/tests/test-reporte-especialista.mjs
 */
import assert from 'node:assert/strict';

/* ------------------------------ DOM mínimo ------------------------------ */
let pdfTextos = [];
const nada = () => {};

function elemento() {
  const hijos = new Map();
  return {
    innerHTML: '', textContent: '', value: '', style: {}, dataset: {},
    classList: { add: nada, remove: nada, toggle: nada, contains: () => false },
    querySelector(sel) { if (!hijos.has(sel)) hijos.set(sel, elemento()); return hijos.get(sel); },
    querySelectorAll: () => [],
    addEventListener: nada, removeEventListener: nada, setAttribute: nada, getAttribute: () => null,
    appendChild: nada, remove: nada, focus: nada, scrollIntoView: nada
  };
}
// El panel de Reportes: sin botones (no se prueban los eventos)
const host = Object.assign(elemento(), { querySelector: () => null });
let ultimoOverlay = null;

const docPdf = new Proxy({
  internal: {
    pageSize: { getWidth: () => 841.89, getHeight: () => 595.28 },
    getNumberOfPages: () => 1,
    getCurrentPageInfo: () => ({ pageNumber: 1 })
  },
  lastAutoTable: { finalY: 200 },
  getTextWidth: (t) => String(t || '').length * 5,
  splitTextToSize: (t) => [t],
  getFontList: () => ({}),
  text: (t) => { pdfTextos.push(Array.isArray(t) ? t.join(' ') : String(t)); },
  autoTable: (o) => { docPdf.lastAutoTable = { finalY: (o.startY || 100) + 50 }; }
}, { get: (obj, k) => (k in obj ? obj[k] : (k === 'then' ? undefined : nada)) });

globalThis.window = {
  addEventListener: nada,
  location: { href: 'http://prueba.test/' },
  history: { replaceState: nada },
  scrollTo: nada,
  jspdf: { jsPDF: function () { return docPdf; } }
};
globalThis.document = {
  addEventListener: nada, removeEventListener: nada,
  getElementById: (id) => (id === 'consHost' ? host : null),
  createElement: () => (ultimoOverlay = elemento()),
  querySelector: () => null, querySelectorAll: () => [],
  body: elemento(), documentElement: elemento()
};

const BASE = '../../public/js/';
const R = await import(BASE + 'features/reportes/index.js');
const C = await import(BASE + 'features/reportes/cobertura.js');
const { computeStats } = await import(BASE + 'ui/scoring.js?v=20261119_v14');
const { openComparativaVisitasModal } = await import(BASE + 'features/reportes/comparativa-visitas.js');
const { buildEvolucionFileName } = await import(BASE + 'features/reportes/evolucion-pdf.js');
const { openModalLimpiarRegistros } = await import(BASE + 'ui/modales-limpieza.js');
const { exportConsolidadoReportPdf } = await import(BASE + 'pdf-template.js');

let total = 0;
async function prueba(nombre, fn) {
  await fn();
  total++;
  console.log('✓ ' + nombre);
}

/* ------------------------------ datos de prueba ------------------------------ */
const FT = { id: 'ft_gestion_ugel03_ebr', nombre: 'Gestión Escolar EBR', activo: true };
const getFichaType = (id) => (id === FT.id ? FT : null);
const A = 'Ana Lucero Prueba Quispe';
const B = 'Bruno Ficticio Rojas';
const nn = (i) => String(i).padStart(2, '0');
const RESPUESTAS = [1, 2, 3].map(v => Array.from({ length: 5 }, (_, i) => ({ id: `ge${v}_${i + 1}`, valor: 'logrado' })));

// Por especialista: 2 con asignación en el padrón, 2 por responsables[].colegios, 2 solo por historial
function padron() {
  return Array.from({ length: 12 }, (_, i) => {
    const n = i + 1;
    const col = { id: 'c' + nn(n), ie: `Colegio Inventado ${nn(n)}`, rei: '03', modalidad: 'EBR', codigoLocal: String(500000 + n) };
    if (n === 1 || n === 2) col.responsableId = 'ra';
    if (n === 7 || n === 8) col.responsable = B;
    return col;
  });
}
const responsables = () => [
  { id: 'ra', nombresApellidos: A, red: '03', modalidad: 'EBR', colegios: ['c03', 'c04'] },
  { id: 'rb', nombresApellidos: B, red: '03', modalidad: 'EBR', colegios: ['c09', 'c10'] }
];

let secuencia = 0;
function ficha(n, visita, quien, extra = {}) {
  return {
    id: 'f' + (++secuencia), fichaTypeId: FT.id, fichaTypeNombre: FT.nombre, colegioId: 'c' + nn(n),
    institucion: `Colegio Inventado ${nn(n)}`, red: 'REI 03', ugel: 'UGEL 03', visita, fecha: `2026-0${visita + 3}-10`,
    createdAt: secuencia * 100000, responsable: quien, respuestas: RESPUESTAS[visita - 1], ...extra
  };
}
const vacia = (n, visita, quien) => ficha(n, visita, quien, { respuestas: RESPUESTAS[visita - 1].map(r => ({ ...r, valor: '' })), fecha: '2026-11-30' });
const idsA = [1, 2, 3, 4, 5, 6];
const completo = () => [1, 2, 3].flatMap(v =>
  Array.from({ length: 12 }, (_, i) => ficha(i + 1, v, i < 6 ? A : B)));

const estado = (submissions, colegios = padron()) => ({ colegios, responsables: responsables(), submissions, fichaTypes: [FT] });
const filtros = (extra = {}) => ({
  tipo: FT.id, visita: '1', estado: '', responsable: A, institucion: '', red: '03', ugel: '',
  distrito: '', tipoGestion: '', desde: '', hasta: '', excluirConvenio: false, ...extra
});

/** Ejecuta el panel real y lee sus tarjetas y pendientes */
function panel(state, extra = {}) {
  R.syncFiltersState(filtros(extra));
  host.innerHTML = '';
  R.renderConsBody(state, getFichaType, null, true, nada, null);
  const num = (clase) => Number(host.innerHTML.match(new RegExp(`card ${clase}"[\\s\\S]*?<div class="num"[^>]*>([^<]*)<`))[1]);
  const visita = Number(extra.visita || 1);
  return {
    total: num('card-navy'), ejecutadas: num('card-ok'), pendientes: num('card-warn'), fichas: num('card-blue'),
    lista: R.currentReportPendingItems.filter(p => p.visita === visita),
    html: host.innerHTML
  };
}
const filtrar = (state, extra = {}) =>
  R.aplicarFiltrosReporte(state.submissions, filtros(extra), state, getFichaType, null, true);

/* ------------------------------ pruebas ------------------------------ */
await prueba('coincideResponsable y esResponsableReal', () => {
  assert.ok(C.coincideResponsable(A, 'ana lucero'));
  assert.ok(C.coincideResponsable(A, 'Prueba Quispe Ana Lucero'));
  assert.ok(C.coincideResponsable('Ana Prueba', A));
  assert.ok(!C.coincideResponsable(B, A));
  assert.ok(!C.coincideResponsable('', A) && !C.coincideResponsable(A, ''));
  ['', '—', 'Por asignar (RED compartida)', '28', 'x@y.test'].forEach(n => assert.equal(C.esResponsableReal(n), false, n));
  assert.ok(C.esResponsableReal(A));
});

await prueba('Universo: asignación por padrón, por responsables[].colegios y por historial (RED compartida)', () => {
  const state = estado(completo());
  const { statsList } = filtrar(state, { visita: '2' });
  const u = R.obtenerUniversoColegios({ state, ft: FT, filters: filtros({ visita: '2' }), statsList, isAdmin: true });
  assert.deepEqual(u.colegios.map(c => c.id).sort(), idsA.map(n => 'c' + nn(n)));
  // Sin ninguna ficha en la vista, las tres vías siguen resolviendo
  const u2 = R.obtenerUniversoColegios({ state, ft: FT, filters: filtros(), statsList: [], isAdmin: true });
  assert.deepEqual(u2.colegios.map(c => c.id).sort(), idsA.map(n => 'c' + nn(n)));
  assert.equal(u2.nombres.get('c05'), A);
});

for (const v of ['1', '2', '3']) {
  await prueba(`V${v}: especialista completo = 6 de 6, 100%, sin pendientes`, () => {
    const p = panel(estado(completo()), { visita: v });
    assert.deepEqual([p.total, p.ejecutadas, p.pendientes, p.fichas, p.lista.length], [6, 6, 0, 6, 0]);
    assert.match(p.html, /\(100%\)/);
  });

  await prueba(`V${v}: falta una IE = 5 de 6 y 1 pendiente a su nombre`, () => {
    // c02 está asignada en el padrón; c05 solo por historial (conserva fichas de otras visitas)
    for (const falta of [2, 5]) {
      const subs = completo().filter(s => !(s.colegioId === 'c' + nn(falta) && s.visita === Number(v)));
      const p = panel(estado(subs), { visita: v });
      assert.deepEqual([p.total, p.ejecutadas, p.pendientes], [6, 5, 1], 'falta c' + nn(falta));
      assert.deepEqual(p.lista.map(x => [x.colId, x.responsable]), [['c' + nn(falta), A]]);
    }
  });

  await prueba(`V${v}: una ficha en colegio del otro especialista no tapa la pendiente`, () => {
    const subs = completo().filter(s => !(s.colegioId === 'c02' && s.visita === Number(v)));
    subs.push(ficha(7, Number(v), A));
    const p = panel(estado(subs), { visita: v });
    assert.deepEqual([p.total, p.ejecutadas, p.pendientes], [7, 6, 1]);
    assert.deepEqual(p.lista.map(x => x.colId), ['c02']);
  });
}

await prueba('Sin responsable: 12 IE y todo ejecutado', () => {
  const p = panel(estado(completo()), { responsable: '' });
  assert.deepEqual([p.total, p.ejecutadas, p.pendientes, p.fichas], [12, 12, 0, 12]);
});

await prueba('computeStats: ficha EBR en blanco = 0% y dimensiones sin dato', () => {
  const st = computeStats(vacia(1, 1, A), FT);
  assert.equal(st.pct, 0);
  assert.ok(st.secciones.length > 0 && st.secciones.every(s => s.pct === null || s.pct === undefined));
});

await prueba('1 ficha buena + 2 vacías más recientes: se cuenta la buena', () => {
  const base = completo();
  const limpio = filtrar(estado(base));
  const buena = base.find(s => s.colegioId === 'c01' && s.visita === 1);
  const state = estado([...base, vacia(1, 1, A), vacia(1, 1, A)]);
  const res = filtrar(state);
  assert.equal(res.statsList.length, 6);
  assert.equal(res.subs.length, 6);
  assert.ok(res.subs.includes(buena));
  assert.equal(res.repetidas.length, 2);
  assert.equal(res.avgPct, limpio.avgPct);
  assert.deepEqual(res.dist, limpio.dist);
  const p = panel(state);
  assert.deepEqual([p.total, p.ejecutadas, p.fichas], [6, 6, 6]);
  assert.match(p.html, /2 fichas repetidas no se cuentan/);
  assert.match(p.html, /Limpiar registro/);
});

await prueba('Dos fichas con respuestas: queda la más reciente, nunca por puntaje', () => {
  const vieja = ficha(1, 1, A, { fecha: '2026-04-01' });
  const nueva = ficha(1, 1, A, { fecha: '2026-04-20', respuestas: RESPUESTAS[0].map(r => ({ ...r, valor: 'inicio' })) });
  const res = filtrar(estado([vieja, nueva]));
  assert.deepEqual(res.subs.map(s => s.id), [nueva.id]);
});

await prueba('Las fichas docentes de la misma IE y visita no se depuran', () => {
  const ftDoc = { id: 'ft_rubricas_aula', nombre: 'Monitoreo a Docentes (EBR-EBA)', activo: true };
  const doc = () => ficha(1, 1, A, { fichaTypeId: ftDoc.id, fichaTypeNombre: ftDoc.nombre });
  const subs = [doc(), doc()];
  const res = R.aplicarFiltrosReporte(subs, filtros({ tipo: ftDoc.id }), estado(subs), () => ftDoc, null, true);
  assert.equal(res.statsList.length, 2);
  assert.equal(res.repetidas.length, 0);
});

await prueba('IE sin especialista ni ficha: se informa y no suma', () => {
  const state = estado(completo().filter(s => s.colegioId !== 'c06' && s.colegioId !== 'c12'));
  const u = R.obtenerUniversoColegios({ state, ft: FT, filters: filtros(), statsList: filtrar(state).statsList, isAdmin: true });
  assert.deepEqual([...u.sinAsignarIds].sort(), ['c06', 'c12']);
  const p = panel(state);
  assert.deepEqual([p.total, p.ejecutadas], [5, 5]);
  assert.match(p.html, /2 IE de este ámbito no tienen especialista asignado ni ficha/);
});

await prueba('PDF: mismas tarjetas que el panel y avisos en el texto', async () => {
  const subs = completo().filter(s => !(s.colegioId === 'c02' && s.visita === 1));
  subs.push(vacia(1, 1, A));
  const state = estado(subs);
  const { statsList, repetidas } = filtrar(state);
  const u = R.obtenerUniversoColegios({ state, ft: FT, filters: filtros(), statsList, isAdmin: true });
  const notasReporte = R.construirNotasReporte({ state, ft: FT, repetidas, universo: u });
  pdfTextos = [];
  await exportConsolidadoReportPdf(statsList, FT, filtros(), false, {
    state, colegios: state.colegios, colegiosUniverso: u.colegios, porEspecialista: u.porEspecialista, notasReporte
  });
  const antes = (etiqueta) => pdfTextos[pdfTextos.indexOf(etiqueta) - 1];
  assert.equal(antes('TOTAL IES EBR'), '6');
  assert.equal(antes('IES EJECUTADAS'), '5 (83%)');
  assert.equal(antes('IES PENDIENTES'), '1');
  assert.equal(antes('FICHAS REGISTRADAS'), '5');
  assert.ok(pdfTextos.some(t => t.includes('1 ficha repetida no se cuenta')));
});

await prueba('Evolución: aplica los filtros de Reportes y solo trae las IE del especialista', async () => {
  const state = estado(completo());
  const llamadas = [];
  openComparativaVisitasModal({
    state, getFichaType, isAdmin: true, fichaTypeId: FT.id, red: '03',
    extraFilters: { excluirConvenio: false, responsable: A, estado: '', institucion: '', desde: '2026-01-01' },
    deps: {
      aplicarFiltrosReporte: (...args) => {
        const res = R.aplicarFiltrosReporte(...args);
        llamadas.push({ f: args[1], ids: res.statsList.map(x => x.s.colegioId) });
        return res;
      },
      getEnrichedFichaType: R.getEnrichedFichaType,
      isFichaDocenteReporte: R.isFichaDocenteReporte,
      getSubmissionStatusClean: R.getSubmissionStatusClean
    }
  });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(llamadas.length, 3);
  llamadas.forEach(l => {
    assert.equal(l.f.responsable, A);
    assert.equal(l.f.desde, '2026-01-01');
    assert.deepEqual(l.ids.sort(), idsA.map(n => 'c' + nn(n)));
  });
  const contenido = ultimoOverlay.querySelector('#cmpVisContent').innerHTML;
  assert.match(contenido, /Filtros aplicados: Responsable: Ana Lucero Prueba Quispe · Período: 2026-01-01 a fin/);
  assert.match(contenido, /\(6 I\.E\.\)/);
  assert.match(buildEvolucionFileName('Gestión Escolar EBR', '03', A), /^EVOLUCION_GESTION_ESCOLAR_EBR_REI_03_ANA_LUCERO_PRUEBA_QUISPE_\d{4}-\d{2}-\d{2}\.pdf$/);
});

await prueba('Limpiar registro: con claveIE nunca gana la ficha vacía', () => {
  const buena = ficha(1, 1, A);
  const nuevaVacia = { ...vacia(1, 1, A), createdAt: 999999999 };
  const state = estado([buena, nuevaVacia]);
  const ident = C.obtenerIdentidadIE(state.submissions, state.colegios);
  openModalLimpiarRegistros({
    statsList: state.submissions.map(s => ({ s, st: computeStats(s, FT) })),
    ft: FT, state, claveIE: (s) => ident.clave(s)
  });
  assert.match(ultimoOverlay.innerHTML, /el registro con respuestas/);
  assert.match(ultimoOverlay.innerHTML, /Conserva: 10\/04\/2026/);
});

console.log(`\n${total} pruebas OK`);
