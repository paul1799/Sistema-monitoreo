/* =========================================================================
   core/utils/colegio-identidad.js — Identidad única de una I.E.
   UGEL 03 · Sistema de Monitoreo y Acompañamiento 2026

   Módulo puro (sin DOM ni Firestore). Una misma I.E. puede llegar con datos
   distintos entre fichas (con/sin colegioId, otro registro del padrón, código
   con ceros perdidos, "31" / "I.E. N° 31"); aquí se decide cuándo dos fichas
   pertenecen al mismo colegio. No va en el barril index.js.
   ========================================================================= */

import { normalizeText, normalizeInstName, normalizeReiNumber } from './text.js';

/** Código local / modular comparable: solo dígitos, con ceros a la izquierda hasta 6 */
export function normalizarCodigoIE(c) {
  const digitos = String(c === undefined || c === null ? '' : c).replace(/\D/g, '');
  if (digitos.replace(/^0+/, '').length < 4) return '';
  return digitos.length <= 6 ? digitos.padStart(6, '0') : digitos;
}

/** Nombre de I.E. sin los prefijos "IE" / "N°" ("I.E. N° 31" ≡ "31") */
export function nombreBaseIE(n) {
  return normalizeInstName(n)
    .replace(/^ie\s+/, '')
    .replace(/^n\s*\.?\s*[°º]?\s*(?=\d)/, '')
    .trim();
}

const compararIds = (a, b) => (String(a) < String(b) ? -1 : (String(a) > String(b) ? 1 : 0));

function reiDe(...valores) {
  for (const v of valores) {
    const n = normalizeReiNumber(v);
    if (n) return n;
  }
  return '';
}

const reiFicha = (s) => reiDe(s.red, s.rei, s.ie?.red);
const reiPadron = (c) => reiDe(c.rei, c.red);

function codigosFicha(s) {
  const lista = [s.ie?.codigoLocal, s.codigoLocal, s.codLocal, s.cod_local, s.codigoModular, s.codModular, s.cod_mod]
    .map(normalizarCodigoIE)
    .filter(Boolean);
  return Array.from(new Set(lista));
}

function codigosPadron(c) {
  return [c.codigoLocal, c.codigoModular].map(normalizarCodigoIE).filter(Boolean);
}

function agregar(mapa, clave, valor) {
  if (!mapa.has(clave)) mapa.set(clave, []);
  mapa.get(clave).push(valor);
}

/** Índices del padrón (se construyen una sola vez) */
function crearIndicePadron(colegios) {
  const byId = new Map(), byCode = new Map(), byName = new Map();
  const lista = (Array.isArray(colegios) ? colegios : [])
    .filter(c => c && c.id !== undefined && c.id !== null && c.id !== '')
    .slice()
    .sort((a, b) => compararIds(a.id, b.id));
  lista.forEach(c => {
    byId.set(String(c.id), c);
    new Set(codigosPadron(c)).forEach(cod => agregar(byCode, cod, c));
    const nombre = nombreBaseIE(c.ie);
    if (nombre) agregar(byName, nombre, c);
  });
  return { byId, byCode, byName, lista };
}

const esIndice = (x) => Boolean(x && !Array.isArray(x) && x.byId instanceof Map);

/** Primer registro del padrón que responde a alguno de los códigos de la ficha */
function buscarPorCodigo(s, codigos, idx) {
  const nombre = nombreBaseIE(s.institucion);
  const rei = reiFicha(s);
  for (const cod of codigos) {
    const candidatos = idx.byCode.get(cod);
    if (!candidatos) continue;
    return candidatos.find(c => nombre && nombreBaseIE(c.ie) === nombre)
      || candidatos.find(c => rei && reiPadron(c) === rei)
      || candidatos[0];
  }
  return null;
}

/** Registro del padrón con el mismo nombre, solo si hay un único candidato compatible en REI */
function buscarPorNombre(s, idx) {
  const nombre = nombreBaseIE(s.institucion);
  if (!nombre) return null;
  const rei = reiFicha(s);
  const candidatos = (idx.byName.get(nombre) || []).filter(c => {
    const reiC = reiPadron(c);
    return !rei || !reiC || rei === reiC;
  });
  return candidatos.length === 1 ? candidatos[0] : null;
}

