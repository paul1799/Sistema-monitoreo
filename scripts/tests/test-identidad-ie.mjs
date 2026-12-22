/**
 * scripts/tests/test-identidad-ie.mjs
 * Identidad única de una I.E. (public/js/core/utils/colegio-identidad.js)
 * Uso: node scripts/tests/test-identidad-ie.mjs
 */
import assert from 'node:assert/strict';
import {
  normalizarCodigoIE,
  nombreBaseIE,
  resolverColegioPadron,
  crearIdentidadIE,
  vincularColegioFicha
} from '../../public/js/core/utils/colegio-identidad.js';

let total = 0;
function prueba(nombre, fn) {
  fn();
  total++;
  console.log('✓ ' + nombre);
}

const FT = { fichaTypeId: 'ft_gestion_ugel03_ebr', fichaTypeNombre: 'Gestión Escolar EBR' };
const ficha = (id, datos = {}) => ({ id, ...FT, ugel: 'UGEL 03', visita: 1, ...datos });
const col = (id, ie, rei = '01', codigoLocal = '') => ({ id, ie, rei, codigoLocal });

/** Cantidad de I.E. distintas; comprueba además que no dependa del orden */
function contar(fichas, padron) {
  const agrupar = (lista, cols) => {
    const ident = crearIdentidadIE(lista, cols);
    const grupos = new Map();
    lista.forEach(s => {
      const k = ident.clave(s);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(s.id);
    });
    return {
      n: grupos.size,
      firma: JSON.stringify(Array.from(grupos.values()).map(g => g.sort()).sort()),
      canon: JSON.stringify(lista.map(s => [s.id, ident.colegio(s)?.id || null]).sort())
    };
  };
  const base = agrupar(fichas, padron);
  let semilla = 7;
  const azar = () => (semilla = (semilla * 48271) % 2147483647) / 2147483647;
  const barajar = (a) => a.map(x => [azar(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
  for (let i = 0; i < 40; i++) {
    const otra = agrupar(barajar(fichas), barajar(padron || []));
    assert.equal(otra.firma, base.firma, 'La agrupación depende del orden');
    assert.equal(otra.canon, base.canon, 'El registro canónico depende del orden');
  }
  return base.n;
}

prueba('normalizarCodigoIE: ceros perdidos, basura y códigos cortos', () => {
  assert.equal(normalizarCodigoIE('012345'), '012345');
  assert.equal(normalizarCodigoIE(12345), '012345');
  assert.equal(normalizarCodigoIE(' 31-0050 '), '310050');
  assert.equal(normalizarCodigoIE('0999999'), '0999999');
  ['', null, undefined, 'abc', '000000', '31', '000999'].forEach(c => assert.equal(normalizarCodigoIE(c), '', String(c)));
});

prueba('nombreBaseIE: "I.E. N° 31" ≡ "31"', () => {
  ['31', 'I.E. N° 31', 'IE N 31', 'N° 31', 'I.E. N.° 31', 'i.e. 31'].forEach(n => assert.equal(nombreBaseIE(n), '31', n));
  assert.equal(nombreBaseIE(null), '');
});

prueba('V1 con id + V2 sin id con nombre "31" → 1 I.E.', () => {
  const padron = [col('c1', '31')];
  const fichas = [ficha('a', { institucion: '31', colegioId: 'c1' }), ficha('b', { institucion: '31', visita: 2 })];
  assert.equal(contar(fichas, padron), 1);
});

prueba('V2 escrita como "I.E. N° 31" → 1 I.E.', () => {
  const padron = [col('c1', '31')];
  const fichas = [ficha('a', { institucion: '31', colegioId: 'c1' }), ficha('b', { institucion: 'I.E. N° 31', visita: 2 })];
  assert.equal(contar(fichas, padron), 1);
});

prueba('Código con un cero perdido → 1 I.E.', () => {
  const padron = [col('c1', '31 REPUBLICA', '01', '012345')];
  const fichas = [
    ficha('a', { institucion: '31 REPUBLICA', colegioId: 'c1' }),
    ficha('b', { institucion: 'otro texto', visita: 2, ie: { codigoLocal: 12345 } })
  ];
  assert.equal(contar(fichas, padron), 1);
});

prueba('Fichas sin padrón que comparten código → 1 I.E.', () => {
  const fichas = [
    ficha('a', { institucion: 'Colegio A', codigoLocal: '555555' }),
    ficha('b', { institucion: 'Col. A', visita: 2, codigoModular: '555555' })
  ];
  assert.equal(contar(fichas, []), 1);
});

prueba('Registros duplicados del padrón (mismo nombre y REI), visitas complementarias → 1', () => {
  const padron = [col('c1', '31', '01'), col('c2', 'I.E. N° 31', '01')];
  const fichas = [ficha('a', { institucion: '31', colegioId: 'c1' }), ficha('b', { institucion: '31', colegioId: 'c2', visita: 2 })];
  assert.equal(contar(fichas, padron), 1);
  const ident = crearIdentidadIE(fichas, padron);
  assert.equal(ident.idCanonico('c2'), 'c1');
  assert.equal(ident.colegio(fichas[1]).id, 'c1');
  assert.equal(ident.idCanonico('no_existe'), 'no_existe');
});

prueba('Ídem pero ambas con V1 de gestión → 2 colegios reales', () => {
  const padron = [col('c1', '31', '01'), col('c2', '31', '01')];
  const fichas = [ficha('a', { institucion: '31', colegioId: 'c1' }), ficha('b', { institucion: '31', colegioId: 'c2' })];
  assert.equal(contar(fichas, padron), 2);
});

prueba('Tres homónimos en la misma REI con fichas → no se unen', () => {
  const padron = [col('c1', '31'), col('c2', '31'), col('c3', '31')];
  const fichas = [1, 2, 3].map(v => ficha('f' + v, { institucion: '31', colegioId: 'c' + v, visita: v }));
  assert.equal(contar(fichas, padron), 3);
});

prueba('Homónimos en REI distinta → 2', () => {
  const padron = [col('c1', '31', '01'), col('c2', '31', '02')];
  const fichas = [ficha('a', { institucion: '31', colegioId: 'c1' }), ficha('b', { institucion: '31', colegioId: 'c2', visita: 2 })];
  assert.equal(contar(fichas, padron), 2);
});

prueba('Ficha sin vínculo con dos candidatos → no se une', () => {
  const padron = [col('c1', '31', '01'), col('c2', '31', '02')];
  const fichas = [
    ficha('a', { institucion: '31', colegioId: 'c1' }),
    ficha('b', { institucion: '31', colegioId: 'c2' }),
    ficha('c', { institucion: '31', visita: 2 })
  ];
  assert.equal(contar(fichas, padron), 3);
  // Con la REI en la ficha sí hay un único candidato
  fichas[2].red = 'RED 02';
  assert.equal(contar(fichas, padron), 2);
});

prueba('Dos homónimos en el padrón, uno sin fichas: la V2 sin vínculo se une al que tiene la V1', () => {
  const padron = [col('c1', '31', '01', '111111'), col('c2', '31', '01', '222222')];
  const v1 = ficha('a', { institucion: '31', colegioId: 'c1', red: '01' });
  assert.equal(contar([v1, ficha('b', { institucion: '31', visita: 2, red: '01' })], padron), 1);
  assert.equal(contar([v1, ficha('b', { institucion: '31', visita: 1, red: '01' })], padron), 2);
});

prueba('Vínculo residual: se eligió otro colegio y se reescribió el nombre', () => {
  const padron = [col('c1', '31', '01', '111111'), col('c9', '50', '01', '999999')];
  const v2 = { institucion: '31', visita: 2, red: '01', codigoModular: '999999' };
  const fichas = [ficha('a', { institucion: '31', colegioId: 'c1' }), ficha('b', { ...v2, colegioId: 'c9' })];
  assert.equal(contar(fichas, padron), 1);
  assert.equal(vincularColegioFicha(v2, 'c9', padron), 'c1');
});

prueba('Colegio renombrado en el padrón: se conserva el vínculo', () => {
  const padron = [col('c1', '31 REPUBLICA DEL PERU', '01', '111111')];
  const s = ficha('a', { institucion: '31', colegioId: 'c1', codigoModular: '111111' });
  assert.equal(resolverColegioPadron(s, padron).id, 'c1');
  assert.equal(vincularColegioFicha(s, 'c1', padron), 'c1');
});

prueba('Ficha sin vínculo de otra REI no se une al homónimo', () => {
  const padron = [col('c1', '31', '01')];
  const fichas = [ficha('a', { institucion: '31', colegioId: 'c1' }), ficha('b', { institucion: '31', red: '05', visita: 2 })];
  assert.equal(contar(fichas, padron), 2);
});

prueba('colegioId huérfano se une por nombre + REI', () => {
  const padron = [col('c1', '31', '01')];
  const fichas = [ficha('a', { institucion: '31', colegioId: 'c1' }), ficha('b', { institucion: '31', colegioId: 'borrado', visita: 2 })];
  assert.equal(contar(fichas, padron), 1);
});

prueba('colegioId de otro colegio: si nombre y código apuntan a otro registro, gana ese', () => {
  const padron = [col('c1', '31', '01', '111111'), col('c2', '50', '02', '222222')];
  const s = ficha('a', { institucion: '50', colegioId: 'c1', ie: { codigoLocal: '222222' } });
  assert.equal(resolverColegioPadron(s, padron).id, 'c2');
  assert.equal(resolverColegioPadron({ ...s, institucion: '31' }, padron).id, 'c1');
});

prueba('Campos null, números y colecciones indefinidas no lanzan', () => {
  const rara = { id: null, institucion: null, ugel: null, red: 3, colegioId: null, ie: null, respuestas: null, fichaTypeId: null };
  const numerica = { id: 7, institucion: 31, ugel: 3, codigoLocal: 123456, visita: '2' };
  [undefined, null, []].forEach(x => {
    const ident = crearIdentidadIE(x, x);
    assert.equal(typeof ident.clave(rara), 'string');
    assert.equal(ident.colegio(numerica), null);
    assert.equal(ident.idCanonico('z'), 'z');
    assert.equal(ident.clave(null), '');
  });
  assert.equal(contar([rara, numerica], [null, { id: 'c', ie: null, codigoLocal: null, rei: null }]), 2);
  assert.equal(contar([{ id: 'x' }, { id: 'y' }], []), 2);
  assert.equal(resolverColegioPadron(null, undefined), null);
});

prueba('Padrón vacío: se mantiene la clave nombre | UGEL', () => {
  const fichas = [ficha('a', { institucion: '31' }), ficha('b', { institucion: '31', visita: 2 })];
  assert.equal(contar(fichas, []), 1);
});

prueba('clave() de una ficha que no estaba en la lista', () => {
  const padron = [col('c1', '31')];
  const a = ficha('a', { institucion: '31', colegioId: 'c1' });
  const ident = crearIdentidadIE([a], padron);
  assert.equal(ident.clave({ institucion: 'I.E. N° 31' }), ident.clave(a));
});

prueba('vincularColegioFicha: todos los casos', () => {
  const padron = [col('c1', '31', '01', '111111'), col('c2', '50', '02', '222222'), col('c3', '77', '01'), col('c4', '77', '02')];
  // Se conserva: coincide el nombre, o coincide el código
  assert.equal(vincularColegioFicha({ institucion: 'I.E. N° 31' }, 'c1', padron), 'c1');
  assert.equal(vincularColegioFicha({ institucion: 'otro', ie: { codigoLocal: '111111' } }, 'c1', padron), 'c1');
  // Residual de otro colegio: se resuelve por código y luego por nombre
  assert.equal(vincularColegioFicha({ institucion: 'zzz', ie: { codigoLocal: '222222' } }, 'c1', padron), 'c2');
  assert.equal(vincularColegioFicha({ institucion: '50' }, 'c1', padron), 'c2');
  assert.equal(vincularColegioFicha({ institucion: '77', ie: { red: '02' } }, 'c1', padron), 'c4');
  // Residual y no se puede resolver
  assert.equal(vincularColegioFicha({ institucion: 'Colegio nuevo' }, 'c1', padron), null);
  assert.equal(vincularColegioFicha({ institucion: '77' }, 'c1', padron), null);
  // Sin vínculo previo
  assert.equal(vincularColegioFicha({ institucion: '50' }, null, padron), 'c2');
  assert.equal(vincularColegioFicha({ institucion: 'Colegio nuevo' }, null, padron), null);
  // Id fuera del padrón o padrón vacío: se conserva
  assert.equal(vincularColegioFicha({ institucion: 'Colegio nuevo' }, 'externo', padron), 'externo');
  assert.equal(vincularColegioFicha({ institucion: '31' }, 'c1', []), 'c1');
  assert.equal(vincularColegioFicha({ institucion: '31' }, 'c1', undefined), 'c1');
  assert.equal(vincularColegioFicha(null, null, undefined), null);
});

prueba('Rendimiento: 3000 fichas y 1500 colegios', () => {
  const padron = Array.from({ length: 1500 }, (_, i) => col('p' + i, String(1000 + i), String(1 + (i % 16)), String(300000 + i)));
  const fichas = Array.from({ length: 3000 }, (_, i) => ficha('s' + i, {
    institucion: String(1000 + (i % 1500)), colegioId: i % 2 ? 'p' + (i % 1500) : null, visita: 1 + (i % 2)
  }));
  const t = Date.now();
  const ident = crearIdentidadIE(fichas, padron);
  const n = new Set(fichas.map(s => ident.clave(s))).size;
  const ms = Date.now() - t;
  console.log('    ' + ms + ' ms (construir + 3000 claves)');
  assert.equal(n, 1500);
  assert.ok(ms < 3000);
});

console.log(`\n${total} pruebas OK`);
