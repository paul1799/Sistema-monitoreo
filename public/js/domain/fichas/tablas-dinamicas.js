/**
 * domain/fichas/tablas-dinamicas.js
 * Filas dinámicas (opt-in) en tablas especializadas de una plantilla.
 * Una tabla las activa declarando:
 *   filasDinamicas: { plantillaFilaId: 'f_sub', etiqueta: 'Subdirector(a) (SD)', min: 0, max: 5 }
 * Ids estables: 1ª fila = plantillaFilaId ('f_sub'), siguientes = 'f_sub_2', 'f_sub_3', …
 * Las tablas sin `filasDinamicas` no cambian en absoluto.
 */

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function getConfigFilasDinamicas(tbl) {
  const c = tbl && tbl.filasDinamicas;
  if (!c || !c.plantillaFilaId) return null;
  const plantilla = (tbl.filas || []).find(f => f && f.id === c.plantillaFilaId) || null;
  const min = Number.isFinite(Number(c.min)) ? Math.max(0, Number(c.min)) : 0;
  const max = Number.isFinite(Number(c.max)) && Number(c.max) > 0 ? Number(c.max) : 10;
  return {
    plantillaFilaId: c.plantillaFilaId,
    etiqueta: c.etiqueta || (plantilla && plantilla.etiqueta) || 'Fila',
    textoAgregar: c.textoAgregar || ('+ Agregar ' + String(c.etiqueta || (plantilla && plantilla.etiqueta) || 'fila').replace(/\s*\(.*\)\s*$/, '').toLowerCase()),
    min,
    max: Math.max(min, max)
  };
}

/** Nº de la fila dinámica (1 = plantilla, 2 = _2, …) o 0 si el id no es dinámico. */
export function numeroFilaDinamica(cfg, filaId) {
  if (!cfg || !filaId) return 0;
  if (filaId === cfg.plantillaFilaId) return 1;
  const m = String(filaId).match(new RegExp('^' + escapeRe(cfg.plantillaFilaId) + '_(\\d+)$'));
  return m ? Number(m[1]) : 0;
}

export function esIdFilaDinamica(cfg, filaId) {
  return numeroFilaDinamica(cfg, filaId) > 0;
}

export function idFilaDinamica(cfg, n) {
  return n <= 1 ? cfg.plantillaFilaId : cfg.plantillaFilaId + '_' + n;
}

/** Próximo id libre: primero la plantilla si no está, luego el mayor Nº + 1. */
export function siguienteIdFilaDinamica(cfg, idsExistentes) {
  const ids = (idsExistentes || []).filter(id => esIdFilaDinamica(cfg, id));
  if (!ids.includes(cfg.plantillaFilaId)) return cfg.plantillaFilaId;
  const maxN = ids.reduce((a, id) => Math.max(a, numeroFilaDinamica(cfg, id)), 1);
  return idFilaDinamica(cfg, maxN + 1);
}

/**
 * Filas a mostrar de una tabla a partir de lo guardado (PDF / precarga en edición).
 * - Sin `filasDinamicas`/`filasLegado` o sin datos guardados de la tabla → devuelve `baseFilas` tal cual.
 * - Con `filasDinamicas` → filas fijas + una fila por cada id dinámico guardado (orden numérico),
 *   ubicadas donde estaba la fila plantilla.
 */
export function resolverFilasTabla(tbl, baseFilas, datosTabla) {
  return agregarFilasLegado(tbl, resolverFilasDinamicas(tbl, baseFilas, datosTabla), datosTabla);
}

/**
 * Opt-in `filasLegado`: filas que la plantilla ya no muestra en el formulario pero que
 * registros antiguos pueden tener guardadas; se añaden solo si tienen algún dato.
 */
function agregarFilasLegado(tbl, filas, datosTabla) {
  if (!tbl || !Array.isArray(tbl.filasLegado) || !datosTabla || typeof datosTabla !== 'object') return filas;
  const extra = tbl.filasLegado.filter(f => f && f.id &&
    !(filas || []).some(x => x && x.id === f.id) &&
    datosTabla[f.id] && typeof datosTabla[f.id] === 'object' &&
    Object.values(datosTabla[f.id]).some(v => String(v == null ? '' : v).trim() !== ''));
  return extra.length ? [...(filas || []), ...extra] : filas;
}

function resolverFilasDinamicas(tbl, baseFilas, datosTabla) {
  const cfg = getConfigFilasDinamicas(tbl);
  if (!cfg || !datosTabla || typeof datosTabla !== 'object') return baseFilas;
  const idsGuardados = Object.keys(datosTabla)
    .filter(id => esIdFilaDinamica(cfg, id))
    .sort((a, b) => numeroFilaDinamica(cfg, a) - numeroFilaDinamica(cfg, b));
  const dinamicas = idsGuardados.map(id => ({ id, etiqueta: cfg.etiqueta, dinamica: true }));
  const out = [];
  let insertadas = false;
  (baseFilas || []).forEach(f => {
    if (f && esIdFilaDinamica(cfg, f.id)) {
      if (!insertadas) { out.push(...dinamicas); insertadas = true; }
      return;
    }
    out.push(f);
  });
  if (!insertadas) out.push(...dinamicas);
  return out;
}