/** Registro del padrón que corresponde a una ficha, o null si no se puede asegurar */
export function resolverColegioPadron(s, colegiosOIndice) {
  if (!s) return null;
  const idx = esIndice(colegiosOIndice) ? colegiosOIndice : crearIndicePadron(colegiosOIndice);
  const codigos = codigosFicha(s);
  const nombre = nombreBaseIE(s.institucion);

  // a) Vínculo directo, salvo que el nombre escrito apunte claramente a otro registro
  //    (se eligió un colegio de la lista y luego se reescribió el nombre)
  const directo = s.colegioId ? idx.byId.get(String(s.colegioId)) : null;
  if (directo) {
    const propios = codigosPadron(directo);
    const nombreDirecto = nombreBaseIE(directo.ie);
    const nombreDifiere = Boolean(nombre && nombreDirecto && nombre !== nombreDirecto);
    if (nombreDifiere) {
      const codigoDifiere = codigos.length > 0 && !codigos.some(c => propios.includes(c));
      const otro = (codigoDifiere && buscarPorCodigo(s, codigos, idx)) || buscarPorNombre(s, idx);
      if (otro) return otro;
    }
    return directo;
  }

  // b) Código local / modular
  const porCodigo = buscarPorCodigo(s, codigos, idx);
  if (porCodigo) return porCodigo;

  // c) Nombre
  return buscarPorNombre(s, idx);
}

/**
 * colegioId que debe guardarse en una ficha al registrarla o editarla.
 * null = el vínculo actual era de otro colegio y no se pudo resolver.
 */
export function vincularColegioFicha(ficha, colegioIdActual, colegios) {
  const idx = esIndice(colegios) ? colegios : crearIndicePadron(colegios);
  const f = ficha || {};
  const actual = colegioIdActual ? idx.byId.get(String(colegioIdActual)) : null;
  if (actual) {
    const nombre = nombreBaseIE(f.institucion);
    if (nombre && nombre === nombreBaseIE(actual.ie)) return actual.id;
    const porNombre = buscarPorNombre(f, idx);
    if (porNombre) return porNombre.id;
    const propios = codigosPadron(actual);
    if (codigosFicha(f).some(c => propios.includes(c))) return actual.id;
  }
  const resuelto = resolverColegioPadron({ ...f, colegioId: null }, idx);
  if (resuelto) return resuelto.id;
  return actual ? null : (colegioIdActual || null);
}

const esFichaGestion = (s) => normalizeText((s.fichaTypeId || '') + ' ' + (s.fichaTypeNombre || '')).includes('gestion');

function numeroVisita(s) {
  const directo = Number(s.visita) || Number(s.momento);
  if (directo) return directo;
  const respuestas = Array.isArray(s.respuestas) ? s.respuestas : [];
  if (respuestas.some(r => String(r?.id || '').startsWith('ge3_'))) return 3;
  if (respuestas.some(r => String(r?.id || '').startsWith('ge2_'))) return 2;
  return 1;
}

/**
 * Contexto de identidad de I.E. para un conjunto de fichas y el padrón.
 * @returns {{ clave: function, colegio: function, idCanonico: function }}
 */
