/**
 * scripts/tests/test-fichas-vacias.mjs
 * Detección y borrado de fichas guardadas sin datos ("Limpiar registro").
 * Las fichas en blanco salen de los recolectores reales de cada formulario, con un DOM mínimo
 * simulado y un Firestore falso en memoria (sin red). Datos inventados.
 * Uso: node scripts/tests/test-fichas-vacias.mjs
 */
import assert from 'node:assert/strict';

/* ------------------------------ DOM mínimo ------------------------------ */
const nada = () => {};
let ultimoOverlay = null;
let confirmaciones = [];
let toasts = [];

function elemento() {
  const hijos = new Map();
  const oyentes = {};
  let casillas = null;
  return {
    innerHTML: '', innerText: '', value: '', style: {}, dataset: {}, disabled: false, checked: false,
    set textContent(v) { this._texto = v; toasts.push(v); }, get textContent() { return this._texto || ''; },
    classList: { add: nada, remove: nada, toggle: nada, contains: () => false },
    querySelector(sel) { if (!hijos.has(sel)) hijos.set(sel, elemento()); return hijos.get(sel); },
    querySelectorAll(sel) {
      if (sel !== '.chkFichaVacia') return [];
      casillas ||= [...this.innerHTML.matchAll(/class="chkFichaVacia" value="([^"]*)"( checked)?/g)]
        .map(m => Object.assign(elemento(), { value: m[1], checked: !!m[2] }));
      return casillas;
    },
    addEventListener(tipo, fn) { oyentes[tipo] = fn; },
    disparar(tipo) { return oyentes[tipo]?.({ preventDefault: nada, target: this }); },
    removeEventListener: nada, setAttribute: nada, getAttribute: () => null,
    appendChild: nada, remove: nada, focus: nada, scrollIntoView: nada, insertBefore: nada
  };
}

const elToast = elemento();
let formGenerico = null;
globalThis.window = { addEventListener: nada, location: { href: 'http://prueba.test/' }, history: { replaceState: nada }, scrollTo: nada };
globalThis.document = {
  addEventListener: nada, removeEventListener: nada,
  getElementById: (id) => {
    if (id === 'toast') return elToast;
    if (id === 'f_institucion') return formGenerico ? { value: 'Colegio Inventado 01', classList: { add: nada } } : null;
    if (id === 'f_fecha') return formGenerico ? { value: '2026-05-10' } : null;
    return null;
  },
  createElement: () => (ultimoOverlay = elemento()),
  querySelector: () => null, querySelectorAll: () => [],
  body: elemento(), documentElement: elemento()
};
globalThis.confirm = (msg) => { confirmaciones.push(msg); return true; };

// La sincronización del directorio no aplica con el Firestore falso
console.warn = nada;

const BASE = '../../public/js/';
const { fichaSinDatos } = await import(BASE + 'features/reportes/fichas-vacias.js');
const { openModalLimpiarRegistros } = await import(BASE + 'ui/modales-limpieza.js');
const EBR = await import(BASE + 'ebr-gestion.js');
const JEC = await import(BASE + 'jec-monitoreo.js');
const JEC1 = await import(BASE + 'jec-1er-monitoreo.js');
const CEBE = await import(BASE + 'cebe-gestion.js');
const PRITE = await import(BASE + 'prite-gestion.js');
const { onSubmitRegistro } = await import(BASE + 'features/registrar/save.js');
const { cleanForFirestore } = await import(BASE + 'core/utils/clean.js');

let total = 0;
async function prueba(nombre, fn) {
  await fn();
  total++;
  console.log('✓ ' + nombre);
}

/* ------------------------------ fichas en blanco (recolectores reales) ------------------------------ */
const INST = 'Colegio Inventado 01';
const meta = (id) => ({ id, createdBy: 'u1', createdAt: 1000, updatedAt: 1000 });
const hostVacio = (campos = {}) => ({
  dataset: {},
  querySelector: (sel) => (sel in campos ? { value: campos[sel], focus: nada } : null),
  querySelectorAll: () => []
});

function blancoEbr(visita) {
  EBR.resetEbrFormState();
  const st = EBR.getEbrFormState();
  st.codigoLocal = '500001';
  st.red = '03';
  st.director.nombres = 'Directora Inventada';
  const host = hostVacio({ '#f_institucion': INST, '#f_fecha': '2026-05-10', '#f_visita': String(visita) });
  const data = EBR.collectEbrGestionFormData(host, { id: 'ft_gestion_ugel03_ebr', nombre: 'Gestión Escolar EBR' });
  return cleanForFirestore({ ...data, ...meta('ebr' + visita), colegioId: 'c01', responsable: 'Especialista Inventada' });
}

