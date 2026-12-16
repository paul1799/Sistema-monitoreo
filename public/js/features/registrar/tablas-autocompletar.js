/**
 * features/registrar/tablas-autocompletar.js
 * Autocompletado opt-in de tablas especializadas en el formulario de Registrar.
 * Solo actúa sobre tablas que declaran `autocompletar` en su plantilla:
 *   - 'directivos_colegio'  → Director(a) / Subdirector(a) activos del colegio seleccionado
 *   - 'especialista_sesion' → Datos del especialista que ha iniciado sesión
 * Nunca sobrescribe lo que el usuario escribió a mano: solo llena celdas vacías
 * o celdas cuyo valor actual es el que este módulo autocompletó antes (data-autofill).
 */

import { getConfigFilasDinamicas, esIdFilaDinamica, resolverFilasTabla } from '../../domain/fichas/tablas-dinamicas.js';

const PARTICULAS = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y', 'SAN', 'SANTA', 'VDA', 'VDA.', 'VIUDA']);

function limpiar(txt) {
  return String(txt || '').replace(/\s+/g, ' ').trim();
}

function norm(txt) {
  return String(txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Agrupa tokens para que partículas ("DE LA CRUZ", "DEL CARMEN") queden unidas a la palabra siguiente. */
function agruparPalabras(txt) {
  const tokens = limpiar(txt).split(' ').filter(Boolean);
  const grupos = [];
  let pendiente = [];
  tokens.forEach(t => {
    pendiente.push(t);
    if (!PARTICULAS.has(t.toUpperCase())) {
      grupos.push(pendiente.join(' '));
      pendiente = [];
    }
  });
  if (pendiente.length) {
    if (grupos.length) grupos[grupos.length - 1] += ' ' + pendiente.join(' ');
    else grupos.push(pendiente.join(' '));
  }
  return grupos;
}

/**
 * Directorio de directivos: el campo es `apellidosNombres` (orden APELLIDOS + NOMBRES).
 * - Con coma: antes de la coma = apellidos, después = nombres.
 * - Sin coma: los 2 primeros grupos = apellidos, el resto = nombres
 *   (2 grupos → 1º apellido / 2º nombre; 1 grupo → todo a apellidos).
 */
export function splitApellidosNombres(full) {
  const txt = limpiar(full);
  if (!txt) return { nombres: '', apellidos: '' };
  if (txt.includes(',')) {
    const i = txt.indexOf(',');
    return { apellidos: limpiar(txt.slice(0, i)), nombres: limpiar(txt.slice(i + 1)) };
  }
  const g = agruparPalabras(txt);
  if (g.length === 1) return { apellidos: g[0], nombres: '' };
  if (g.length === 2) return { apellidos: g[0], nombres: g[1] };
  return { apellidos: g.slice(0, 2).join(' '), nombres: g.slice(2).join(' ') };
}

/**
 * Responsables / especialistas: el campo es `nombresApellidos` (orden NOMBRES + APELLIDOS).
 * - Con coma: antes de la coma = apellidos, después = nombres (formato "APELLIDOS, NOMBRES").
 * - Sin coma: los 2 últimos grupos = apellidos, el resto = nombres
 *   (2 grupos → 1º nombre / 2º apellido; 1 grupo → todo a nombres).
 */
export function splitNombresApellidos(full) {
  const txt = limpiar(full);
  if (!txt) return { nombres: '', apellidos: '' };
  if (txt.includes(',')) {
    const i = txt.indexOf(',');
    return { apellidos: limpiar(txt.slice(0, i)), nombres: limpiar(txt.slice(i + 1)) };
  }
  const g = agruparPalabras(txt);
  if (g.length === 1) return { nombres: g[0], apellidos: '' };
  if (g.length === 2) return { nombres: g[0], apellidos: g[1] };
  return { nombres: g.slice(0, -2).join(' '), apellidos: g.slice(-2).join(' ') };
}

/** Deduce qué dato corresponde a una columna (por `campo`, id o nombre). */
export function campoDeColumna(col) {
  if (col && col.campo) return col.campo;
  const t = norm((col && col.id) + ' ' + (col && col.nombre));
  if (t.includes('apellido')) return 'apellidos';
  if (t.includes('nombre')) return 'nombres';
  if (t.includes('correo') || t.includes('email')) return 'correo';
  if (t.includes('celular') || t.includes('c_cel')) return 'celular';
  if (t.includes('telefono') || t.includes('c_tel')) return 'telefono';
  if (t.includes('documento') || t.includes('dni') || t.includes('c_doc')) return 'dni';
  if (t.includes('cargo')) return 'cargo';
  return null;
}

/** Datos del especialista que inició sesión (responsables por correo; respaldo: perfil del usuario). */
export function resolverEspecialistaSesion(state, currentUser) {
  const win = typeof window !== 'undefined' ? window : {};
  const roleDoc = (state && state.currentUserRoleDoc) || (win.state && win.state.currentUserRoleDoc) || null;
  const user = currentUser || win.currentUser || null;
  const email = norm((user && user.email) || (roleDoc && roleDoc.email) || '');
  const resp = email
    ? ((state && state.responsables) || []).find(r => norm(r.correo || r.email) === email)
    : null;
  const nombreCompleto = limpiar((resp && (resp.nombresApellidos || resp.especialista)) || (roleDoc && roleDoc.nombre) || (user && user.displayName) || '');
  if (!nombreCompleto && !resp) return null;
  const partes = splitNombresApellidos(nombreCompleto);
  const cel = limpiar((resp && resp.celular) || (roleDoc && (roleDoc.celular || roleDoc.telefono)) || '');
  return {
    nombres: partes.nombres,
    apellidos: partes.apellidos,
    dni: limpiar((resp && resp.dni) || (roleDoc && roleDoc.dni) || ''),
    celular: cel,
    telefono: cel,
    correo: limpiar((resp && resp.correo) || (user && user.email) || (roleDoc && roleDoc.email) || '')
  };
}

function datosDirectivo(d) {
  if (!d) return null;
  const partes = splitApellidosNombres(d.apellidosNombres || d.nombre || '');
  const tel = limpiar(d.telefono || d.celular || '');
  return {
    nombres: partes.nombres,
    apellidos: partes.apellidos,
    dni: limpiar(d.dni || ''),
    telefono: tel,
    celular: tel,
    correo: limpiar(d.correo || '')
  };
}

/**
 * Asigna una celda de tabla respetando lo escrito a mano.
 * Un valor vacío solo limpia celdas que fueron autocompletadas (p. ej. al cambiar de colegio).
 */
function asignarCelda(root, tblId, filaId, colId, valor, forzar = false) {
  if (!root) return;
  const inp = root.querySelector(
    '[data-tabla-id="' + tblId + '"][data-fila-id="' + filaId + '"][data-col-id="' + colId + '"]'
  );
  if (!inp || inp.type === 'checkbox' || inp.type === 'radio') return;
  const actual = String(inp.value || '');
  const fueAutocompletada = inp.dataset.autofill === '1' && actual === (inp.dataset.autofillValue || '');
  if (!forzar && actual.trim() !== '' && !fueAutocompletada) return;
  const nuevo = String(valor || '');
  if (!forzar && !nuevo && !fueAutocompletada) return;
  if (actual === nuevo) return;
  inp.value = nuevo;
  if (nuevo) {
    inp.dataset.autofill = '1';
    inp.dataset.autofillValue = nuevo;
  } else {
    delete inp.dataset.autofill;
    delete inp.dataset.autofillValue;
  }
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
}

function llenarFila(root, tbl, ti, fila, fi, datos, forzar = false) {
  const tblId = tbl.id || ti;
  const fId = fila.id || ('f_' + fi);
  (tbl.columnas || []).forEach((col, ci) => {
    const campo = campoDeColumna(col);
    if (!campo) return;
    asignarCelda(root, tblId, fId, col.id || ('c_' + ci), datos ? (datos[campo] || '') : '', forzar);
  });
}

/** Filas dinámicas presentes en el formulario para una tabla (orden del DOM). */
export function filasDinamicasDom(root, tblId) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return Array.from(root.querySelectorAll('tr[data-fila-dinamica="1"][data-tabla-id="' + tblId + '"]'));
}

/** Fila cuyas celdas están vacías o conservan el valor autocompletado (nada escrito a mano). */
function filaDomAutocompletable(tr) {
  if (!tr || typeof tr.querySelectorAll !== 'function') return false;
  return Array.from(tr.querySelectorAll('input, textarea')).every(el => {
    const v = String(el.value || '');
    return !v.trim() || (el.dataset.autofill === '1' && v === (el.dataset.autofillValue || ''));
  });
}

function filaDomVacia(tr) {
  if (!tr || typeof tr.querySelectorAll !== 'function') return true;
  return Array.from(tr.querySelectorAll('input, textarea')).every(el => !String(el.value || '').trim());
}

/**
 * Filas a guardar de una tabla: para tablas con `filasDinamicas`, las filas fijas
 * más las filas dinámicas presentes en el formulario; para el resto, `baseFilas` sin cambios.
 */
export function filasTablaParaGuardar(root, tbl, tblId, baseFilas) {
  if (!getConfigFilasDinamicas(tbl)) return baseFilas;
  const datos = {};
  filasDinamicasDom(root, tblId).forEach(tr => { if (tr.dataset && tr.dataset.filaId) datos[tr.dataset.filaId] = {}; });
  return resolverFilasTabla(tbl, baseFilas, datos);
}

/**
 * Directivos del colegio seleccionado → tablas con autocompletar === 'directivos_colegio'.
 * opts (solo para tablas con `filasDinamicas`):
 *   asegurarFilasDinamicas(tbl, ti, n) → crea filas hasta n y devuelve las filas dinámicas (tr) actuales
 *   quitarFilaDinamica(tr)             → quita una fila creada por autocompletado que quedó vacía
 */
export function autocompletarTablasDirectivos(root, ft, directivos, opts = {}) {
  if (!root || !ft || !Array.isArray(ft.tablas)) return;
  const dir = datosDirectivo(directivos && directivos.director);
  const subs = ((directivos && directivos.subdirectores) || []).map(datosDirectivo);
  ft.tablas.forEach((tbl, ti) => {
    if (!tbl || tbl.autocompletar !== 'directivos_colegio' || tbl.selector) return;
    const cfg = getConfigFilasDinamicas(tbl);
    if (cfg && typeof opts.asegurarFilasDinamicas === 'function') {
      (tbl.filas || []).forEach((fila, fi) => {
        if (esIdFilaDinamica(cfg, fila.id)) return;
        llenarFila(root, tbl, ti, fila, fi, dir);
      });
      // Las filas con datos escritos a mano se respetan y no cuentan como disponibles.
      const tblId = tbl.id || ti;
      const manuales = filasDinamicasDom(root, tblId).filter(tr => !filaDomAutocompletable(tr)).length;
      const objetivo = Math.min(subs.length, Math.max(0, cfg.max - manuales));
      const trs = (opts.asegurarFilasDinamicas(tbl, ti, manuales + objetivo) || []).filter(filaDomAutocompletable);
      trs.forEach((tr, i) => llenarFila(root, tbl, ti, { id: tr.dataset.filaId }, i, subs[i] || null));
      if (typeof opts.quitarFilaDinamica === 'function') {
        trs.forEach((tr, i) => {
          if (i >= objetivo && tr.dataset.autofillRow === '1' && filaDomVacia(tr)) opts.quitarFilaDinamica(tr);
        });
      }
      return;
    }
    let subIdx = 0;
    (tbl.filas || []).forEach((fila, fi) => {
      const t = norm((fila.id || '') + ' ' + (fila.etiqueta || ''));
      const esSub = t.includes('sub');
      const datos = esSub ? (subs[subIdx++] || null) : dir;
      llenarFila(root, tbl, ti, fila, fi, datos);
    });
  });
}

/** Especialista en sesión → tablas con autocompletar === 'especialista_sesion' (solo celdas vacías). */
export function autocompletarTablasEspecialista(root, ft, state, currentUser) {
  if (!root || !ft || !Array.isArray(ft.tablas)) return;
  if (!ft.tablas.some(t => t && t.autocompletar === 'especialista_sesion')) return;
  const datos = resolverEspecialistaSesion(state, currentUser);
  if (!datos) return;
  ft.tablas.forEach((tbl, ti) => {
    if (!tbl || tbl.autocompletar !== 'especialista_sesion') return;
    (tbl.filas || []).forEach((fila, fi) => llenarFila(root, tbl, ti, fila, fi, datos));
  });
}

/* ==========================================================================
   Selectores (opt-in `selector` en la tabla): lista desplegable que llena la
   primera fila de la tabla con la persona elegida.
   - autocompletar 'directivos_colegio'      → Director(a) o Subdirector(a) activos del colegio
   - autocompletar 'especialista_responsable' → responsable de la IE por defecto; cualquier otro especialista
   ========================================================================== */

export const CARGO_DIRECTOR = 'Director(a) (D)';
export const CARGO_SUBDIRECTOR = 'Subdirector(a) (SD)';
const VALOR_MANUAL = '__manual';

function selectorDeTabla(root, tblId) {
  return root && typeof root.querySelector === 'function'
    ? root.querySelector('select[data-selector-tabla="' + tblId + '"]')
    : null;
}

function hintDeTabla(root, tblId) {
  return root && typeof root.querySelector === 'function'
    ? root.querySelector('[data-selector-hint="' + tblId + '"]')
    : null;
}

function escHtml(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Pinta las opciones del select y guarda en el elemento el mapa valor → datos. */
function pintarOpciones(sel, placeholder, grupos, extra = []) {
  const mapa = new Map();
  let html = '<option value="">' + escHtml(placeholder || '— Seleccione —') + '</option>';
  grupos.forEach(g => {
    if (!g.opciones.length) return;
    if (g.label) html += '<optgroup label="' + escHtml(g.label) + '">';
    g.opciones.forEach(o => {
      mapa.set(o.valor, o.datos);
      html += '<option value="' + escHtml(o.valor) + '" data-nombre="' + escHtml(o.nombre || '') + '">' + escHtml(o.texto) + '</option>';
    });
    if (g.label) html += '</optgroup>';
  });
  extra.forEach(o => { html += '<option value="' + escHtml(o.valor) + '">' + escHtml(o.texto) + '</option>'; });
  sel.innerHTML = html;
  sel._datosSelector = mapa;
  return mapa;
}

/** Busca la opción cuyos datos coinciden con lo que ya está escrito en la fila (modo edición). */
function valorQueCoincide(root, tbl, ti, mapa) {
  const tblId = tbl.id || ti;
  const fila = (tbl.filas || [])[0];
  if (!fila) return '';
  const leer = (campo) => {
    const col = (tbl.columnas || []).find(c => campoDeColumna(c) === campo);
    if (!col) return '';
    const el = root.querySelector('[data-tabla-id="' + tblId + '"][data-fila-id="' + (fila.id || 'f_0') + '"][data-col-id="' + col.id + '"]');
    return el ? norm(el.value) : '';
  };
  const dni = leer('dni');
  const nom = leer('nombres');
  const ape = leer('apellidos');
  for (const [valor, d] of mapa.entries()) {
    if (!d) continue;
    if (dni && norm(d.dni) === dni) return valor;
    if (nom && ape && norm(d.nombres) === nom && norm(d.apellidos) === ape) return valor;
  }
  return '';
}

export function opcionesDirectivos(directivos) {
  const out = [];
  const dir = directivos && directivos.director;
  if (dir) {
    const d = datosDirectivo(dir);
    out.push({ valor: 'dir', texto: 'Director(a): ' + limpiar(dir.apellidosNombres || dir.nombre), nombre: limpiar(dir.apellidosNombres || dir.nombre), datos: { ...d, cargo: CARGO_DIRECTOR } });
  }
  ((directivos && directivos.subdirectores) || []).forEach((sd, i) => {
    const d = datosDirectivo(sd);
    if (!d) return;
    out.push({ valor: 'sub_' + i, texto: 'Subdirector(a): ' + limpiar(sd.apellidosNombres || sd.nombre), nombre: limpiar(sd.apellidosNombres || sd.nombre), datos: { ...d, cargo: CARGO_SUBDIRECTOR } });
  });
  return out;
}

/**
 * Llena la lista de directivos del colegio. Si hay uno solo, lo preselecciona y llena la fila.
 * soloOpciones: no llena nada; solo marca la opción que coincide con lo ya cargado (edición).
 */
export function prepararSelectorDirectivos(root, ft, directivos, { soloOpciones = false } = {}) {
  if (!root || !ft || !Array.isArray(ft.tablas)) return;
  ft.tablas.forEach((tbl, ti) => {
    if (!tbl || tbl.autocompletar !== 'directivos_colegio' || !tbl.selector) return;
    const tblId = tbl.id || ti;
    const sel = selectorDeTabla(root, tblId);
    if (!sel) return;
    const ops = opcionesDirectivos(directivos);
    const mapa = pintarOpciones(sel, tbl.selector.placeholder, [{ label: '', opciones: ops }], [{ valor: VALOR_MANUAL, texto: 'Otro / ingresar manualmente' }]);
    const hint = hintDeTabla(root, tblId);
    if (hint) {
      hint.textContent = ops.length
        ? ops.length + ' directivo(s) activo(s) en el padrón de la IE.'
        : 'La IE no tiene directivos activos en el padrón: complete los datos manualmente.';
    }
    const fila = (tbl.filas || [])[0];
    if (soloOpciones) {
      sel.value = valorQueCoincide(root, tbl, ti, mapa);
      return;
    }
    delete sel.dataset.manual;
    if (ops.length === 1) {
      sel.value = ops[0].valor;
      if (fila) llenarFila(root, tbl, ti, fila, 0, ops[0].datos);
    } else {
      sel.value = '';
      if (fila) llenarFila(root, tbl, ti, fila, 0, null);
    }
  });
}

function datosResponsable(r) {
  if (!r) return null;
  const nombreCompleto = limpiar(r.nombresApellidos || r.especialista || '');
  const partes = splitNombresApellidos(nombreCompleto);
  const cel = limpiar(r.celular || r.telefono || '');
  return {
    nombres: partes.nombres,
    apellidos: partes.apellidos,
    dni: limpiar(r.dni || ''),
    celular: cel,
    telefono: cel,
    correo: limpiar(r.correo || ''),
    nombreCompleto
  };
}

function claveResponsable(r, idx) {
  return 'resp_' + String(r.id || r.correo || idx);
}

/**
 * Lista de especialistas: el responsable de la IE primero y luego todos los demás.
 * Por defecto selecciona al responsable de la IE; si no hay, al usuario en sesión.
 * Si el usuario ya eligió a mano otro especialista, se respeta su elección al cambiar de IE.
 */
export function prepararSelectorEspecialistas(root, ft, state, currentUser, { responsableIE = null, soloOpciones = false } = {}) {
  if (!root || !ft || !Array.isArray(ft.tablas)) return;
  ft.tablas.forEach((tbl, ti) => {
    if (!tbl || tbl.autocompletar !== 'especialista_responsable') return;
    const tblId = tbl.id || ti;
    const fila = (tbl.filas || [])[0];
    const sel = tbl.selector ? selectorDeTabla(root, tblId) : null;
    const todos = ((state && state.responsables) || []).filter(r => r && limpiar(r.nombresApellidos || r.especialista));
    const vistos = new Set();
    const lista = [];
    todos.forEach((r, idx) => {
      const k = norm(r.nombresApellidos || r.especialista);
      if (vistos.has(k)) return;
      vistos.add(k);
      lista.push({ r, valor: claveResponsable(r, idx) });
    });
    lista.sort((a, b) => norm(a.r.nombresApellidos || a.r.especialista).localeCompare(norm(b.r.nombresApellidos || b.r.especialista)));
    const nomIE = responsableIE ? norm(responsableIE.nombresApellidos || responsableIE.especialista) : '';
    const deIE = nomIE ? lista.filter(x => norm(x.r.nombresApellidos || x.r.especialista) === nomIE) : [];
    const otros = lista.filter(x => !deIE.includes(x));
    const aOpcion = (x) => ({
      valor: x.valor,
      texto: limpiar(x.r.nombresApellidos || x.r.especialista) + (x.r.red ? ' — RED ' + limpiar(x.r.red).replace(/^red\s*/i, '') : ''),
      nombre: limpiar(x.r.nombresApellidos || x.r.especialista),
      datos: datosResponsable(x.r)
    });

    const sesion = resolverEspecialistaSesion(state, currentUser);
    const win = typeof window !== 'undefined' ? window : {};
    const user = currentUser || win.currentUser || null;
    const roleDoc = (state && state.currentUserRoleDoc) || null;
    const email = norm((user && user.email) || (roleDoc && roleDoc.email) || '');
    const deSesion = email ? lista.find(x => norm(x.r.correo || x.r.email) === email) : null;

    let mapa = null;
    if (sel) {
      const previo = sel.value;
      mapa = pintarOpciones(sel, tbl.selector.placeholder, [
        { label: 'Responsable de la IE', opciones: deIE.map(aOpcion) },
        { label: deIE.length ? 'Otros especialistas' : '', opciones: otros.map(aOpcion) }
      ]);
      if (soloOpciones) {
        sel.value = valorQueCoincide(root, tbl, ti, mapa);
        return;
      }
      if (sel.dataset.manual === '1' && previo && mapa.has(previo)) {
        sel.value = previo;
        return;
      }
    }
    if (soloOpciones) return;
    const elegido = deIE[0] || deSesion || null;
    if (sel) sel.value = elegido ? elegido.valor : '';
    const datos = elegido ? datosResponsable(elegido.r) : sesion;
    if (fila && datos) llenarFila(root, tbl, ti, fila, 0, datos);
  });
}

/** Cambio manual en un selector: llena la fila con la persona elegida (sobrescribe la fila). */
export function aplicarSeleccionSelector(root, ft, sel) {
  if (!root || !ft || !sel || !Array.isArray(ft.tablas)) return;
  const tblId = sel.dataset.selectorTabla;
  const ti = ft.tablas.findIndex((t, i) => String((t && t.id) || i) === String(tblId));
  if (ti < 0) return;
  const tbl = ft.tablas[ti];
  const fila = (tbl.filas || [])[0];
  if (!fila) return;
  sel.dataset.manual = '1';
  const datos = sel._datosSelector ? sel._datosSelector.get(sel.value) : null;
  if (datos) llenarFila(root, tbl, ti, fila, 0, datos, true);
  else llenarFila(root, tbl, ti, fila, 0, null);
}
