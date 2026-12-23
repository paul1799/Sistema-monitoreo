/* =========================================================================
   fichas-vacias.js — Detecta fichas de `submissions` guardadas en blanco.
   Módulo puro (sin DOM ni Firestore). Se usa antes de BORRAR datos, así que
   ante la duda la ficha NO se considera vacía.
   ========================================================================= */

// Campos raíz de identificación, metadatos y textos calculados
const CAMPOS_IGNORADOS = new Set([
  'id', 'fichaTypeId', 'fichaTypeNombre', 'tipoRespuesta', 'modalidad', 'subModalidad', 'escala',
  'institucion', 'colegioId', 'codigoLocal', 'codigoModular', 'ie', 'ugel', 'red', 'rei',
  'fecha', 'fechasVisitas', 'visita', 'visitaTipo', 'visitaNumero', 'momento',
  'responsable', 'responsableCargo', 'especialista', 'monitorJec', 'monitorDni', 'docenteMonitor',
  'director', 'directorNombre', 'directorDni', 'directorCondicion', 'dirCondicion', 'directorCorreo',
  'dirCorreo', 'subdirectores', 'condicion', 'nivelAtencion', 'turnoAtencion', 'formacionTecnica',
  'nivelesAtiende', 'esBorrador', 'status', 'estado', 'estado_panel', 'nivel_logro',
  'nivel_cumplimiento', 'descripcion_cumplimiento', 'regla_nivel', 'puntaje_max', 'puntaje_maximo',
  'totalItems', 'itemsAplicables', 'createdBy', 'createdAt', 'updatedAt', 'updatedBy',
  'snapshot_ie', 'snapshot_directivos', 'migradoFase1'
]);

// Valores que el 1.er monitoreo JEC escribe solo (collectJec1erFormData), aunque no se llene nada.
// Solo se aplican a ese formato, reconocido por `respuestasCondiciones`.
const DEFECTOS_JEC_1ER = {
  colegioNombre: () => true,          // copia de la institución
  codModular: () => true,             // copia del código modular
  nivel: () => true,                  // nivel calculado desde el puntaje
  nivelColor: () => true,
  nivelDescripcion: () => true,
  maxPuntaje: () => true,             // constante de la plantilla
  totalCondiciones: () => true,       // constante de la plantilla
  secundariaTecnica: v => v === 'NO'  // opción preseleccionada
};

// Claves de cada entrada de respuestas/items que solo ubican el ítem
const CLAVES_ITEM = new Set([
  'id', 'canonicalId', 'num', 'texto', 'seccion', 'domKey', 'globalIdx', 'seccionIdx', 'itemIdx', 'jec_num'
]);
const CLAVES_SINTESIS = new Set(['dimension', 'id', 'num']);
const CLAVES_DOCENTES = new Set(['nivel', 'noAplica', 'noMonitoreados']);
const SIN_CLAVES = new Set();

const RE_EXTRA_IDENTIFICACION = /\b(red|rei|ugel|codigo|institucion|director|directivo|dni|condicion|correo|telefono|responsable|especialista|cargo)\b|secundaria con formacion tecnica|nivel de implementacion/;
// Si el rótulo menciona esto, es contenido del monitoreo aunque parezca identificación
const RE_EXTRA_CONTENIDO = /docente|estudiante|coordinador|tutor|observ|compromiso|recomend|logro|dificultad|comentario|acuerdo|\?/;

const esObjetoSimple = (v) =>
  Object.prototype.toString.call(v) === '[object Object]' && typeof v.toMillis !== 'function';

/** Vacío general. `omitir`: claves que no cuentan en ningún nivel. */
function estaVacio(v, omitir = SIN_CLAVES) {
  if (v === null || v === undefined || v === false) return true;
  if (typeof v === 'number') return v === 0;
  if (typeof v === 'string') {
    const t = v.trim();
    return t === '' || /^0([.,]0+)?\s*%?$/.test(t);
  }
  if (Array.isArray(v)) return v.every(x => estaVacio(x, omitir));
  // Fechas y otros objetos especiales: se consideran dato
  if (!esObjetoSimple(v)) return false;
  return Object.entries(v).every(([k, x]) => omitir.has(k) || estaVacio(x, omitir));
}

const sinMarca = (v) => v === null || v === undefined || v === '';

/** Anidado donde cualquier hoja marcada (incluso 0 o false) es una respuesta. */
function sinHojas(v) {
  if (sinMarca(v)) return true;
  if (Array.isArray(v)) return v.every(sinHojas);
  if (!esObjetoSimple(v)) return false;
  return Object.values(v).every(sinHojas);
}

/** respuestas / items */
function sinRespuestas(lista, noPorDefecto) {
  if (!Array.isArray(lista)) {
    // Formato antiguo { idItem: valor }
    if (lista && esObjetoSimple(lista)) return Object.values(lista).every(sinMarca);
    return estaVacio(lista);
  }
  return lista.every(r => {
    if (sinMarca(r)) return true;
    if (!esObjetoSimple(r)) return false;
    return Object.entries(r).every(([k, v]) => {
      if (CLAVES_ITEM.has(k)) return true;
      if (k === 'valor') return sinMarca(v) || (noPorDefecto && v === 'no');
      // Nombres antiguos de la respuesta: igual que `valor`, 0 y false son respuesta
      if (k === 'value' || k === 'respuesta' || k === 'puntos' || k === 'aplica') return sinMarca(v);
      return estaVacio(v);
    });
  });
}

function extraVacio(ex) {
  if (!ex || !esObjetoSimple(ex)) return estaVacio(ex);
  const rotulo = String(ex.label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // Las preguntas Sí/No nunca son identificación
  if (ex.tipo !== 'si_no' && RE_EXTRA_IDENTIFICACION.test(rotulo) && !RE_EXTRA_CONTENIDO.test(rotulo)) return true;
  return Object.entries(ex).every(([k, v]) => k === 'id' || k === 'label' || k === 'tipo' || estaVacio(v));
}

/**
 * true solo si la ficha no tiene ningún dato escrito o marcado por el usuario.
 * @param {Object} s Documento completo de `submissions`
 * @returns {boolean}
 */
export function fichaSinDatos(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false;
  // Sin evidencia de ser una ficha, no se toca
  if (s.respuestas == null && s.items == null && s.respuestasPorVisita == null) return false;

  // jec-monitoreo.js guarda `valor: 'no'` en los ítems sin responder
  const noPorDefecto = s.conteo_si === 0 && s.conteo_no === 0;
  const esJec1er = s.respuestasCondiciones != null;

  return Object.entries(s).every(([clave, v]) => {
    if (CAMPOS_IGNORADOS.has(clave)) return true;
    if (esJec1er && Object.hasOwn(DEFECTOS_JEC_1ER, clave) && DEFECTOS_JEC_1ER[clave](v)) return true;
    switch (clave) {
      case 'respuestas':
      case 'items':
        return sinRespuestas(v, noPorDefecto);
      case 'respuestasPorVisita':
      case 'subOpcionesPorVisita':
        return sinHojas(v);
      case 'extras':
        return Array.isArray(v) ? v.every(extraVacio) : estaVacio(v);
      case 'sintesis':
        return estaVacio(v, CLAVES_SINTESIS);
      case 'compromisos':
        return estaVacio(v, v && !Array.isArray(v) ? new Set(['responsableMonitor']) : SIN_CLAVES);
      case 'docentes':
      case 'docentesMonitoreo':
      case 'docentes_monitoreo':
        return estaVacio(v, CLAVES_DOCENTES);
      default:
        return estaVacio(v);
    }
  });
}