function blancoJec(visita) {
  JEC.resetJecFormState();
  JEC.jecFormState.colegioId = 'c01';
  const host = hostVacio({ '#f_institucion': INST, '#jec_cod_modular': '0000001', '#jec_rei': '03', '#jec_dir_nombre': 'Directora Inventada' });
  const data = JEC.collectJecFormData(host, { id: 'ft_msejec_2do', nombre: 'JEC' }, false, visita);
  return cleanForFirestore({ ...data, ...meta('jec' + visita) });
}

function blancoJec1er() {
  JEC1.resetJec1erFormState();
  const data = JEC1.collectJec1erFormData(hostVacio({ '#jec1_ie_nombre': INST, '#jec1_cod_modular': '0000001' }), { id: 'ft_msejec_2do', nombre: 'JEC' });
  delete data.docentes_monitoreo;
  return cleanForFirestore({ ...data, ...meta('jec1') });
}

async function blancoEspecial(guardar, ft, prefijo) {
  let doc = null;
  const db = { collection: () => ({ doc: (id) => ({ set: async (d) => { doc = { ...d, id: id || prefijo }; } }) }) };
  const form = hostVacio({ '#f_institucion': INST, [`#${prefijo}_responsable`]: 'Especialista Inventada', [`#${prefijo}_cod_local`]: '500001' });
  await guardar(form, ft, { colegios: [], submissions: [] }, db, { uid: 'u1' }, nada, false);
  assert.ok(doc, 'no se guardó la ficha ' + prefijo);
  return doc;
}

async function blancoGenerico() {
  let doc = null;
  const db = {
    collection: () => ({ doc: (id) => ({ id, set: async () => {} }) }),
    batch: () => ({ set: (ref, d) => { doc ||= { ...d, id: ref.id }; }, commit: async () => {} })
  };
  const ft = {
    id: 'ft_generica', nombre: 'Ficha genérica', tipoRespuesta: 'si_no',
    secciones: [{ nombre: 'S1', items: [{ id: 'g1', texto: 'Uno' }, { id: 'g2', texto: 'Dos' }] }],
    extras: [
      { id: 'e1', label: 'Nombre del Director', tipo: 'texto' },
      { id: 'e2', label: 'N° de docentes', tipo: 'numero' },
      { id: 'e3', label: 'Proyecto de innovación', tipo: 'texto' }
    ],
    tablas: [{ id: 't1', filas: [{ id: 'r1' }], columnas: [{ id: 'c1' }] }]
  };
  formGenerico = { dataset: {}, querySelector: (sel) => (sel.startsWith('[name="tbl_') ? { type: 'text', value: '' } : null), querySelectorAll: () => [] };
  const getEl = document.getElementById;
  document.getElementById = (id) => (id === 'regForm' ? formGenerico : getEl(id));
  await onSubmitRegistro({ preventDefault: nada, target: null }, ft, { colegios: [], submissions: [] }, db, { uid: 'u1' }, null);
  document.getElementById = getEl;
  formGenerico = null;
  assert.ok(doc, 'no se guardó la ficha genérica');
  return doc;
}

const blancos = {
  'EBR V1': blancoEbr(1),
  'EBR V2': blancoEbr(2),
  'EBR V3': blancoEbr(3),
  'JEC 1er': blancoJec1er(),
  'JEC 2do': blancoJec(2),
  'JEC 3er': blancoJec(3),
  CEBE: await blancoEspecial(CEBE.guardarFormularioCebe, { id: 'ft_gestion_cebe', nombre: 'CEBE' }, 'cebe'),
  PRITE: await blancoEspecial(PRITE.guardarFormularioPrite, { id: 'ft_prite_gestion', nombre: 'PRITE' }, 'prite'),
  'Genérica': await blancoGenerico()
};

for (const [tipo, doc] of Object.entries(blancos)) {
  await prueba(`${tipo}: en blanco = sin datos`, () => assert.equal(fichaSinDatos(doc), true));
}