export function crearIdentidadIE(submissions, colegios) {
  const idx = crearIndicePadron(colegios);
  const padre = new Map();
  const sinDatos = new WeakMap();
  let contadorSinDatos = 0;

  const find = (k) => {
    let raiz = k;
    while (padre.has(raiz) && padre.get(raiz) !== raiz) raiz = padre.get(raiz);
    let c = k;
    while (padre.has(c) && padre.get(c) !== raiz) { const n = padre.get(c); padre.set(c, raiz); c = n; }
    return raiz;
  };
  const agregarNodo = (k) => { if (!padre.has(k)) padre.set(k, k); };
  // La raíz es siempre la clave menor: el resultado no depende del orden de entrada
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra === rb) return ra;
    const [raiz, hijo] = ra < rb ? [ra, rb] : [rb, ra];
    padre.set(hijo, raiz);
    return raiz;
  };
  const nodoPadron = (c) => 'col_' + c.id;

  function nodoFicha(s) {
    const col = resolverColegioPadron(s, idx);
    if (col) return { nodo: nodoPadron(col), col };
    if (s.colegioId) return { nodo: 'col_' + s.colegioId, col: null };
    const nombre = normalizeInstName(s.institucion);
    if (nombre) return { nodo: nombre + '|' + normalizeText(s.ugel || 'UGEL 03'), col: null };
    if (s.id) return { nodo: 'sub_' + s.id, col: null };
    if (!sinDatos.has(s)) sinDatos.set(s, 'sub_?' + (++contadorSinDatos));
    return { nodo: sinDatos.get(s), col: null };
  }

  // Nodos del padrón y de las fichas
  idx.lista.forEach(c => agregarNodo(nodoPadron(c)));
  const fichas = (Array.isArray(submissions) ? submissions : [])
    .filter(s => s && typeof s === 'object')
    .map(s => {
      const info = { s, ...nodoFicha(s) };
      agregarNodo(info.nodo);
      return info;
    });

  // 1) Registros del padrón con el mismo código local
  const porCodigoLocal = new Map();
  idx.lista.forEach(c => {
    const cod = normalizarCodigoIE(c.codigoLocal);
    if (!cod) return;
    if (porCodigoLocal.has(cod)) union(porCodigoLocal.get(cod), nodoPadron(c));
    else porCodigoLocal.set(cod, nodoPadron(c));
  });

  // 2) Fichas sin padrón que comparten código
  const porCodigoFicha = new Map();
  fichas.filter(f => !f.col).forEach(f => {
    codigosFicha(f.s).forEach(cod => {
      if (porCodigoFicha.has(cod)) union(porCodigoFicha.get(cod), f.nodo);
      else porCodigoFicha.set(cod, f.nodo);
    });
  });

  const agrupar = () => {
    const grupos = new Map();
    const grupo = (nodo) => {
      const r = find(nodo);
      if (!grupos.has(r)) grupos.set(r, { padron: [], fichas: [] });
      return grupos.get(r);
    };
    idx.lista.forEach(c => grupo(nodoPadron(c)).padron.push(c));
    fichas.forEach(f => grupo(f.nodo).fichas.push(f));
    return grupos;
  };

  // 3) Registros homónimos del padrón en la misma REI (duplicados del padrón).
  //    Si ambos tienen ficha de gestión de la misma visita son dos colegios reales.
  let grupos = agrupar();
  const homonimos = new Map();
  idx.lista.forEach(c => {
    const nombre = nombreBaseIE(c.ie), rei = reiPadron(c);
    if (!nombre || !rei) return;
    const raiz = find(nodoPadron(c));
    if (!grupos.get(raiz).fichas.length) return;
    const k = nombre + '|' + rei;
    if (!homonimos.has(k)) homonimos.set(k, new Set());
    homonimos.get(k).add(raiz);
  });
  const visitasDe = (g) => new Set(g.fichas.filter(f => esFichaGestion(f.s)).map(f => numeroVisita(f.s)));
  const visitasGestion = new Map();
  grupos.forEach((g, raiz) => visitasGestion.set(raiz, visitasDe(g)));
  Array.from(homonimos.keys()).sort().forEach(k => {
    const raices = Array.from(homonimos.get(k));
    if (raices.length !== 2) return;
    const ra = find(raices[0]), rb = find(raices[1]);
    if (ra === rb) return;
    const va = visitasGestion.get(ra), vb = visitasGestion.get(rb);
    if (Array.from(va).some(v => vb.has(v))) return;
    visitasGestion.set(union(ra, rb), new Set([...va, ...vb]));
  });

  // 4) Fichas sin vínculo con el padrón: unir por nombre + REI si el candidato es único
  grupos = agrupar();
  const nombresDe = (g) => new Set([
    ...g.padron.map(c => nombreBaseIE(c.ie)),
    ...g.fichas.map(f => nombreBaseIE(f.s.institucion))
  ].filter(Boolean));
  const reisDe = (g) => {
    const delPadron = g.padron.map(reiPadron).filter(Boolean);
    return new Set(delPadron.length ? delPadron : g.fichas.map(f => reiFicha(f.s)).filter(Boolean));
  };
  const padronPorNombre = new Map();
  grupos.forEach((g, raiz) => {
    if (!g.padron.length) return;
    nombresDe(g).forEach(n => agregar(padronPorNombre, n, raiz));
  });
  const uniones = [];
  grupos.forEach((g, raiz) => {
    if (g.padron.length) return;
    const reis = Array.from(reisDe(g));
    const candidatos = new Set();
    nombresDe(g).forEach(n => (padronPorNombre.get(n) || []).forEach(r => {
      const reisCandidato = reisDe(grupos.get(r));
      if (!reisCandidato.size || reis.every(x => reisCandidato.has(x))) candidatos.add(r);
    }));
    let posibles = Array.from(candidatos);
    if (posibles.length > 1) {
      // Varios homónimos en el padrón: solo cuentan los que ya tienen fichas, y sin repetir visita
      posibles = posibles.filter(r => grupos.get(r).fichas.length);
      const visitas = visitasDe(g);
      if (posibles.length === 1 && Array.from(visitasDe(grupos.get(posibles[0]))).some(v => visitas.has(v))) posibles = [];
    }
    if (posibles.length === 1) uniones.push([posibles[0], raiz]);
  });
  uniones.forEach(([a, b]) => union(a, b));

  // Registro canónico de cada grupo: el de más fichas; en empate, el de menor id
  const fichasPorRegistro = new Map();
  fichas.forEach(f => {
    if (f.col) fichasPorRegistro.set(f.col, (fichasPorRegistro.get(f.col) || 0) + 1);
  });
  const canonico = new Map();
  idx.lista.forEach(c => { // lista ordenada por id
    const raiz = find(nodoPadron(c));
    const actual = canonico.get(raiz);
    if (!actual || (fichasPorRegistro.get(c) || 0) > (fichasPorRegistro.get(actual) || 0)) canonico.set(raiz, c);
  });

  const clave = (s) => (s && typeof s === 'object') ? find(nodoFicha(s).nodo) : '';

  return {
    clave,
    colegio: (s) => canonico.get(clave(s)) || null,
    idCanonico: (colegioId) => {
      if (!idx.byId.has(String(colegioId))) return colegioId;
      return canonico.get(find('col_' + colegioId)).id;
    }
  };
}