/* ------------------------------ un solo dato => NO vacía ------------------------------ */
const conDato = (tipo, cambio) => {
  const doc = structuredClone(blancos[tipo]);
  cambio(doc);
  return doc;
};
// Cambios comunes a todos los tipos
const COMUNES = {
  'campo desconocido': d => { d.campoNuevo = 'algo'; },
  'campo desconocido anidado': d => { d.otro = { a: [{ b: 1 }] }; },
  'observación': d => { d.observaciones = 'Se conversó'; },
  'una respuesta': d => { d.respuestas[0].valor = 'logrado'; },
  'evidencia': d => { d.respuestas[0].evidencia = 'Acta'; },
  'logro': d => { d.logros = 'Avance'; },
  'compromiso': d => { d.compromisos = [{ texto: 'Entregar plan' }]; },
  'proyecto de innovación': d => { d.proyectosInnovacion = ['Huerto']; },
  'docente total 1': d => { d.docentes = { momento1: [{ nivel: 'Inicial', total: 1 }] }; },
  'celda de tabla': d => { d.tablasPersonal = { personal: { x: '1' } }; },
  'celda de tablasRespuestas': d => { d.tablasRespuestas = { t1: { r1: { c1: 'x' } } }; },
  'extra de docente': d => { d.extras = [{ label: 'DNI del Docente', value: '00000000' }]; },
  'extra de contenido': d => { d.extras = [{ label: 'Observaciones del director', value: 'ok' }]; },
  'pregunta Sí/No que menciona al director': d => { d.extras = [{ label: 'El director presentó el plan', tipo: 'si_no', value: 'No' }]; },
  'síntesis': d => { d.sintesis = [{ dimension: 'A', recomendaciones: 'Revisar' }]; },
  'puntaje': d => { d.puntaje = 1; },
  'ítems respondidos': d => { d.itemsRespondidos = 1; }
};

for (const tipo of Object.keys(blancos)) {
  await prueba(`${tipo}: con un solo dato ya no es vacía`, () => {
    for (const [nombre, cambio] of Object.entries(COMUNES)) {
      // La ficha genérica en blanco no trae entradas en `respuestas`
      const preparado = conDato(tipo, d => { if (!d.respuestas.length) d.respuestas = [{ id: 'g1' }]; cambio(d); });
      assert.equal(fichaSinDatos(preparado), false, `${tipo}: ${nombre}`);
    }
  });
}

await prueba('Valor 0 o false en una respuesta cuenta como respuesta', () => {
  for (const v of [0, false, '0']) {
    assert.equal(fichaSinDatos(conDato('CEBE', d => { d.respuestas[0].valor = v; })), false, String(v));
    assert.equal(fichaSinDatos(conDato('CEBE', d => { d.respuestasPorVisita.v2 = { x: v }; })), false, String(v));
  }
  assert.equal(fichaSinDatos({ respuestas: { i1: 0 } }), false);
  for (const clave of ['value', 'respuesta', 'puntos', 'aplica']) {
    assert.equal(fichaSinDatos({ respuestas: [{ id: 'a', [clave]: 0 }] }), false, clave);
  }
});

await prueba("JEC: 'no' por defecto solo se ignora con conteo_si = conteo_no = 0", () => {
  assert.equal(blancos['JEC 2do'].respuestas[0].valor, 'no');
  assert.equal(fichaSinDatos(conDato('JEC 2do', d => { d.conteo_no = 1; })), false);
  assert.equal(fichaSinDatos(conDato('JEC 2do', d => { d.conteo_si = 1; })), false);
  assert.equal(fichaSinDatos(conDato('JEC 2do', d => { delete d.conteo_si; delete d.conteo_no; })), false);
  assert.equal(fichaSinDatos(conDato('JEC 2do', d => { d.conteo_si = null; d.conteo_no = null; })), false);
  assert.equal(fichaSinDatos(conDato('JEC 2do', d => { d.items[0].hallazgos = 'x'; })), false);
});

await prueba('JEC 1er: condiciones, puntajes y secundaria técnica cuentan', () => {
  const cambios = [
    d => { d.respuestasCondiciones.c1.valor = 'NO'; },
    d => { d.respuestasObj.it_01.valor = 'NA'; },
    d => { d.respuestas[0].hallazgo = 'x'; },
    d => { d.secundariaTecnica = 'SI'; },
    d => { d.secciones = 3; },
    d => { d.coordinadoresTutoria = [{ nombres: 'Alguien Inventado' }]; }
  ];
  cambios.forEach((c, i) => assert.equal(fichaSinDatos(conDato('JEC 1er', c)), false, 'cambio ' + i));
  // Fuera de ese formato, `nivel` no se ignora
  assert.equal(fichaSinDatos(conDato('CEBE', d => { d.nivel = 'LOGRADO'; })), false);
});

await prueba('Entradas inválidas o sin evidencia de ser ficha', () => {
  [null, undefined, 'x', 5, [], {}, { institucion: INST, puntaje: 0 }].forEach(v => assert.equal(fichaSinDatos(v), false));
  assert.equal(fichaSinDatos({ respuestas: [], guardadoEn: new Date() }), false);
});

/* ------------------------------ flujo del modal ------------------------------ */
const HACE_DIAS = Date.now() - 5 * 86400000;
const ficha = (id, extra = {}) => ({
  id, fichaTypeNombre: 'Ficha inventada', institucion: 'IE ' + id, visita: 1,
  createdAt: HACE_DIAS, updatedAt: HACE_DIAS, respuestas: [], ...extra
});

function firestoreFalso(docs) {
  const datos = new Map(docs.map(d => [d.id, structuredClone(d)]));
  const borrados = [];
  return {
    datos, borrados,
    collection: () => ({ doc: (id) => ({ id }) }),
    batch: () => { throw new Error('el borrado de fichas vacías no usa lotes'); },
    runTransaction: async (fn) => fn({
      get: async ({ id }) => {
        if (id === 'falla') throw new Error('sin red (simulado)');
        return { exists: datos.has(id), data: () => datos.get(id) };
      },
      delete: ({ id }) => { datos.delete(id); borrados.push(id); }
    })
  };
}

function abrir(submissions, dbNs, extra = {}) {
  const state = { submissions: [...submissions], fichaTypes: [] };
  let completado = 0;
  // La vista filtrada solo trae la primera ficha: la pestaña debe revisar todo el sistema
  openModalLimpiarRegistros({
    statsList: [{ s: submissions[0], st: {} }], dbNs, state, onCompleted: () => completado++, ...extra
  });
  const overlay = ultimoOverlay;
  return {
    state, overlay,
    casillas: overlay.querySelectorAll('.chkFichaVacia'),
    boton: overlay.querySelector('#btnEjecutarLimpiezaVacias'),
    completado: () => completado
  };
}

const locales = [
  ficha('con-datos', { observaciones: 'x' }),
  ficha('vacia'),
  ficha('cambio-datos'),
  ficha('cambio-fecha'),
  ficha('ya-no-esta'),
  ficha('falla'),
  ficha('reciente', { createdAt: Date.now() - 3600000, updatedAt: Date.now() - 3600000 }),
  ficha('sin-fecha', { createdAt: undefined, updatedAt: undefined }),
  ficha('timestamp', { updatedAt: { seconds: Math.floor(HACE_DIAS / 1000), nanoseconds: 0 } })
];

await prueba('Modal: lista todo el sistema; recientes y sin fecha quedan desmarcadas', () => {
  const m = abrir(locales, firestoreFalso(locales));
  assert.match(m.overlay.innerHTML, /Fichas sin datos \(8\)/);
  assert.deepEqual(m.casillas.map(c => c.value).includes('con-datos'), false);
  assert.deepEqual(m.casillas.filter(c => !c.checked).map(c => c.value).sort(), ['reciente', 'sin-fecha']);
  assert.match(m.overlay.innerHTML, /Reciente<\/span>/);
  assert.match(m.boton.innerText, /Eliminar 6 ficha/);
  m.casillas.forEach(c => { c.checked = false; });
  m.casillas[0].disparar('change');
  assert.equal(m.boton.disabled, true);
});

await prueba('Modal: solo borra lo que en el servidor sigue vacío y sin cambios', async () => {
  const db = firestoreFalso(locales);
  db.datos.get('cambio-datos').observaciones = 'Ya la completaron';
  db.datos.get('cambio-fecha').updatedAt = Date.now();
  db.datos.delete('ya-no-esta');
  const m = abrir(locales, db);
  confirmaciones = []; toasts = [];
  const error = console.error;
  console.error = nada;
  await m.boton.disparar('click');
  console.error = error;
  assert.match(confirmaciones[0], /6 ficha\(s\).*no se puede deshacer/);
  assert.deepEqual(db.borrados.sort(), ['timestamp', 'vacia']);
  assert.deepEqual(m.state.submissions.map(s => s.id).sort(),
    ['cambio-datos', 'cambio-fecha', 'con-datos', 'falla', 'reciente', 'sin-fecha']);
  assert.equal(toasts.at(-1),
    '2 ficha(s) sin datos eliminada(s) · 1 ya no existían · 2 conservada(s) porque ahora tienen datos o cambiaron · 1 fallida(s).');
  assert.equal(m.completado(), 1);
});

await prueba('Modal: sin dbNs no borra nada', async () => {
  const m = abrir(locales, null);
  confirmaciones = []; toasts = [];
  await m.boton.disparar('click');
  assert.equal(confirmaciones.length, 0);
  assert.equal(m.state.submissions.length, locales.length);
  assert.match(toasts.at(-1), /no se eliminó ninguna ficha/);
});

await prueba('Modal: sin fichas vacías muestra el aviso amable', () => {
  const m = abrir([locales[0]], null);
  assert.match(m.overlay.innerHTML, /Fichas sin datos \(0\)/);
  assert.match(m.overlay.innerHTML, /No hay fichas sin datos/);
});

console.log(`\n${total} pruebas OK`);
process.exit(0);
