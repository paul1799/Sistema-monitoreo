/* =========================================================================
   jec-1er-monitoreo.js — Ficha del 1er Monitoreo y Asistencia Técnica
   a la Implementación del Modelo de Servicio Educativo JEC
   Normativa: RVM N°326-2019-MINEDU / RM N°501-2025-MINEDU
   UGEL 03 · AGEBRE · 2026
   ========================================================================= */

import { esc, normalizeText, showToast, genId, fmtDate as formatDate, todayStr } from './ui/core-utils.js?v=20261015_v1';
import { getDirectivosActivosForColegio, cleanTextCode, isPlaceholderDirectivo, syncDirectivosFromFicha } from './directorio.js?v=20261013_v1';
import { REGLA_NIVEL_JEC_1ER_MOMENTO, getNivelJec1erMomento, ESPECIALISTA_JEC_OFICIAL } from './calcEngine.js?v=20261016_v2';
import { renderJecVisitaSelectorHtml } from './jec-monitoreo.js';
import { clearEditMode } from './core/state/app-state.js';
import { getScopedColegios } from './core/user-scope.js';

export { REGLA_NIVEL_JEC_1ER_MOMENTO, getNivelJec1erMomento, ESPECIALISTA_JEC_OFICIAL };

/**
 * 01 ASPECTO: CONDICIONES (7 ítems de verificación inicial - Evaluación Sí / No)
 */
export const JEC_1ER_CONDICIONES_ITEMS = [
  {
    id: 'c1',
    num: 1,
    col: 'W',
    texto: 'La IE desarrolla diariamente una jornada presencial de 9 horas pedagógicas y duración de la hora pedagógica de 45 minutos.'
  },
  {
    id: 'c2',
    num: 2,
    col: 'X',
    texto: 'A la fecha de visita, la IE cuenta con la totalidad de docentes.'
  },
  {
    id: 'c3',
    num: 3,
    col: 'Y',
    texto: 'A la fecha de visita, la IE cuenta con la totalidad de personal CAS, que le corresponden según la normatividad vigente (Vigilante, personal de mantenimiento, CIST y Psicólogo).'
  },
  {
    id: 'c4',
    num: 4,
    col: 'Z',
    texto: 'Se implementaron las condiciones de los talleres para las especialidades que oferta y utilizan módulos del MINEDU si se respondió SI al inicio al SMFT.'
  },
  {
    id: 'c5',
    num: 5,
    col: 'AA',
    texto: 'Los horarios de los docentes se encuentran organizados para el desarrollo del trabajo colegiado y las reuniones se desarrollan de acuerdo a lo planificado.'
  },
  {
    id: 'c6',
    num: 6,
    col: 'AB',
    texto: 'En la IE se han destinado espacios limpios y adecuados para que los estudiantes consuman los alimentos y otros.'
  },
  {
    id: 'c7',
    num: 7,
    col: 'AC',
    texto: 'La comunidad educativa se encuentra organizada para acompañar a los estudiantes durante el refrigerio escolar asignando responsabilidades a los diferentes actores, quienes las cumplen.'
  }
];

/**
 * 4 ASPECTOS DE EVALUACIÓN CON PUNTAJE (37 ítems en total - Escala 1, 2, 3, NA - Máx 111 pts)
 */
export const JEC_1ER_SECCIONES_PUNTAJE = [
  {
    id: 'sec_aspecto_02',
    aspectoNum: '02',
    nombre: 'ASPECTO 02: P3 INSTITUCIONES EDUCATIVAS QUE ASEGURAN EL BUEN VIVIR - Componente Pedagógico: Implementación TOECE',
    items: [
      {
        id: 'it_01',
        num: 1,
        col: 'AE',
        texto: 'La IE cuenta con un Plan de Tutoría, Orientación Educativa y Convivencia Escolar (TOECE) actualizado. Formulado a partir de la identificación de necesidades de los estudiantes y realizan reportes periódicos de las actividades planificadas en el Plan TOECE.'
      },
      {
        id: 'it_02',
        num: 2,
        col: 'AF',
        texto: 'Se han planificado actividades orientadas a la Promoción Activa de la Participación Estudiantil (municipio escolar, "Somos Pares", club de ciencias, club de ajedrez, club deportivo activos u otros).'
      },
      {
        id: 'it_03',
        num: 3,
        col: 'AG',
        texto: 'La IE implementa espacios de diálogo y debate entre estudiantes sobre todo aquello que influye en una formación integral. (Asuntos públicos: problemas específicos de la vida en la escuela, aprendizajes, etc.).'
      },
      {
        id: 'it_04',
        num: 4,
        col: 'AH',
        texto: 'Se han desarrollado actividades orientadas a involucrar a las familias con la labor de la escuela, a nivel del aula e IE. (Escuela de padres, talleres para familias, asambleas de aula) y estas forman parte del Plan TOECE.'
      },
      {
        id: 'it_05',
        num: 5,
        col: 'AI',
        texto: 'Los docentes tutores implementan la tutoría individual y grupal, reportando periódicamente al coordinador de tutoría y/o director de la IE.'
      },
      {
        id: 'it_06',
        num: 6,
        col: 'AJ',
        texto: 'La IE cuenta con su directorio de aliados para la prevención de situaciones de riesgo, para la promoción de una sana convivencia.'
      },
      {
        id: 'it_07',
        num: 7,
        col: 'AK',
        texto: 'En la IE se han implementado normas de convivencia y medidas correctivas, las mismas que han sido difundidas entre los miembros de la comunidad educativa.'
      },
      {
        id: 'it_08',
        num: 8,
        col: 'AL',
        texto: 'La IE ha socializado los protocolos para atender los casos de violencia escolar. (Protocolo de atención RM 383-2025) y estos son registrados y reportados, en la plataforma de SISEVE.'
      },
      {
        id: 'it_09',
        num: 9,
        col: 'AM',
        texto: 'La IE ha previsto la aplicación del Kit de Bienestar Socioemocional a los estudiantes para la toma de decisiones y se ha reportado al Mundo IE.'
      },
      {
        id: 'it_10',
        num: 10,
        col: 'AN',
        texto: 'Los directivos, convocan reunión de trabajo para analizar reportes de convivencia, casos de tutoría y necesidades socioemocionales de los estudiantes.'
      }
    ]
  },
  {
    id: 'sec_aspecto_03',
    aspectoNum: '03',
    nombre: 'ASPECTO 03: P1 INSTITUCIONES EDUCATIVAS QUE ASEGURAN APRENDIZAJES - Componente Pedagógico y Componente de Gestión: Organización',
    items: [
      {
        id: 'it_11',
        num: 11,
        col: 'AP',
        texto: 'Ha establecido las metas de logros de aprendizaje para el año 2026 y están incorporadas en los documentos de planificación curricular.'
      },
      {
        id: 'it_12',
        num: 12,
        col: 'AQ',
        texto: 'El directivo sistematiza la información obtenida a partir del monitoreo de la práctica pedagógica (inicio, proceso y salida) identificando logros y necesidades formativas, socializa con los docentes en reuniones colegiadas para proponer acciones de mejora y ejecuta acciones formativas. Porcentaje de avance del monitoreo de inicio: ___%.'
      },
      {
        id: 'it_13',
        num: 13,
        col: 'AR',
        texto: 'La IE cuenta con el (PEAI) y RD de conformación de las Brigadas de Educación Ambiental y Gestión de Riesgo de Desastres, además de monitorear el cumplimiento de sus funciones y realizar el seguimiento de las actividades propuestas en el plan de trabajo.'
      },
      {
        id: 'it_14',
        num: 14,
        col: 'AS',
        texto: 'Se cuenta con Plan Lector aprobado con RD y en el PAT y considera las etapas de la muestra la implementación según cronograma.'
      },
      {
        id: 'it_15',
        num: 15,
        col: 'AT',
        texto: 'El directivo ha identificado e implementado buenas prácticas (pedagógica y/o gestión) y/o Proyecto(s) de Innovación en la IE y los ha incluido en el PAT. Además, presenta evidencias de los avances o resultados de la implementación.'
      },
      {
        id: 'it_16',
        num: 16,
        col: 'AU',
        texto: 'El directivo sistematiza, analiza y reflexiona sobre los resultados de aprendizaje de la evaluación diagnóstica por competencias, a fin de proponer acciones de mejora con la comunidad educativa.'
      },
      {
        id: 'it_17',
        num: 17,
        col: 'AV',
        texto: 'El equipo directivo y Coordinador pedagógico, revisan y retroalimentan la planificación del refuerzo escolar para asegurar que incluya acciones de atención diferenciada según las necesidades de los estudiantes. Monitorean y acompañan a la implementación de R. E, en cada etapa.'
      },
      {
        id: 'it_18',
        num: 18,
        col: 'AW',
        texto: 'Promueve el uso de espacios educativos de la I.E así como el empleo de materiales educativos diversos generando mejores condiciones para los aprendizajes (laboratorios, talleres, bibliotecas, aulas flexibles, AIP, entre otros).'
      },
      {
        id: 'it_19',
        num: 19,
        col: 'AX',
        texto: 'El director y subdirectores realizan el monitoreo y acompañamiento a las funciones del coordinador pedagógico, coordinador de tutoría y revisan conjuntamente con los coordinadores los registros de visita aula. Así como realizan reuniones de orientación al CIST y Psicólogo.'
      },
      {
        id: 'it_20',
        num: 20,
        col: 'AY',
        texto: 'El equipo directivo y los coordinadores se reúnen semanalmente para evaluar el desarrollo de las actividades educativas y para consensuar pautas de trabajo común, establecen acuerdos para la mejora de la IE.'
      },
      {
        id: 'it_21',
        num: 21,
        col: 'AZ',
        texto: 'Monitorea las horas complementarias: Trabajo curricular del área curricular, colegiado de tutoría, atención a estudiantes y de familias, elaboración/ reajuste de materiales educativos, retroalimentación escrita, investigación para la mejora de la práctica.'
      },
      {
        id: 'it_22',
        num: 22,
        col: 'BA',
        texto: 'El equipo directivo y coordinadores han participado en las acciones formativas que organiza la UGEL, DRELM o MINEDU para fortalecer sus competencias profesionales y se realiza replicas.'
      }
    ]
  },
  {
    id: 'sec_aspecto_04',
    aspectoNum: '04',
    nombre: 'ASPECTO 04: P1 INSTITUCIONES EDUCATIVAS QUE ASEGURAN APRENDIZAJES - Componente de Soporte: Acompañamiento Interno',
    items: [
      {
        id: 'it_23',
        num: 23,
        col: 'BC',
        texto: 'El coordinador pedagógico realizó la sensibilización al equipo docente a cargo, así como el monitoreo diagnóstico al docente, sistematiza los resultados (informe para el reporte en el SIMON dentro del plazo indicado) Porcentaje de avance del monitoreo de diagnóstico: _____%'
      },
      {
        id: 'it_24',
        num: 24,
        col: 'BD',
        texto: 'El coordinador pedagógico cuenta con su plan de acompañamiento y matriz de necesidades formativas sobre la práctica pedagógica.'
      },
      {
        id: 'it_25',
        num: 25,
        col: 'BE',
        texto: 'El Coordinador Pedagógico (CP) desarrolla acciones formativas (talleres, debate, webinar, sensibilización entre otros) en las reuniones de trabajo colegiado (RTC) u otros espacios.'
      },
      {
        id: 'it_26',
        num: 26,
        col: 'BF',
        texto: 'Las reuniones de Trabajo Colegiado pedagógico se realizan semanalmente, definiendo el propósito pedagógico, las estrategias de trabajo y los recursos necesarios, logrando establecer acuerdos para la mejora de los aprendizajes de los estudiantes.'
      },
      {
        id: 'it_27',
        num: 27,
        col: 'BG',
        texto: 'El coordinador de Tutoría (CT) realiza la sensibilización al equipo de docente, así como el monitoreo diagnostico a los docentes tutores, sistematiza los resultados y realiza el análisis conjuntamente con los directivos (para el reporte del SIMON dentro de las fechas indicadas).'
      },
      {
        id: 'it_28',
        num: 28,
        col: 'BH',
        texto: 'El coordinador de Tutoría (CT) cuenta con su plan de acompañamiento y matriz de necesidades formativas sobre la practica pedagógica.'
      },
      {
        id: 'it_29',
        num: 29,
        col: 'BI',
        texto: 'El Coordinador de Tutoría (CT) desarrolla acciones formativas (talleres, debate, webinar, sensibilización entre otros) en las reuniones de trabajo colegiado u otros espacios.'
      },
      {
        id: 'it_30',
        num: 30,
        col: 'BJ',
        texto: 'Las reuniones de trabajo Colegiado en tutoría se realizan semanalmente, estableciendo compromisos para la mejora de la convivencia y de los aprendizajes de los estudiantes.'
      }
    ]
  },
  {
    id: 'sec_aspecto_05',
    aspectoNum: '05',
    nombre: 'ASPECTO 05: P1 INSTITUCIONES EDUCATIVAS QUE ASEGURAN APRENDIZAJES - Componente Gestión del Personal de Apoyo',
    items: [
      {
        id: 'it_31',
        num: 31,
        col: 'BL',
        texto: 'El psicólogo formaliza alianzas con instituciones y actores clave de la comunidad para mejorar la atención a los problemas de los estudiantes en la escuela.'
      },
      {
        id: 'it_32',
        num: 32,
        col: 'BM',
        texto: 'El psicólogo(a) cuenta con un plan de trabajo alineado al diagnóstico institucional y desarrolla actividades formativas (talleres, charlas, sensibilización y otros).'
      },
      {
        id: 'it_33',
        num: 33,
        col: 'BN',
        texto: 'El psicólogo(a) sostiene reuniones con madres y/o padres de familia para brindarles orientación y apoyo.'
      },
      {
        id: 'it_34',
        num: 34,
        col: 'BO',
        texto: 'El psicólogo(a) asesora, orienta, sensibiliza y promueve la implementación de la TOE, de acuerdo con el plan de trabajo elaborado y reporta las actividades realizadas.'
      },
      {
        id: 'it_35',
        num: 35,
        col: 'BP',
        texto: 'El CIST cuenta con inventario y realiza acciones orientadas a dar soporte y mantenimiento a los equipos tecnológicos (Plataformas educativas, laptop, PC, proyectores multimedia, Otros) de la IE, siguiendo el plan de trabajo elaborado y cumple con reportarlas.'
      },
      {
        id: 'it_36',
        num: 36,
        col: 'BQ',
        texto: 'El Coordinador de Innovación y Soporte Tecnológico (CIST) fortalece las competencias digitales de la comunidad educativa y registra el uso de los recursos educativos utilizados por los docentes.'
      },
      {
        id: 'it_37',
        num: 37,
        col: 'BR',
        texto: 'El CIST acondiciona el laboratorio de inglés y lleva control del uso del mismo por los docentes del área de Inglés.'
      }
    ]
  }
];

/**
 * Catálogo canónico completo de 5 secciones para plantillas-base y exportadores
 */
export const JEC_1ER_SECCIONES = [
  {
    id: 'sec_condiciones',
    nombre: '01 ASPECTO: CONDICIONES',
    tipo: 'si_no',
    items: JEC_1ER_CONDICIONES_ITEMS.map((c, idx) => ({
      id: c.id,
      num: idx + 1,
      texto: c.texto,
      col: c.col
    }))
  },
  ...JEC_1ER_SECCIONES_PUNTAJE.map(sec => ({
    id: sec.id,
    nombre: sec.nombre,
    tipo: 'escala1_3',
    items: sec.items.map(it => ({
      id: it.id,
      num: it.num,
      texto: it.texto,
      col: it.col
    }))
  }))
];

/**
 * Estado interno en memoria del formulario 1er Momento JEC
 */
export let jec1erState = {
  colegioId: null,
  colegioNombre: '',
  codModular: '',
  ugel: '03',
  red: '',
  fecha: todayStr(),
  secciones: '',
  estudiantes: '',
  docentes: '',
  secundariaTecnica: 'NO',

  director: {
    nombres: '',
    dni: '',
    telefono: '',
    condicion: 'DESIGNADO',
    correo: ''
  },

  subdirectores: [],
  coordPedag: [],
  coordTutoria: [],

  condiciones: {},
  condicionesHallazgos: {},

  puntajes: {},
  puntajesHallazgos: {},

  recomendaciones: '',
  compromisos: [
    { aspectoCritico: '', accionMejora: '', cronograma: '' }
  ]
};

/**
 * Reinicia el estado a limpio
 */
export function resetJec1erFormState() {
  jec1erState = {
    colegioId: null,
    colegioNombre: '',
    codModular: '',
    ugel: '03',
    red: '',
    fecha: todayStr(),
    secciones: '',
    estudiantes: '',
    docentes: '',
    secundariaTecnica: 'NO',

    director: {
      nombres: '',
      dni: '',
      telefono: '',
      condicion: 'DESIGNADO',
      correo: ''
    },

    subdirectores: [],
    coordPedag: [],
    coordTutoria: [],

    condiciones: {},
    condicionesHallazgos: {},

    puntajes: {},
    puntajesHallazgos: {},

    recomendaciones: '',
    compromisos: [
      { aspectoCritico: '', accionMejora: '', cronograma: '' }
    ]
  };
}

/**
 * Precarga el estado a partir de un envío existente
 */
export function preloadJec1erFormState(submission, ft) {
  if (!submission) return;
  resetJec1erFormState();

  const d = submission;
  jec1erState.colegioId = d.colegioId || null;
  jec1erState.colegioNombre = d.colegioNombre || d.ie || '';
  jec1erState.codModular = d.codModular || d.codigoModular || '';
  jec1erState.ugel = d.ugel || '03';
  jec1erState.red = d.red || '';
  jec1erState.fecha = d.fecha || todayStr();
  jec1erState.secciones = d.secciones || d.cantSecciones || '';
  jec1erState.estudiantes = d.estudiantes || d.cantEstudiantes || '';
  jec1erState.docentes = d.docentes || d.cantDocentes || '';
  jec1erState.secundariaTecnica = d.secundariaTecnica || 'NO';

  if (d.director) {
    jec1erState.director = {
      nombres: d.director.nombres || '',
      dni: d.director.dni || '',
      telefono: d.director.telefono || '',
      condicion: d.director.condicion || 'DESIGNADO',
      correo: d.director.correo || ''
    };
  }

  if (Array.isArray(d.subdirectores) && d.subdirectores.length > 0) {
    jec1erState.subdirectores = d.subdirectores.map(s => ({ ...s }));
  }

  if (Array.isArray(d.coordinadoresPedagogicos) && d.coordinadoresPedagogicos.length > 0) {
    jec1erState.coordPedag = d.coordinadoresPedagogicos.map(c => ({ ...c }));
  }

  if (Array.isArray(d.coordinadoresTutoria) && d.coordinadoresTutoria.length > 0) {
    jec1erState.coordTutoria = d.coordinadoresTutoria.map(c => ({ ...c }));
  }

  // Respuestas condiciones Sí / No
  const condSource = d.respuestasCondiciones || d.condiciones;
  if (condSource && typeof condSource === 'object') {
    Object.keys(condSource).forEach(k => {
      const v = condSource[k];
      const valStr = typeof v === 'object' && v !== null ? (v.valor || '') : v;
      const valHallazgo = typeof v === 'object' && v !== null ? (v.hallazgo || '') : '';
      const cUpper = String(valStr || '').toUpperCase();
      jec1erState.condiciones[k] = cUpper;
      if (valHallazgo) jec1erState.condicionesHallazgos[k] = valHallazgo;

      const m = k.match(/^(?:c|cond_?)(\d+)$/i);
      if (m) {
        const cn = parseInt(m[1], 10);
        jec1erState.condiciones[`c${cn}`] = cUpper;
        jec1erState.condiciones[`cond_${cn}`] = cUpper;
        if (valHallazgo) {
          jec1erState.condicionesHallazgos[`c${cn}`] = valHallazgo;
          jec1erState.condicionesHallazgos[`cond_${cn}`] = valHallazgo;
        }
      }
    });
  }

  // Respuestas puntajes 1, 2, 3, NA
  const rubricSource = d.respuestasObj || d.puntajes;
  if (rubricSource && typeof rubricSource === 'object') {
    Object.keys(rubricSource).forEach(k => {
      const v = rubricSource[k];
      const rVal = typeof v === 'object' && v !== null ? v.valor : v;
      const rHall = typeof v === 'object' && v !== null ? (v.hallazgo || '') : '';
      const parsedVal = rVal === 'NA' ? 'NA' : (rVal !== null && rVal !== undefined && !isNaN(Number(rVal)) ? Number(rVal) : rVal);
      jec1erState.puntajes[k] = parsedVal;
      if (rHall) jec1erState.puntajesHallazgos[k] = rHall;

      const m = k.match(/^(?:it_|jec1?_)?0*(\d+)$/i);
      if (m) {
        const n = parseInt(m[1], 10);
        const pad = String(n).padStart(2, '0');
        jec1erState.puntajes[`it_${pad}`] = parsedVal;
        jec1erState.puntajes[`it_${n}`] = parsedVal;
        if (rHall) {
          jec1erState.puntajesHallazgos[`it_${pad}`] = rHall;
          jec1erState.puntajesHallazgos[`it_${n}`] = rHall;
        }
      }
    });
  }

  if (d.respuestas && typeof d.respuestas === 'object' && !Array.isArray(d.respuestas)) {
    Object.keys(d.respuestas).forEach(k => {
      const v = d.respuestas[k];
      const rVal = typeof v === 'object' && v !== null ? v.valor : v;
      const rHall = typeof v === 'object' && v !== null ? (v.hallazgo || '') : '';
      if (k.startsWith('c') || k.startsWith('cond_')) {
        const cUpper = String(rVal || '').toUpperCase();
        jec1erState.condiciones[k] = cUpper;
        if (rHall) jec1erState.condicionesHallazgos[k] = rHall;
        const m = k.match(/^(?:c|cond_?)(\d+)$/i);
        if (m) {
          const cn = parseInt(m[1], 10);
          jec1erState.condiciones[`c${cn}`] = cUpper;
          jec1erState.condiciones[`cond_${cn}`] = cUpper;
        }
      } else {
        const parsedVal = rVal === 'NA' ? 'NA' : (rVal !== null && rVal !== undefined && !isNaN(Number(rVal)) ? Number(rVal) : rVal);
        jec1erState.puntajes[k] = parsedVal;
        if (rHall) jec1erState.puntajesHallazgos[k] = rHall;
      }
    });
  } else if (Array.isArray(d.respuestas)) {
    d.respuestas.forEach((r, idx) => {
      if (!r) return;
      const rid = String(r.id || '');
      const rVal = r.valor !== undefined ? r.valor : (r.value !== undefined ? r.value : r.v);
      const rHallazgo = r.hallazgo || r.evidencia || '';
      const isCond = rid.startsWith('c') || rid.startsWith('cond_') || (idx < 7 && (String(rVal).toUpperCase() === 'SI' || String(rVal).toUpperCase() === 'NO'));

      if (isCond) {
        const cUpper = String(rVal || '').toUpperCase();
        const m = rid.match(/^(?:c|cond_?)(\d+)$/i);
        const cn = m ? parseInt(m[1], 10) : (idx + 1);
        jec1erState.condiciones[`c${cn}`] = cUpper;
        jec1erState.condiciones[`cond_${cn}`] = cUpper;
        if (rid) jec1erState.condiciones[rid] = cUpper;
        if (rHallazgo) {
          jec1erState.condicionesHallazgos[`c${cn}`] = rHallazgo;
          jec1erState.condicionesHallazgos[`cond_${cn}`] = rHallazgo;
          if (rid) jec1erState.condicionesHallazgos[rid] = rHallazgo;
        }
      } else {
        const parsedVal = rVal === 'NA' ? 'NA' : (rVal !== null && rVal !== undefined && !isNaN(Number(rVal)) ? Number(rVal) : rVal);
        const m = rid.match(/^(?:it_|jec1?_)?0*(\d+)$/i);
        const numVal = r.num || (m ? parseInt(m[1], 10) : (idx >= 7 ? idx - 6 : idx + 1));
        const pad = String(numVal).padStart(2, '0');
        if (rid) jec1erState.puntajes[rid] = parsedVal;
        if (r.canonicalId) jec1erState.puntajes[r.canonicalId] = parsedVal;
        jec1erState.puntajes[`it_${pad}`] = parsedVal;
        jec1erState.puntajes[`it_${numVal}`] = parsedVal;
        if (rHallazgo) {
          if (rid) jec1erState.puntajesHallazgos[rid] = rHallazgo;
          if (r.canonicalId) jec1erState.puntajesHallazgos[r.canonicalId] = rHallazgo;
          jec1erState.puntajesHallazgos[`it_${pad}`] = rHallazgo;
          jec1erState.puntajesHallazgos[`it_${numVal}`] = rHallazgo;
        }
      }
    });
  }

  if (d.recomendaciones) {
    jec1erState.recomendaciones = d.recomendaciones;
  }

  if (Array.isArray(d.compromisos) && d.compromisos.length > 0) {
    jec1erState.compromisos = d.compromisos.map(c => ({ ...c }));
  }
}

/**
 * Resuelve las secciones e indicadores del 1er Momento JEC
 * priorizando las ediciones en ft.seccionesPorVisita[0] realizadas desde el sistema
 */
export function getActiveJec1erSections(ft = null) {
  if (ft?.seccionesPorVisita) {
    const s0 = ft.seccionesPorVisita[0] ?? ft.seccionesPorVisita['0'];
    if (Array.isArray(s0) && s0.length > 0) return s0;
  }
  if (Array.isArray(ft?.secciones) && ft.secciones.length > 0) {
    const isJec1 = ft.secciones.some(s => (s.items || []).some(i => i.id?.startsWith('jec1_') || i.id?.startsWith('cond_')));
    if (isJec1) return ft.secciones;
  }
  return JEC_1ER_SECCIONES;
}

// Correos: se usa type="text" (no "email") porque el navegador rechaza "ñ" y tildes antes del "@".
// Patrón propio permisivo: algo@algo.algo, sin espacios. Acepta ñ, Ñ y vocales con tilde.
const JEC1_EMAIL_PATTERN = '[^@\\s]+@[^@\\s]+\\.[^@\\s]+';
const JEC1_EMAIL_TITLE = 'Ingrese un correo válido (ej.: nombre.apellido@dominio.com). Se permiten la ñ y tildes.';

/** Texto del contador de condiciones: NA se excluye del denominador. */
function jec1CondResumenText(condSi, condNa, total = 7) {
  const aplicables = Math.max(0, total - condNa);
  return `${condSi} de ${aplicables} condiciones cumplidas` + (condNa > 0 ? ` · ${condNa} NA` : '');
}

/**
 * Calcula en tiempo real subtotales, puntaje total y nivel obtenido
 * adaptándose automáticamente si el administrador agregó o retiró ítems
 */
export function calculateJec1erScore(ft = null) {
  const activeSecs = getActiveJec1erSections(ft);
  const condSec = activeSecs.find(s => s.id?.includes('cond') || /condici[oó]n/i.test(s.nombre || '')) || activeSecs[0];
  const rubricSecs = activeSecs.filter(s => s !== condSec);

  const subtotales = {
    aspecto2: 0,
    aspecto3: 0,
    aspecto4: 0,
    aspecto5: 0
  };

  let totalItemsRespondidos = 0;
  let rubricItemCounter = 0;

  rubricSecs.forEach((sec, sIdx) => {
    let sub = 0;
    (sec.items || []).forEach(it => {
      rubricItemCounter++;
      const itNum = (it.num !== undefined && it.num !== null && it.num >= 1 && it.num <= 37) ? it.num : rubricItemCounter;
      const canonicalId = `it_${String(itNum).padStart(2, '0')}`;
      const val = (jec1erState.puntajes[it.id] !== undefined && jec1erState.puntajes[it.id] !== null)
        ? jec1erState.puntajes[it.id]
        : ((jec1erState.puntajes[canonicalId] !== undefined && jec1erState.puntajes[canonicalId] !== null)
            ? jec1erState.puntajes[canonicalId]
            : (jec1erState.puntajes[`it_${itNum}`] !== undefined ? jec1erState.puntajes[`it_${itNum}`] : null));

      if (val === 1 || val === 2 || val === 3 || val === '1' || val === '2' || val === '3') {
        sub += parseInt(val, 10);
        totalItemsRespondidos++;
      } else if (val === 'NA') {
        totalItemsRespondidos++;
      }
    });

    if (sec.id === 'sec_aspecto_02' || sIdx === 0) subtotales.aspecto2 = sub;
    else if (sec.id === 'sec_aspecto_03' || sIdx === 1) subtotales.aspecto3 = sub;
    else if (sec.id === 'sec_aspecto_04' || sIdx === 2) subtotales.aspecto4 = sub;
    else if (sec.id === 'sec_aspecto_05' || sIdx === 3) subtotales.aspecto5 = sub;
    else subtotales[`aspecto${sIdx + 2}`] = sub;
  });

  const puntajeTotal = Object.values(subtotales).reduce((a, b) => a + b, 0);
  const totalItems = rubricSecs.reduce((acc, s) => acc + (s.items || []).length, 0);
  const maxPuntos = totalItems * 3;
  const nivelInfo = getNivelJec1erMomento(puntajeTotal, maxPuntos);

  let condSi = 0;
  let condNo = 0;
  let condNa = 0;
  (condSec?.items || []).forEach((c, idx) => {
    const condNum = idx + 1;
    const v = String(jec1erState.condiciones[c.id] || jec1erState.condiciones[`c${condNum}`] || jec1erState.condiciones[`cond_${condNum}`] || '').toUpperCase();
    if (v === 'SI') condSi++;
    else if (v === 'NO') condNo++;
    else if (v === 'NA') condNa++;
  });

  return {
    subtotales,
    puntajeTotal,
    maxPuntos: maxPuntos || 111,
    totalItemsRespondidos,
    totalItems: totalItems || 37,
    nivelInfo,
    condSi,
    condNo,
    condNa,
    totalCondiciones: (condSec?.items || []).length || 7
  };
}

/**
 * Genera el HTML de las filas de subdirectores
 */
export function renderSubdirectoresRowsHtml(subs = []) {
  if (!subs || subs.length === 0) {
    return `
      <tr data-sub-idx="0">
        <td><input type="text" class="jec1-sub-nombres" placeholder="Apellidos y nombres completos"></td>
        <td><input type="text" class="jec1-sub-dni" placeholder="DNI (8 dígitos)" maxlength="8"></td>
        <td><input type="text" class="jec1-sub-tel" placeholder="Celular"></td>
        <td>
          <select class="jec1-sub-cond">
            <option value="DESIGNADO" selected>DESIGNADO</option>
            <option value="ENCARGADO">ENCARGADO</option>
          </select>
        </td>
        <td><input type="text" inputmode="email" spellcheck="false" pattern="${JEC1_EMAIL_PATTERN}" title="${JEC1_EMAIL_TITLE}" class="jec1-sub-correo" placeholder="correo@ejemplo.com"></td>
        <td style="text-align:center;"><button type="button" class="jec1-btn-del jec1-del-sub" title="Eliminar subdirector">🗑️</button></td>
      </tr>
    `;
  }
  return subs.map((s, idx) => `
    <tr data-sub-idx="${idx}">
      <td><input type="text" class="jec1-sub-nombres" value="${esc(s.nombres || '')}" placeholder="Apellidos y nombres completos"></td>
      <td><input type="text" class="jec1-sub-dni" value="${esc(s.dni || '')}" placeholder="DNI (8 dígitos)" maxlength="8"></td>
      <td><input type="text" class="jec1-sub-tel" value="${esc(s.telefono || '')}" placeholder="Celular"></td>
      <td>
        <select class="jec1-sub-cond">
          <option value="DESIGNADO" ${s.condicion === 'DESIGNADO' ? 'selected' : ''}>DESIGNADO</option>
          <option value="ENCARGADO" ${s.condicion === 'ENCARGADO' ? 'selected' : ''}>ENCARGADO</option>
        </select>
      </td>
      <td><input type="text" inputmode="email" spellcheck="false" pattern="${JEC1_EMAIL_PATTERN}" title="${JEC1_EMAIL_TITLE}" class="jec1-sub-correo" value="${esc(s.correo || '')}" placeholder="correo@ejemplo.com"></td>
      <td style="text-align:center;"><button type="button" class="jec1-btn-del jec1-del-sub" title="Eliminar subdirector">🗑️</button></td>
    </tr>
  `).join('');
}

/**
 * Filtro estricto: Solo colegios pertenecientes al Modelo JEC
 */
export const isJecColegio = (c) => {
  if (!c) return false;
  return Boolean(
    c.esJec === true ||
    c.es_jec === true ||
    c.esJEC === true ||
    String(c.modelo || '').toUpperCase() === 'JEC' ||
    String(c.modalidad || '').toUpperCase().includes('JEC')
  );
};

export const getJecColegiosList = (state) => {
  const isUserAdmin = (typeof window !== 'undefined' && typeof window.isAdmin === 'function') ? window.isAdmin() : false;
  const uDoc = state?.currentUserRoleDoc ||
    (typeof window !== 'undefined' && window.state?.currentUserRoleDoc) ||
    (() => {
      try {
        const uid = (typeof window !== 'undefined' && window.currentUser?.uid);
        if (uid) {
          const raw = sessionStorage.getItem('agebre_user_doc_' + uid);
          if (raw) return JSON.parse(raw);
        }
      } catch (_) {}
      return null;
    })();
  const all = (!isUserAdmin && uDoc) ? getScopedColegios(state, uDoc, false) : (Array.isArray(state?.colegios) ? state.colegios : []);
  const filtered = all.filter(isJecColegio);
  return filtered.length > 0 ? filtered : all;
};

/**
 * Renderiza el formulario completo de la Ficha del 1er Monitoreo JEC
 */
export function renderJec1erForm(host, ft, state, dbNs, currentUser, navigate, isEditing = false) {
  if (!host) return;

  const colegiosList = getJecColegiosList(state);
  const scoreData = calculateJec1erScore();



    // Filas de Subdirectores dinámicas
    const subdirectoresRowsHtml = renderSubdirectoresRowsHtml(jec1erState.subdirectores);

    // Filas de Coordinadores Pedagógicos
    const coordPedagRowsHtml = jec1erState.coordPedag.map((c, idx) => `
    <tr data-cp-idx="${idx}">
      <td><input type="text" class="jec1-cp-nombres" value="${esc(c.nombres || '')}" placeholder="Apellidos y nombres"></td>
      <td><input type="text" class="jec1-cp-dni" value="${esc(c.dni || '')}" placeholder="DNI (8 dígitos)" maxlength="8"></td>
      <td><input type="text" class="jec1-cp-tel" value="${esc(c.telefono || '')}" placeholder="Celular"></td>
      <td><input type="text" class="jec1-cp-esp" value="${esc(c.especialidad || '')}" placeholder="Especialidad pedagógica"></td>
      <td><input type="text" inputmode="email" spellcheck="false" pattern="${JEC1_EMAIL_PATTERN}" title="${JEC1_EMAIL_TITLE}" class="jec1-cp-correo" value="${esc(c.correo || '')}" placeholder="correo@ejemplo.com"></td>
      <td><input type="text" class="jec1-cp-cp" value="${esc(c.cp || `CP ${idx + 1}`)}" placeholder="Ej: CP 01"></td>
      <td style="text-align:center;"><button type="button" class="jec1-btn-del jec1-del-cp" title="Eliminar fila">🗑️</button></td>
    </tr>
  `).join('');

    // Filas de Coordinadores de Tutoría
    const coordTutoriaRowsHtml = jec1erState.coordTutoria.map((c, idx) => `
    <tr data-ct-idx="${idx}">
      <td><input type="text" class="jec1-ct-nombres" value="${esc(c.nombres || '')}" placeholder="Apellidos y nombres"></td>
      <td><input type="text" class="jec1-ct-dni" value="${esc(c.dni || '')}" placeholder="DNI (8 dígitos)" maxlength="8"></td>
      <td><input type="text" class="jec1-ct-tel" value="${esc(c.telefono || '')}" placeholder="Celular"></td>
      <td><input type="text" class="jec1-ct-esp" value="${esc(c.especialidad || '')}" placeholder="Especialidad"></td>
      <td><input type="text" inputmode="email" spellcheck="false" pattern="${JEC1_EMAIL_PATTERN}" title="${JEC1_EMAIL_TITLE}" class="jec1-ct-correo" value="${esc(c.correo || '')}" placeholder="correo@ejemplo.com"></td>
      <td><input type="text" class="jec1-ct-ct" value="${esc(c.ct || `CT ${idx + 1}`)}" placeholder="Ej: CT 01"></td>
      <td style="text-align:center;"><button type="button" class="jec1-btn-del jec1-del-ct" title="Eliminar fila">🗑️</button></td>
    </tr>
  `).join('');

    // Filas de Compromisos de Mejora
    const compromisosRowsHtml = jec1erState.compromisos.map((c, idx) => `
    <tr data-comp-idx="${idx}">
      <td><input type="text" class="jec1-comp-aspecto" value="${esc(c.aspectoCritico || '')}" placeholder="Aspecto crítico identificado..."></td>
      <td><input type="text" class="jec1-comp-accion" value="${esc(c.accionMejora || '')}" placeholder="Acción de mejora / Acuerdo..."></td>
      <td><input type="text" class="jec1-comp-crono" value="${esc(c.cronograma || '')}" placeholder="Cronograma de cumplimiento..."></td>
      <td style="text-align:center;"><button type="button" class="jec1-btn-del jec1-del-comp" title="Eliminar fila">🗑️</button></td>
    </tr>
  `).join('');

    // Secciones activas considerando ediciones en la plantilla
    const activeSecs = getActiveJec1erSections(ft);
    const condSec = activeSecs.find(s => s.id?.includes('cond') || s.nombre?.toLowerCase().includes('condicion')) || activeSecs[0];
    const rubricSecs = activeSecs.filter(s => s !== condSec);

    // Renderizar 01 Aspecto: Condiciones (ítems Sí / No - Botones Circulares/Pills)
    const condicionesItemsHtml = (condSec?.items || JEC_1ER_CONDICIONES_ITEMS).map((it, idx) => {
      const condNum = idx + 1;
      const cCanonical = `c${condNum}`;
      const val = String(jec1erState.condiciones[it.id] || jec1erState.condiciones[cCanonical] || jec1erState.condiciones[`cond_${condNum}`] || '').toUpperCase();
      const hallazgo = jec1erState.condicionesHallazgos[it.id] || jec1erState.condicionesHallazgos[cCanonical] || jec1erState.condicionesHallazgos[`cond_${condNum}`] || '';
      return `
      <div class="jec1-item-row" data-cond-id="${it.id}">
        <div class="jec1-item-header">
          <div class="jec1-item-desc" style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;flex:1">
            <span class="jec1-item-num" style="margin-right:2px">${String(idx + 1).padStart(2, '0')}.</span>
            <span style="flex:1;min-width:200px">${esc(it.texto)}</span>
            <button type="button" class="btnToggleObs btnToggleEvidencia ${hallazgo ? 'has-content' : ''}" data-target-obs="evid_cond_${it.id}" data-target-evid="evid_cond_${it.id}" title="Describir observaciones o hallazgos">
              💬 Observación ${hallazgo ? '✓' : ''}
            </button>
          </div>
          <div class="jec1-opt-group">
            <button type="button" class="jec1-cond-btn ${val === 'SI' ? 'active-si' : ''}" data-cond-id="${it.id}" data-val="SI" title="Sí cumple la condición">
              SÍ
            </button>
            <button type="button" class="jec1-cond-btn ${val === 'NO' ? 'active-no' : ''}" data-cond-id="${it.id}" data-val="NO" title="No cumple la condición">
              NO
            </button>
            <button type="button" class="jec1-cond-btn ${val === 'NA' ? 'active-na' : ''}" data-cond-id="${it.id}" data-val="NA" title="No aplica (no suma ni resta)">
              NA
            </button>
          </div>
        </div>
        <div class="jec1-item-hallazgo itemObsWrap itemEvidenciaWrap" id="evid_cond_${it.id}" style="display:${hallazgo ? 'block' : 'none'};margin-top:6px">
          <input type="text" class="jec1-cond-hallazgo" data-cond-id="${it.id}" value="${esc(hallazgo)}" placeholder="${it.evidencia ? esc(it.evidencia) : 'Describa aquí los hallazgos u observaciones identificados...'}" style="width:100%;font-size:12px;padding:6px 10px;border:1.5px solid #CBD5E1;border-radius:6px;box-sizing:border-box">
        </div>
      </div>
    `;
    }).join('');

    // Renderizar Aspectos con Evaluación 1, 2, 3, NA (ítems dinámicos)
    let rubricItemCounter = 0;
    const aspectosPuntajeHtml = (rubricSecs.length > 0 ? rubricSecs : JEC_1ER_SECCIONES_PUNTAJE).map((sec, secIdx) => {
      let subtotalKey = `aspecto${secIdx + 2}`;
      if (sec.id === 'sec_aspecto_02') subtotalKey = 'aspecto2';
      else if (sec.id === 'sec_aspecto_03') subtotalKey = 'aspecto3';
      else if (sec.id === 'sec_aspecto_04') subtotalKey = 'aspecto4';
      else if (sec.id === 'sec_aspecto_05') subtotalKey = 'aspecto5';

      const subtotalVal = scoreData.subtotales[subtotalKey] || 0;
      const maxSec = sec.items.length * 3;

      const itemsHtml = sec.items.map((it) => {
        rubricItemCounter++;
        const itNum = (it.num !== undefined && it.num !== null && it.num >= 1 && it.num <= 37) ? it.num : rubricItemCounter;
        const canonicalId = `it_${String(itNum).padStart(2, '0')}`;
        const val = jec1erState.puntajes[it.id] !== undefined
          ? jec1erState.puntajes[it.id]
          : (jec1erState.puntajes[canonicalId] !== undefined
              ? jec1erState.puntajes[canonicalId]
              : (jec1erState.puntajes[`it_${itNum}`] !== undefined ? jec1erState.puntajes[`it_${itNum}`] : null));
        const hallazgo = jec1erState.puntajesHallazgos[it.id] || jec1erState.puntajesHallazgos[canonicalId] || jec1erState.puntajesHallazgos[`it_${itNum}`] || '';
        // Las opciones numéricas empiezan desde el 1 correlativamente hasta el último (01..37)
        const numVal = (it.num !== undefined && it.num !== null && it.num >= 1 && it.num <= 37 && it.num === rubricItemCounter)
          ? it.num
          : rubricItemCounter;
        return `
        <div class="jec1-item-row" data-item-id="${it.id}">
          <div class="jec1-item-header">
            <div class="jec1-item-desc" style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;flex:1">
              <span class="jec1-item-num" style="margin-right:2px">${String(numVal).padStart(2, '0')}.</span>
              <span style="flex:1;min-width:200px">${esc(it.texto)}</span>
              <button type="button" class="btnToggleObs btnToggleEvidencia ${hallazgo ? 'has-content' : ''}" data-target-obs="evid_item_${it.id}" data-target-evid="evid_item_${it.id}" title="Describir observaciones o hallazgos">
                💬 Observación ${hallazgo ? '✓' : ''}
              </button>
            </div>
            <div class="jec1-opt-group">
              <button type="button" class="jec1-circle-btn ${String(val) === '1' ? 'active-1' : ''}" data-item-id="${it.id}" data-val="1" title="1: Nivel Inicio (1 punto)">
                1
              </button>
              <button type="button" class="jec1-circle-btn ${String(val) === '2' ? 'active-2' : ''}" data-item-id="${it.id}" data-val="2" title="2: Nivel Proceso (2 puntos)">
                2
              </button>
              <button type="button" class="jec1-circle-btn ${String(val) === '3' ? 'active-3' : ''}" data-item-id="${it.id}" data-val="3" title="3: Nivel Logrado (3 puntos)">
                3
              </button>
              <button type="button" class="jec1-circle-btn ${String(val) === 'NA' ? 'active-na' : ''}" data-item-id="${it.id}" data-val="NA" title="NA: No Aplica (0 puntos)">
                NA
              </button>
            </div>
          </div>
          <div class="jec1-item-hallazgo itemObsWrap itemEvidenciaWrap" id="evid_item_${it.id}" style="display:${hallazgo ? 'block' : 'none'};margin-top:6px">
            <input type="text" class="jec1-item-hallazgo-input" data-item-id="${it.id}" value="${esc(hallazgo)}" placeholder="${it.evidencia ? esc(it.evidencia) : 'Describa aquí los hallazgos u observaciones identificados...'}" style="width:100%;font-size:12px;padding:6px 10px;border:1.5px solid #CBD5E1;border-radius:6px;box-sizing:border-box">
          </div>
        </div>
      `;
      }).join('');

      return `
      <div class="jec1-section-card" data-sec-id="${sec.id}">
        <div class="jec1-section-header">
          <h4 class="jec1-section-title">
            <span>🔹</span> ${esc(sec.nombre)}
          </h4>
          <span class="formSecCount" id="subtotal_${sec.id}" style="font-weight:700; color:#0284c7; background:#e0f2fe; padding:0.3rem 0.75rem; border-radius:6px;">
            Subtotal: ${subtotalVal} / ${maxSec} pts
          </span>
        </div>
        <div class="jec1-section-body">
          ${itemsHtml}
        </div>
      </div>
    `;
    }).join('');

    // Nivel badge css class
    const nivelCssClass = scoreData.nivelInfo.nivel === 'LOGRADO'
      ? 'jec1-level-logrado'
      : (scoreData.nivelInfo.nivel === 'PROCESO' ? 'jec1-level-proceso' : 'jec1-level-inicio');

    host.innerHTML = `
    <div class="jec1-wrapper">
      <form id="regForm" data-visita="1" data-momento="1" autocomplete="off" class="jecFormContainer" style="max-width:1120px;margin:0 auto">
        ${renderJecVisitaSelectorHtml(1)}
        <!-- ─── BARRA FLOTANTE DE NIVEL DE LOGRO EN TIEMPO REAL (ESTILO JEC 2DO MOMENTO) ─── -->
        <div class="panel jecLiveHeader" id="jec1_live_header" style="position:sticky;top:104px;z-index:25;background:var(--surface,#ffffff);border-left:5px solid ${scoreData.nivelInfo.color};box-shadow:var(--shadow-md, 0 4px 12px rgba(0,0,0,0.06));margin-bottom:20px;padding:12px 18px;border-radius:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
            <div>
              <div style="display:flex;align-items:center;gap:8px">
                <span style="font-size:20px">🏫</span>
                <h2 style="margin:0;font-size:16px;font-weight:700;color:var(--ink,#0f172a)">
                  ${esc(ft?.nombre || 'Monitoreo a la Implementación del Modelo JEC')}
                </h2>
              </div>
              <p style="margin:2px 0 0;font-size:12px;color:var(--ink-soft,#64748b)">
                Modelo de Servicio Educativo Jornada Escolar Completa · UGEL 03 · AGEBRE
              </p>
            </div>

            <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
              <div style="text-align:right">
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--ink-soft,#64748b);letter-spacing:0.04em">
                  Nivel de Implementación MSE JEC
                </div>
                <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:2px">
                  <span class="badge" id="jec1_live_badge" style="font-size:13px;padding:4px 12px;font-weight:700;background:${scoreData.nivelInfo.color};color:#ffffff;border-radius:4px">
                    ${esc(scoreData.nivelInfo.nivel)}
                  </span>
                  <strong style="font-size:14px;color:var(--ink,#0f172a)" id="jec1_live_count_text">
                    ${scoreData.puntajeTotal} / 111 pts (${Math.round((scoreData.puntajeTotal / 111) * 100)}%)
                  </strong>
                </div>
              </div>
              <div style="width:160px">
                <div class="barTrack" style="height:10px;border-radius:5px;background:#e2e8f0;overflow:hidden" title="${scoreData.puntajeTotal} de 111 puntos">
                  <div class="barFill" id="jec1_live_progress_bar" style="width:${Math.min(100, Math.round((scoreData.puntajeTotal / 111) * 100))}%;height:10px;border-radius:5px;background:${scoreData.nivelInfo.color};transition:width 0.3s ease, background 0.3s ease"></div>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--ink-soft,#64748b);margin-top:2px">
                  <span>1-56 Inicio</span>
                  <span>57-83 Proceso</span>
                  <span>84-111 Logrado</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- I. DATOS GENERALES DE LA IE -->
        <div class="jec1-section-card">
          <div class="jec1-section-header">
            <h3 class="jec1-section-title">I. DATOS GENERALES DE LA IE</h3>
          </div>
          <div class="jec1-section-body">
            <div style="background:linear-gradient(135deg, rgba(2,132,199,0.06), rgba(14,165,233,0.02));padding:12px 14px;border-radius:8px;border:1px solid rgba(2,132,199,0.25);margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
              <div>
                <span style="font-size:11px;font-weight:700;color:#0284c7;text-transform:uppercase;letter-spacing:0.5px;display:block">
                  Especialista Responsable de Monitoreo JEC:
                </span>
                <strong style="font-size:14.5px;color:#0f172a">${esc(ESPECIALISTA_JEC_OFICIAL.nombresApellidos)}</strong>
                <span style="font-size:12px;color:#64748b;margin-left:6px">(${esc(ESPECIALISTA_JEC_OFICIAL.cargo)} · AGEBRE – UGEL 03)</span>
              </div>
              <span class="badge" style="background:#0284c7;color:#fff;font-size:11px;padding:3px 9px;font-weight:700">MSE JEC</span>
            </div>

            <div class="jec1-grid-2">
              <div class="jec1-form-group">
                <label for="jec1_ie_nombre">Número y/o nombre de la Institución Educativa *</label>
                <div class="ieSearchWrap" id="jec1_ie_search_wrap" style="position:relative">
                  <input type="text" id="jec1_ie_nombre" class="jec1-input" value="${esc(jec1erState.colegioNombre)}" placeholder="Buscar IE por nombre o código modular (UGEL 03)..." required autocomplete="off" style="font-weight:600">
                  <div class="ieDropdown" id="jec1_ie_dropdown" style="display:none;position:absolute;top:100%;left:0;right:0;z-index:100;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;max-height:240px;overflow-y:auto;box-shadow:0 6px 16px rgba(0,0,0,0.12)"></div>
                </div>
                <span id="jec1_colegio_hint" style="display:${jec1erState.colegioNombre ? 'block' : 'none'};font-size:11.5px;color:#0284c7;margin-top:4px">
                  ${jec1erState.colegioNombre ? `✓ Vinculado al padrón JEC: ${esc(jec1erState.colegioNombre)} · ${esc(jec1erState.red || 'UGEL 03')} · Cód: ${esc(jec1erState.codModular || '—')}` : ''}
                </span>
              </div>

              <div class="jec1-form-group">
                <label for="jec1_cod_modular">Código Modular (7 dígitos) *</label>
                <input type="text" id="jec1_cod_modular" class="jec1-input" placeholder="Ej: 0334680" maxlength="7" value="${esc(jec1erState.codModular || '')}" required style="font-weight:700;letter-spacing:1px">
                <input type="hidden" id="jec1_cod_modular_hidden" value="${esc(jec1erState.codModular || '')}">
              </div>
            </div>

            <div class="jec1-grid-4">
              <div class="jec1-form-group">
                <label for="jec1_ugel">UGEL</label>
                <input type="text" id="jec1_ugel" class="jec1-input" value="${esc(jec1erState.ugel || '03')}" readonly>
              </div>
              <div class="jec1-form-group">
                <label for="jec1_red">RED</label>
                <input type="text" id="jec1_red" class="jec1-input" value="${esc(jec1erState.red)}" placeholder="Ej: RED 05">
              </div>
              <div class="jec1-form-group">
                <label for="jec1_fecha">Fecha de visita *</label>
                <input type="date" id="jec1_fecha" class="jec1-input" value="${esc(jec1erState.fecha || todayStr())}" required>
              </div>
              <div class="jec1-form-group">
                <label for="jec1_secciones">Secciones</label>
                <input type="number" id="jec1_secciones" class="jec1-input" min="1" value="${esc(jec1erState.secciones)}" placeholder="N° secciones">
              </div>
            </div>

            <div class="jec1-grid-3">
              <div class="jec1-form-group">
                <label for="jec1_estudiantes">Cantidad Estudiantes</label>
                <input type="number" id="jec1_estudiantes" class="jec1-input" min="0" value="${esc(jec1erState.estudiantes)}" placeholder="N° estudiantes">
              </div>
              <div class="jec1-form-group">
                <label for="jec1_docentes">Cantidad Docentes</label>
                <input type="number" id="jec1_docentes" class="jec1-input" min="0" value="${esc(jec1erState.docentes)}" placeholder="N° docentes">
              </div>
              <div class="jec1-form-group">
                <label>¿La IE implementa Secundaria con Formación Técnica? *</label>
                <div class="jec1-radio-group" style="align-self:flex-start; margin-top:2px;">
                  <label class="jec1-radio-label ${jec1erState.secundariaTecnica === 'SI' ? 'active-si' : ''}">
                    <input type="radio" name="jec1_tecnica" value="SI" ${jec1erState.secundariaTecnica === 'SI' ? 'checked' : ''}> SÍ
                  </label>
                  <label class="jec1-radio-label ${jec1erState.secundariaTecnica === 'NO' ? 'active-no' : ''}">
                    <input type="radio" name="jec1_tecnica" value="NO" ${jec1erState.secundariaTecnica === 'NO' ? 'checked' : ''}> NO
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- II. DATOS DEL DIRECTOR (A) -->
        <div class="jec1-section-card">
          <div class="jec1-section-header">
            <h3 class="jec1-section-title">II. DATOS DEL DIRECTOR (A)</h3>
          </div>
          <div class="jec1-section-body">
            <div class="jec1-grid-3">
              <div class="jec1-form-group" style="grid-column: span 2;">
                <label for="jec1_dir_nombres">Nombres y Apellidos *</label>
                <input type="text" id="jec1_dir_nombres" class="jec1-input" value="${esc(jec1erState.director.nombres)}" placeholder="Apellidos y nombres del directivo">
              </div>
              <div class="jec1-form-group">
                <label for="jec1_dir_dni">DNI</label>
                <input type="text" id="jec1_dir_dni" class="jec1-input" maxlength="8" value="${esc(jec1erState.director.dni)}" placeholder="DNI (8 dígitos)">
              </div>
            </div>
            <div class="jec1-grid-3">
              <div class="jec1-form-group">
                <label for="jec1_dir_tel">Teléfono</label>
                <input type="text" id="jec1_dir_tel" class="jec1-input" value="${esc(jec1erState.director.telefono)}" placeholder="Celular de contacto">
              </div>
              <div class="jec1-form-group">
                <label for="jec1_dir_cond">Condición</label>
                <select id="jec1_dir_cond" class="jec1-select">
                  <option value="DESIGNADO" ${jec1erState.director.condicion === 'DESIGNADO' ? 'selected' : ''}>DESIGNADO</option>
                  <option value="ENCARGADO" ${jec1erState.director.condicion === 'ENCARGADO' ? 'selected' : ''}>ENCARGADO</option>
                </select>
              </div>
              <div class="jec1-form-group">
                <label for="jec1_dir_correo">Correo Electrónico</label>
                <input type="text" inputmode="email" spellcheck="false" pattern="${JEC1_EMAIL_PATTERN}" title="${JEC1_EMAIL_TITLE}" id="jec1_dir_correo" class="jec1-input" value="${esc(jec1erState.director.correo)}" placeholder="correo@ejemplo.com">
              </div>
            </div>
          </div>
        </div>

        <!-- III. DATOS DE LOS SUB DIRECTORES -->
        <div class="jec1-section-card">
          <div class="jec1-section-header">
            <h3 class="jec1-section-title">III. DATOS DE LOS SUB DIRECTORES</h3>
          </div>
          <div class="jec1-section-body">
            <div class="jec1-table-wrapper">
              <table class="jec1-table" id="jec1_subdirectores_table">
                <thead>
                  <tr>
                    <th style="width:30%;">Nombres y Apellidos</th>
                    <th style="width:15%;">DNI</th>
                    <th style="width:15%;">Teléfono</th>
                    <th style="width:15%;">Condición</th>
                    <th style="width:20%;">Correo</th>
                    <th style="width:5%; text-align:center;">Acción</th>
                  </tr>
                </thead>
                <tbody id="jec1_subdirectores_tbody">
                  ${subdirectoresRowsHtml}
                </tbody>
              </table>
            </div>
            <button type="button" class="jec1-btn-add" id="jec1_btn_add_sub">
              <span>➕</span> Agregar Subdirector
            </button>
          </div>
        </div>

        <!-- IV. DATOS DE LOS COORDINADORES -->
        <div class="jec1-section-card">
          <div class="jec1-section-header">
            <h3 class="jec1-section-title">IV. DATOS DE LOS COORDINADORES</h3>
          </div>
          <div class="jec1-section-body">
            <!-- a. PEDAGÓGICOS -->
            <h4 style="font-size:0.9rem; font-weight:800; color:#0369a1; text-transform:uppercase; margin:0.5rem 0;">a. PEDAGÓGICOS</h4>
            <div class="jec1-table-wrapper">
              <table class="jec1-table" id="jec1_coord_pedag_table">
                <thead>
                  <tr>
                    <th style="width:25%;">Nombres y Apellidos</th>
                    <th style="width:12%;">DNI</th>
                    <th style="width:13%;">Teléfono</th>
                    <th style="width:20%;">Especialidad</th>
                    <th style="width:18%;">Correo</th>
                    <th style="width:7%;">CP</th>
                    <th style="width:5%; text-align:center;">Acción</th>
                  </tr>
                </thead>
                <tbody id="jec1_coord_pedag_tbody">
                  ${coordPedagRowsHtml}
                </tbody>
              </table>
            </div>
            <button type="button" class="jec1-btn-add" id="jec1_btn_add_cp" style="margin-bottom:1.5rem;">
              <span>➕</span> Agregar Coordinador Pedagógico
            </button>

            <!-- b. TUTORÍA -->
            <h4 style="font-size:0.9rem; font-weight:800; color:#0369a1; text-transform:uppercase; margin:1.25rem 0 0.5rem 0;">b. TUTORÍA</h4>
            <div class="jec1-table-wrapper">
              <table class="jec1-table" id="jec1_coord_tutoria_table">
                <thead>
                  <tr>
                    <th style="width:25%;">Nombres y Apellidos</th>
                    <th style="width:12%;">DNI</th>
                    <th style="width:13%;">Teléfono</th>
                    <th style="width:20%;">Especialidad</th>
                    <th style="width:18%;">Correo</th>
                    <th style="width:7%;">CT</th>
                    <th style="width:5%; text-align:center;">Acción</th>
                  </tr>
                </thead>
                <tbody id="jec1_coord_tutoria_tbody">
                  ${coordTutoriaRowsHtml}
                </tbody>
              </table>
            </div>
            <button type="button" class="jec1-btn-add" id="jec1_btn_add_ct">
              <span>➕</span> Agregar Coordinador de Tutoría
            </button>
          </div>
        </div>

        <!-- 01 ASPECTO: CONDICIONES (EVALUACIÓN SÍ / NO) -->
        <div class="jec1-section-card">
          <div class="jec1-section-header">
            <h3 class="jec1-section-title">
              <span>📋</span> 01 ASPECTO: CONDICIONES (VERIFICACIÓN INICIAL)
            </h3>
            <span class="formSecCount" id="jec1_cond_resumen" style="font-weight:700; color:#15803d; background:#dcfce7; padding:0.3rem 0.75rem; border-radius:6px;">
              ${jec1CondResumenText(scoreData.condSi, scoreData.condNa, scoreData.totalCondiciones)}
            </span>
          </div>
          <div class="jec1-section-body">
            <p style="font-size:0.85rem; color:#64748b; margin-top:0; margin-bottom:1rem;">
              Verificación de condiciones iniciales para el adecuado inicio del año escolar en el Modelo JEC. Evaluación: <strong>SÍ</strong>, <strong>NO</strong> o <strong>NA</strong> (No aplica: no se cuenta como cumplida ni como no cumplida).
            </p>
            ${condicionesItemsHtml}
          </div>
        </div>

        <!-- 4 ASPECTOS DE EVALUACIÓN CON PUNTAJE (37 ÍTEMS - ESCALA 1, 2, 3, NA) -->
        ${aspectosPuntajeHtml}

        <!-- VI. ESCALA DE VALORACIÓN (IMAGE 2) -->
        <div class="jec1-scale-card">
          <div class="jec1-scale-header">
            VI. ESCALA DE VALORACIÓN
          </div>
          <table class="jec1-scale-table">
            <thead>
              <tr>
                <th style="width:20%;">VALORACIÓN</th>
                <th style="width:25%;">RANGO DE PUNTOS</th>
                <th style="width:55%;">DESCRIPCIÓN</th>
              </tr>
            </thead>
            <tbody>
              <tr id="scale_row_inicio" class="jec1-scale-row ${scoreData.nivelInfo.nivel === 'INICIO' ? 'active-scale-row' : ''}">
                <td><strong style="color:#b91c1c;">INICIO</strong></td>
                <td>De 1 a 56 puntos</td>
                <td>La IE cumple con algunos de los ítems establecidos.</td>
              </tr>
              <tr id="scale_row_proceso" class="jec1-scale-row ${scoreData.nivelInfo.nivel === 'PROCESO' ? 'active-scale-row' : ''}">
                <td><strong style="color:#b45309;">PROCESO</strong></td>
                <td>De 57 a 83 puntos</td>
                <td>La IE cumple con más de la mitad de los ítems establecidos.</td>
              </tr>
              <tr id="scale_row_logrado" class="jec1-scale-row ${scoreData.nivelInfo.nivel === 'LOGRADO' ? 'active-scale-row' : ''}">
                <td><strong style="color:#15803d;">LOGRADO</strong></td>
                <td>De 84 a 111 puntos</td>
                <td>La IE cumple con la mayoría de los ítems establecidos.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- VII. RECOMENDACIONES (IMAGE 2) -->
        <div class="jec1-section-card">
          <div class="jec1-section-header">
            <h3 class="jec1-section-title">VII. RECOMENDACIONES</h3>
          </div>
          <div class="jec1-section-body">
            <textarea id="jec1_recomendaciones" class="jec1-recomendaciones-box" placeholder="Consigne aquí las recomendaciones técnicas y pedagógicas para la IE...">${esc(jec1erState.recomendaciones)}</textarea>
          </div>
        </div>

        <!-- VIII. COMPROMISO DE MEJORA (IMAGE 2) -->
        <div class="jec1-section-card">
          <div class="jec1-section-header">
            <h3 class="jec1-section-title">VIII. COMPROMISO DE MEJORA</h3>
          </div>
          <div class="jec1-section-body">
            <div class="jec1-table-wrapper">
              <table class="jec1-table" id="jec1_compromisos_table">
                <thead>
                  <tr>
                    <th style="width:35%;">Aspecto crítico identificado</th>
                    <th style="width:40%;">Acción de mejora (Acuerdo)</th>
                    <th style="width:20%;">Cronograma de cumplimiento</th>
                    <th style="width:5%; text-align:center;">Acción</th>
                  </tr>
                </thead>
                <tbody id="jec1_compromisos_tbody">
                  ${compromisosRowsHtml}
                </tbody>
              </table>
            </div>
            <button type="button" class="jec1-btn-add" id="jec1_btn_add_comp">
              <span>➕</span> Agregar Compromiso de Mejora
            </button>
          </div>
        </div>

        <!-- ─── BARRA INFERIOR FIJA FLOTANTE (ESTILO GESTIÓN ESCOLAR / JEC 2DO MOMENTO) ─── -->
        <div class="formBottomBar">
          <div class="regProgressBadge" id="regProgressBadge">
            Avance: <strong>${scoreData.totalItemsRespondidos + (scoreData.condSi + scoreData.condNo + scoreData.condNa)} de 44</strong> ítems respondidos (${Math.round(((scoreData.totalItemsRespondidos + (scoreData.condSi + scoreData.condNo + scoreData.condNa)) / 44) * 100)}%)
          </div>
          <button type="button" class="btn secondary" id="cancelFormBtn">Cancelar</button>
          <button type="submit" class="btn" id="saveFormBtn">${isEditing ? 'Actualizar Ficha JEC (1er Momento)' : 'Guardar Ficha JEC (1er Momento)'}</button>
        </div>
      </form>
    </div>
  `;

  // Enganchar interactividad completa
  attachJec1erEvents(host, ft, state, currentUser, navigate, isEditing);
}

/**
 * Conecta todos los eventos de interacción y cálculo reactivo
 */
function attachJec1erEvents(host, ft, state, currentUser, navigate, isEditing) {
  // 1. Elementos de cabecera y búsqueda
  const ieInput = host.querySelector('#jec1_ie_nombre');
  const dropdown = host.querySelector('#jec1_ie_dropdown');
  const hint = host.querySelector('#jec1_colegio_hint');
  const modInput = host.querySelector('#jec1_cod_modular');
  const modHidden = host.querySelector('#jec1_cod_modular_hidden');
  const ugelInput = host.querySelector('#jec1_ugel');
  const redInput = host.querySelector('#jec1_red');
  const dirNombres = host.querySelector('#jec1_dir_nombres');
  const dirDni = host.querySelector('#jec1_dir_dni');
  const dirTel = host.querySelector('#jec1_dir_tel');
  const dirCond = host.querySelector('#jec1_dir_cond');
  const dirCorreo = host.querySelector('#jec1_dir_correo');
  const subTbody = host.querySelector('#jec1_subdirectores_tbody');

  const syncModularFromCode = (code) => {
    const raw = String(code || '').replace(/\D/g, '').slice(0, 7);
    if (modInput) modInput.value = raw;
    if (modHidden) modHidden.value = raw;
    jec1erState.codModular = raw;
  };

  if (modInput) {
    modInput.addEventListener('input', () => {
      const clean = modInput.value.replace(/\D/g, '').slice(0, 7);
      modInput.value = clean;
      if (modHidden) modHidden.value = clean;
      jec1erState.codModular = clean;

      if (clean.length === 7) {
        const list = getJecColegiosList(state);
        const matched = list.find(c => {
          const cCode = cleanTextCode(c.codigoModular || c.codModular || c.codigoLocal || '');
          return cCode === clean;
        });
        if (matched && matched.id !== jec1erState.colegioId) {
          onSelectColegio(matched);
        }
      }
    });

    modInput.addEventListener('paste', (e) => {
      e.preventDefault();
      const pasted = (e.clipboardData || window.clipboardData).getData('text');
      const clean = String(pasted || '').replace(/\D/g, '').slice(0, 7);
      syncModularFromCode(clean);
      if (clean.length === 7) {
        const list = getJecColegiosList(state);
        const matched = list.find(c => {
          const cCode = cleanTextCode(c.codigoModular || c.codModular || c.codigoLocal || '');
          return cCode === clean;
        });
        if (matched && matched.id !== jec1erState.colegioId) {
          onSelectColegio(matched);
        }
      }
    });
  }

  // Filtro estricto de colegios JEC usando el helper modular
  const getJecColegios = () => getJecColegiosList(state);

  const onSelectColegio = (col) => {
    if (!col) return;
    const ieName = col.ie || col.nombre || '';
    const codMod = cleanTextCode(col.codigoModular || col.codModular || col.codigoLocal || '');
    const rawRed = col.red || col.rei || '';
    const redStr = rawRed ? ('RED ' + String(rawRed).replace(/\D/g, '').padStart(2, '0')) : '';

    jec1erState.colegioId = col.id || '';
    jec1erState.colegioNombre = ieName;
    jec1erState.codModular = codMod;
    jec1erState.red = redStr;
    jec1erState.ugel = '03';

    if (ieInput) ieInput.value = ieName;
    syncModularFromCode(codMod);
    if (redInput) redInput.value = redStr;
    if (ugelInput) ugelInput.value = '03';

    if (hint) {
      hint.style.display = 'block';
      hint.textContent = `✓ Vinculado al padrón JEC: ${ieName} · ${redStr || 'UGEL 03'} · Cód: ${codMod || '—'}`;
    }

    // Buscar Director y Sub-directores en Directorio activo y en datos del colegio
    let dirData = {
      nombres: '',
      dni: '',
      telefono: '',
      condicion: 'DESIGNADO',
      correo: ''
    };
    let subList = [];

    try {
      const { director: dirActivo, subdirectores: subsActivos } = getDirectivosActivosForColegio(state, col.id, col.codigoLocal, col.codigoModular || col.codModular);

      if (dirActivo) {
        dirData.nombres = dirActivo.apellidosNombres || '';
        dirData.dni = cleanTextCode(dirActivo.dni || '');
        dirData.telefono = cleanTextCode(dirActivo.telefono || '');
        dirData.condicion = (dirActivo.condicion === 'E' || String(dirActivo.cargo || '').toUpperCase().includes('ENCARG')) ? 'ENCARGADO' : 'DESIGNADO';
        dirData.correo = dirActivo.correo || '';
      } else if (col.director) {
        const colDir = typeof col.director === 'object' ? col.director : { nombre: col.director };
        dirData.nombres = colDir.nombre || colDir.apellidosNombres || '';
        dirData.dni = cleanTextCode(colDir.dni || '');
        dirData.telefono = cleanTextCode(colDir.telefono || '');
        dirData.condicion = (colDir.condicion && String(colDir.condicion).toUpperCase().includes('ENCARG')) ? 'ENCARGADO' : 'DESIGNADO';
        dirData.correo = colDir.correo || '';
      }

      if (Array.isArray(subsActivos) && subsActivos.length > 0) {
        subList = subsActivos.map(s => ({
          nombres: s.apellidosNombres || s.nombres || '',
          dni: cleanTextCode(s.dni || ''),
          telefono: cleanTextCode(s.telefono || ''),
          condicion: (s.condicion === 'E' || String(s.cargo || '').toUpperCase().includes('ENCARG')) ? 'ENCARGADO' : 'DESIGNADO',
          correo: s.correo || ''
        }));
      } else if (col.subDirector && col.subDirector.nombre) {
        subList = [{
          nombres: col.subDirector.nombre,
          dni: cleanTextCode(col.subDirector.dni || ''),
          telefono: cleanTextCode(col.subDirector.telefono || ''),
          condicion: (col.subDirector.condicion && String(col.subDirector.condicion).toUpperCase().includes('ENCARG')) ? 'ENCARGADO' : 'DESIGNADO',
          correo: col.subDirector.correo || ''
        }];
      } else if (Array.isArray(col.subdirectores) && col.subdirectores.length > 0) {
        subList = col.subdirectores.map(s => ({
          nombres: s.nombre || s.nombres || s.apellidosNombres || '',
          dni: cleanTextCode(s.dni || ''),
          telefono: cleanTextCode(s.telefono || ''),
          condicion: String(s.condicion || '').toUpperCase().includes('ENCARG') ? 'ENCARGADO' : 'DESIGNADO',
          correo: s.correo || ''
        }));
      }
    } catch (e) {
      console.warn('[JEC 1er] Error resolviendo directivos para el colegio:', e);
    }

    // Asignar al estado y UI del Director
    jec1erState.director = dirData;
    if (dirNombres) dirNombres.value = dirData.nombres;
    if (dirDni) dirDni.value = dirData.dni;
    if (dirTel) dirTel.value = dirData.telefono;
    if (dirCond) dirCond.value = dirData.condicion;
    if (dirCorreo) dirCorreo.value = dirData.correo;

    // Actualizar Subdirectores en estado y re-renderizar tabla de subdirectores
    if (subList.length === 0) {
      subList = [{ nombres: '', dni: '', telefono: '', condicion: 'DESIGNADO', correo: '' }];
    }
    jec1erState.subdirectores = subList;
    if (subTbody) {
      subTbody.innerHTML = renderSubdirectoresRowsHtml(subList);
    }
  };

  if (ieInput && dropdown) {
    const showDropdown = () => {
      const q = normalizeText(ieInput.value);
      const list = getJecColegiosList(state);
      const matches = list.filter(c => {
        if (!q) return true;
        const name = normalizeText(c.ie || c.nombre || '');
        const cod = normalizeText(c.codigoModular || c.codModular || c.codigoLocal || '');
        const red = normalizeText(c.red || c.rei || '');
        return name.includes(q) || cod.includes(q) || red.includes(q);
      }).slice(0, 30);

      if (!matches.length) {
        dropdown.style.display = 'none';
        return;
      }

      dropdown.innerHTML = matches.map((c, idx) => {
        const cNom = c.ie || c.nombre || '';
        const cCod = c.codigoModular || c.codModular || c.codigoLocal || '';
        const cRed = (c.red || c.rei) ? `RED ${String(c.red || c.rei).replace(/\D/g, '').padStart(2, '0')}` : '';
        const dirNom = c.director?.nombre || c.director?.apellidosNombres || (typeof c.director === 'string' ? c.director : '');
        const cDir = dirNom ? `Dir: ${dirNom}` : '';
        return `
          <div class="jec1-search-item" data-match-idx="${idx}" style="padding:9px 12px;cursor:pointer;border-bottom:1px solid #e2e8f0;background:#ffffff">
            <div style="font-weight:700; color:#0f172a; font-size:0.88rem;">${esc(cNom)}</div>
            <div style="font-size:0.78rem; color:#64748b; margin-top:2px; display:flex; gap:8px;">
              <span>Cód: <strong>${esc(cCod)}</strong></span>
              ${cRed ? `<span>· ${esc(cRed)}</span>` : ''}
              ${cDir ? `<span>· ${esc(cDir)}</span>` : ''}
            </div>
          </div>
        `;
      }).join('');

      dropdown.style.display = 'block';

      dropdown.querySelectorAll('.jec1-search-item').forEach(item => {
        item.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const idx = Number(item.dataset.matchIdx);
          const col = matches[idx];
          if (col) {
            onSelectColegio(col);
          }
          dropdown.style.display = 'none';
        });
      });
    };

    ieInput.addEventListener('input', showDropdown);
    ieInput.addEventListener('focus', () => { if (!ieInput.value) showDropdown(); });
    ieInput.addEventListener('blur', () => {
      setTimeout(() => { if (dropdown) dropdown.style.display = 'none'; }, 250);
    });

    const tryMatchDirect = () => {
      const val = normalizeText(ieInput.value);
      if (!val) return;
      const list = getJecColegiosList(state);
      const matched = list.find(c => {
        const nom = normalizeText(c.nombre || c.ie || '');
        const cod = normalizeText(c.codigoModular || c.codModular || c.codigoLocal || '');
        return nom === val || cod === val;
      });
      if (matched) {
        onSelectColegio(matched);
        if (dropdown) dropdown.style.display = 'none';
      }
    };
    ieInput.addEventListener('change', tryMatchDirect);
  }

  // 2. Radio Secundaria Técnica
  const tecnicaRadios = host.querySelectorAll('input[name="jec1_tecnica"]');
  tecnicaRadios.forEach(r => {
    r.addEventListener('change', () => {
      jec1erState.secundariaTecnica = r.value;
      const labels = r.closest('.jec1-radio-group').querySelectorAll('.jec1-radio-label');
      labels.forEach(l => l.classList.remove('active-si', 'active-no'));
      if (r.value === 'SI') r.parentElement.classList.add('active-si');
      else r.parentElement.classList.add('active-no');
    });
  });

  // 3. Tablas Dinámicas: Subdirectores
  const btnAddSub = host.querySelector('#jec1_btn_add_sub');
  if (btnAddSub && subTbody) {
    btnAddSub.addEventListener('click', () => {
      const idx = subTbody.children.length;
      const tr = document.createElement('tr');
      tr.dataset.subIdx = idx;
      tr.innerHTML = `
        <td><input type="text" class="jec1-sub-nombres" placeholder="Apellidos y nombres completos"></td>
        <td><input type="text" class="jec1-sub-dni" placeholder="DNI (8 dígitos)" maxlength="8"></td>
        <td><input type="text" class="jec1-sub-tel" placeholder="Celular"></td>
        <td>
          <select class="jec1-sub-cond">
            <option value="DESIGNADO">DESIGNADO</option>
            <option value="ENCARGADO">ENCARGADO</option>
          </select>
        </td>
        <td><input type="text" inputmode="email" spellcheck="false" pattern="${JEC1_EMAIL_PATTERN}" title="${JEC1_EMAIL_TITLE}" class="jec1-sub-correo" placeholder="correo@ejemplo.com"></td>
        <td style="text-align:center;"><button type="button" class="jec1-btn-del jec1-del-sub" title="Eliminar subdirector">🗑️</button></td>
      `;
      subTbody.appendChild(tr);
    });

    subTbody.addEventListener('click', (e) => {
      if (e.target && e.target.classList.contains('jec1-del-sub')) {
        e.target.closest('tr').remove();
      }
    });
  }

  // 4. Tablas Dinámicas: Coordinadores Pedagógicos
  const cpTbody = host.querySelector('#jec1_coord_pedag_tbody');
  const btnAddCp = host.querySelector('#jec1_btn_add_cp');
  if (btnAddCp && cpTbody) {
    btnAddCp.addEventListener('click', () => {
      const idx = cpTbody.children.length;
      const tr = document.createElement('tr');
      tr.dataset.cpIdx = idx;
      tr.innerHTML = `
        <td><input type="text" class="jec1-cp-nombres" placeholder="Apellidos y nombres"></td>
        <td><input type="text" class="jec1-cp-dni" placeholder="DNI (8 dígitos)" maxlength="8"></td>
        <td><input type="text" class="jec1-cp-tel" placeholder="Celular"></td>
        <td><input type="text" class="jec1-cp-esp" placeholder="Especialidad pedagógica"></td>
        <td><input type="text" inputmode="email" spellcheck="false" pattern="${JEC1_EMAIL_PATTERN}" title="${JEC1_EMAIL_TITLE}" class="jec1-cp-correo" placeholder="correo@ejemplo.com"></td>
        <td><input type="text" class="jec1-cp-cp" value="CP ${idx + 1}" placeholder="Ej: CP 01"></td>
        <td style="text-align:center;"><button type="button" class="jec1-btn-del jec1-del-cp" title="Eliminar fila">🗑️</button></td>
      `;
      cpTbody.appendChild(tr);
    });

    cpTbody.addEventListener('click', (e) => {
      if (e.target && e.target.classList.contains('jec1-del-cp')) {
        e.target.closest('tr').remove();
      }
    });
  }

  // 5. Tablas Dinámicas: Coordinadores de Tutoría
  const ctTbody = host.querySelector('#jec1_coord_tutoria_tbody');
  const btnAddCt = host.querySelector('#jec1_btn_add_ct');
  if (btnAddCt && ctTbody) {
    btnAddCt.addEventListener('click', () => {
      const idx = ctTbody.children.length;
      const tr = document.createElement('tr');
      tr.dataset.ctIdx = idx;
      tr.innerHTML = `
        <td><input type="text" class="jec1-ct-nombres" placeholder="Apellidos y nombres"></td>
        <td><input type="text" class="jec1-ct-dni" placeholder="DNI (8 dígitos)" maxlength="8"></td>
        <td><input type="text" class="jec1-ct-tel" placeholder="Celular"></td>
        <td><input type="text" class="jec1-ct-esp" placeholder="Especialidad"></td>
        <td><input type="text" inputmode="email" spellcheck="false" pattern="${JEC1_EMAIL_PATTERN}" title="${JEC1_EMAIL_TITLE}" class="jec1-ct-correo" placeholder="correo@ejemplo.com"></td>
        <td><input type="text" class="jec1-ct-ct" value="CT ${idx + 1}" placeholder="Ej: CT 01"></td>
        <td style="text-align:center;"><button type="button" class="jec1-btn-del jec1-del-ct" title="Eliminar fila">🗑️</button></td>
      `;
      ctTbody.appendChild(tr);
    });

    ctTbody.addEventListener('click', (e) => {
      if (e.target && e.target.classList.contains('jec1-del-ct')) {
        e.target.closest('tr').remove();
      }
    });
  }

  // 6. Tablas Dinámicas: Compromisos de Mejora
  const compTbody = host.querySelector('#jec1_compromisos_tbody');
  const btnAddComp = host.querySelector('#jec1_btn_add_comp');
  if (btnAddComp && compTbody) {
    btnAddComp.addEventListener('click', () => {
      const idx = compTbody.children.length;
      const tr = document.createElement('tr');
      tr.dataset.compIdx = idx;
      tr.innerHTML = `
        <td><input type="text" class="jec1-comp-aspecto" placeholder="Aspecto crítico identificado..."></td>
        <td><input type="text" class="jec1-comp-accion" placeholder="Acción de mejora / Acuerdo..."></td>
        <td><input type="text" class="jec1-comp-crono" placeholder="Cronograma de cumplimiento..."></td>
        <td style="text-align:center;"><button type="button" class="jec1-btn-del jec1-del-comp" title="Eliminar fila">🗑️</button></td>
      `;
      compTbody.appendChild(tr);
    });

    compTbody.addEventListener('click', (e) => {
      if (e.target && e.target.classList.contains('jec1-del-comp')) {
        e.target.closest('tr').remove();
      }
    });
  }

  // 7. Eventos de Selección de Condiciones (Sí / No) - Botones Pills
  const condBtns = host.querySelectorAll('.jec1-cond-btn');
  condBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const condId = btn.dataset.condId;
      const val = btn.dataset.val; // 'SI', 'NO' o 'NA'
      const activeCls = val === 'SI' ? 'active-si' : (val === 'NO' ? 'active-no' : 'active-na');
      if (!condId) return;

      const group = btn.closest('.jec1-opt-group');
      if (jec1erState.condiciones[condId] === val) {
        jec1erState.condiciones[condId] = null;
        btn.classList.remove('active-si', 'active-no', 'active-na');
      } else {
        jec1erState.condiciones[condId] = val;
        if (group) {
          group.querySelectorAll('.jec1-cond-btn').forEach(b => b.classList.remove('active-si', 'active-no', 'active-na'));
        }
        btn.classList.add(activeCls);
      }

      // Actualizar contador de condiciones
      let condSi = 0;
      let condNa = 0;
      JEC_1ER_CONDICIONES_ITEMS.forEach(c => {
        const cv = String(jec1erState.condiciones[c.id] || '').toUpperCase();
        if (cv === 'SI') condSi++;
        else if (cv === 'NA') condNa++;
      });
      const resBadge = host.querySelector('#jec1_cond_resumen');
      if (resBadge) resBadge.textContent = jec1CondResumenText(condSi, condNa, JEC_1ER_CONDICIONES_ITEMS.length);
    });
  });

  // Guardar hallazgos de condiciones en memoria
  const condHallazgosInputs = host.querySelectorAll('.jec1-cond-hallazgo');
  condHallazgosInputs.forEach(inp => {
    inp.addEventListener('input', () => {
      const cid = inp.dataset.condId;
      if (cid) jec1erState.condicionesHallazgos[cid] = inp.value;
      const wrap = inp.closest('.itemObsWrap, .itemEvidenciaWrap');
      if (wrap) {
        const btn = host.querySelector(`[data-target-obs="${wrap.id}"], [data-target-evid="${wrap.id}"]`);
        if (btn) {
          if (inp.value.trim()) {
            btn.classList.add('has-content');
            btn.textContent = '💬 Observación ✓';
          } else {
            btn.classList.remove('has-content');
            btn.textContent = '💬 Observación';
          }
        }
      }
    });
  });

  // 8. Eventos de Selección de Puntaje 1, 2, 3, NA (37 ítems) - Botones Circulares
  const scoreBtns = host.querySelectorAll('.jec1-circle-btn');
  scoreBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const itemId = btn.dataset.itemId;
      const rawVal = btn.dataset.val;
      const parsedVal = rawVal === 'NA' ? 'NA' : parseInt(rawVal, 10);
      const group = btn.closest('.jec1-opt-group');

      // Si ya está activo, deseleccionar
      if (jec1erState.puntajes[itemId] === parsedVal) {
        jec1erState.puntajes[itemId] = null;
        btn.classList.remove('active-1', 'active-2', 'active-3', 'active-na');
      } else {
        jec1erState.puntajes[itemId] = parsedVal;
        if (group) {
          group.querySelectorAll('.jec1-circle-btn').forEach(b => {
            b.classList.remove('active-1', 'active-2', 'active-3', 'active-na');
          });
        }
        if (rawVal === '1') btn.classList.add('active-1');
        else if (rawVal === '2') btn.classList.add('active-2');
        else if (rawVal === '3') btn.classList.add('active-3');
        else if (rawVal === 'NA') btn.classList.add('active-na');
      }

      // Recalcular puntajes en vivo y actualizar UI
      updateLiveScoreUI(host);
    });
  });

  // Guardar hallazgos de ítems en memoria
  const itemHallazgosInputs = host.querySelectorAll('.jec1-item-hallazgo-input');
  itemHallazgosInputs.forEach(inp => {
    inp.addEventListener('input', () => {
      const iid = inp.dataset.itemId;
      if (iid) jec1erState.puntajesHallazgos[iid] = inp.value;
      const wrap = inp.closest('.itemObsWrap, .itemEvidenciaWrap');
      if (wrap) {
        const btn = host.querySelector(`[data-target-obs="${wrap.id}"], [data-target-evid="${wrap.id}"]`);
        if (btn) {
          if (inp.value.trim()) {
            btn.classList.add('has-content');
            btn.textContent = '💬 Observación ✓';
          } else {
            btn.classList.remove('has-content');
            btn.textContent = '💬 Observación';
          }
        }
      }
    });
  });

  // Toggle de visibilidad de evidencias/hallazgos para acortar la ficha
  host.querySelectorAll('.btnToggleObs, .btnToggleEvidencia').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const targetId = btn.dataset.targetObs || btn.dataset.targetEvid;
      if (!targetId) return;
      const wrap = host.querySelector('#' + targetId);
      if (!wrap) return;

      const isHidden = (wrap.style.display === 'none' || getComputedStyle(wrap).display === 'none');
      if (isHidden) {
        wrap.style.display = 'block';
        btn.classList.add('active');
        btn.textContent = '✕ Ocultar obs.';
        const inp = wrap.querySelector('input, textarea');
        if (inp) inp.focus();
      } else {
        wrap.style.display = 'none';
        btn.classList.remove('active');
        const inp = wrap.querySelector('input, textarea');
        const hasVal = inp && Boolean(inp.value.trim());
        if (hasVal) {
          btn.classList.add('has-content');
          btn.textContent = '💬 Observación ✓';
        } else {
          btn.classList.remove('has-content');
          btn.textContent = '💬 Observación';
        }
      }
    });
  });

  // 9. Recomendaciones
  const recsArea = host.querySelector('#jec1_recomendaciones');
  if (recsArea) {
    recsArea.addEventListener('input', () => {
      jec1erState.recomendaciones = recsArea.value;
    });
  }

  // 10. Botón Cancelar
  const btnCancel = host.querySelector('#cancelFormBtn') || host.querySelector('#jec1_btn_cancel');
  if (btnCancel) {
    btnCancel.addEventListener('click', () => {
      clearEditMode();
      resetJec1erFormState();
      if (navigate) navigate('consolidado');
    });
  }
}

/**
 * Actualiza los subtotales, totales, nivel y visualización de la tabla de valoración
 */
function updateLiveScoreUI(host) {
  const scoreData = calculateJec1erScore();

  // Actualizar subtotales por sección
  const sub2 = host.querySelector('#subtotal_sec_aspecto_02');
  if (sub2) sub2.textContent = `Subtotal: ${scoreData.subtotales.aspecto2} / 30 pts`;

  const sub3 = host.querySelector('#subtotal_sec_aspecto_03');
  if (sub3) sub3.textContent = `Subtotal: ${scoreData.subtotales.aspecto3} / 36 pts`;

  const sub4 = host.querySelector('#subtotal_sec_aspecto_04');
  if (sub4) sub4.textContent = `Subtotal: ${scoreData.subtotales.aspecto4} / 24 pts`;

  const sub5 = host.querySelector('#subtotal_sec_aspecto_05');
  if (sub5) sub5.textContent = `Subtotal: ${scoreData.subtotales.aspecto5} / 21 pts`;

  // Actualizar barra de cabecera en tiempo real (estilo 2do momento)
  const headerCard = host.querySelector('#jec1_live_header');
  if (headerCard) {
    headerCard.style.borderLeftColor = scoreData.nivelInfo.color;
  }
  const badge = host.querySelector('#jec1_live_badge');
  if (badge) {
    badge.textContent = scoreData.nivelInfo.nivel;
    badge.style.background = scoreData.nivelInfo.color;
  }
  const countText = host.querySelector('#jec1_live_count_text');
  const maxPts = scoreData.maxPuntos || 111;
  if (countText) {
    const pct = Math.round((scoreData.puntajeTotal / maxPts) * 100);
    countText.textContent = `${scoreData.puntajeTotal} / ${maxPts} pts (${pct}%)`;
  }
  const progressBar = host.querySelector('#jec1_live_progress_bar');
  if (progressBar) {
    const pct = Math.min(100, Math.round((scoreData.puntajeTotal / maxPts) * 100));
    progressBar.style.width = `${pct}%`;
    progressBar.style.background = scoreData.nivelInfo.color;
  }

  // Actualizar filas activas en el cuadro de escala valorativa
  const rowInicio = host.querySelector('#scale_row_inicio');
  const rowProceso = host.querySelector('#scale_row_proceso');
  const rowLogrado = host.querySelector('#scale_row_logrado');

  if (rowInicio) rowInicio.classList.toggle('active-scale-row', scoreData.nivelInfo.nivel === 'INICIO');
  if (rowProceso) rowProceso.classList.toggle('active-scale-row', scoreData.nivelInfo.nivel === 'PROCESO');
  if (rowLogrado) rowLogrado.classList.toggle('active-scale-row', scoreData.nivelInfo.nivel === 'LOGRADO');

  // Actualizar contador en la barra fija inferior flotante
  const progBadge = host.querySelector('#regProgressBadge');
  if (progBadge) {
    const respondidos = scoreData.totalItemsRespondidos + (scoreData.condSi + scoreData.condNo + scoreData.condNa);
    const totalItemsCount = scoreData.totalItems + scoreData.totalCondiciones;
    const pctTotal = totalItemsCount > 0 ? Math.round((respondidos / totalItemsCount) * 100) : 0;
    progBadge.innerHTML = `Avance: <strong>${respondidos} de ${totalItemsCount}</strong> ítems respondidos (${pctTotal}%)`;
  }
}

/**
 * Recopila todos los datos del formulario 1er Momento JEC para su persistencia en Firestore
 */
export function collectJec1erFormData(host, ft, isEdit = false) {
  if (!host) host = document;

    // Recoger Datos Generales
    const colegioNombre = (host.querySelector('#jec1_ie_nombre')?.value || jec1erState.colegioNombre || '').trim();
    const codModular = (host.querySelector('#jec1_cod_modular')?.value || host.querySelector('#jec1_cod_modular_hidden')?.value || jec1erState.codModular || '').trim();
    const ugel = (host.querySelector('#jec1_ugel')?.value || '03').trim();
    const red = (host.querySelector('#jec1_red')?.value || '').trim();
    const fecha = (host.querySelector('#jec1_fecha')?.value || todayStr()).trim();
    const secciones = (host.querySelector('#jec1_secciones')?.value || '').trim();
    const estudiantes = (host.querySelector('#jec1_estudiantes')?.value || '').trim();
    const docentes = (host.querySelector('#jec1_docentes')?.value || '').trim();
    const secundariaTecnica = jec1erState.secundariaTecnica || 'NO';

    // Recoger Director
    const dirNombres = (host.querySelector('#jec1_dir_nombres')?.value || '').trim();
    const dirDni = (host.querySelector('#jec1_dir_dni')?.value || '').trim();
    const dirTel = (host.querySelector('#jec1_dir_tel')?.value || '').trim();
    const dirCond = (host.querySelector('#jec1_dir_cond')?.value || 'DESIGNADO').trim();
    const dirCorreo = (host.querySelector('#jec1_dir_correo')?.value || '').trim();

    // Recoger Subdirectores
    const subdirectores = [];
    const subRows = host.querySelectorAll('#jec1_subdirectores_tbody tr');
    subRows.forEach(tr => {
      const nombres = (tr.querySelector('.jec1-sub-nombres')?.value || '').trim();
      if (nombres) {
        subdirectores.push({
          nombres,
          dni: (tr.querySelector('.jec1-sub-dni')?.value || '').trim(),
          telefono: (tr.querySelector('.jec1-sub-tel')?.value || '').trim(),
          condicion: (tr.querySelector('.jec1-sub-cond')?.value || 'DESIGNADO').trim(),
          correo: (tr.querySelector('.jec1-sub-correo')?.value || '').trim()
        });
      }
    });

    // Recoger Coordinadores Pedagógicos
    const coordinadoresPedagogicos = [];
    const cpRows = host.querySelectorAll('#jec1_coord_pedag_tbody tr');
    cpRows.forEach(tr => {
      const nombres = (tr.querySelector('.jec1-cp-nombres')?.value || '').trim();
      if (nombres) {
        coordinadoresPedagogicos.push({
          nombres,
          dni: (tr.querySelector('.jec1-cp-dni')?.value || '').trim(),
          telefono: (tr.querySelector('.jec1-cp-tel')?.value || '').trim(),
          especialidad: (tr.querySelector('.jec1-cp-esp')?.value || '').trim(),
          correo: (tr.querySelector('.jec1-cp-correo')?.value || '').trim(),
          cp: (tr.querySelector('.jec1-cp-cp')?.value || '').trim()
        });
      }
    });

    // Recoger Coordinadores de Tutoría
    const coordinadoresTutoria = [];
    const ctRows = host.querySelectorAll('#jec1_coord_tutoria_tbody tr');
    ctRows.forEach(tr => {
      const nombres = (tr.querySelector('.jec1-ct-nombres')?.value || '').trim();
      if (nombres) {
        coordinadoresTutoria.push({
          nombres,
          dni: (tr.querySelector('.jec1-ct-dni')?.value || '').trim(),
          telefono: (tr.querySelector('.jec1-ct-tel')?.value || '').trim(),
          especialidad: (tr.querySelector('.jec1-ct-esp')?.value || '').trim(),
          correo: (tr.querySelector('.jec1-ct-correo')?.value || '').trim(),
          ct: (tr.querySelector('.jec1-ct-ct')?.value || '').trim()
        });
      }
    });

    // Recoger Compromisos de Mejora
    const compromisos = [];
    const compRows = host.querySelectorAll('#jec1_compromisos_tbody tr');
    compRows.forEach(tr => {
      const aspecto = (tr.querySelector('.jec1-comp-aspecto')?.value || '').trim();
      const accion = (tr.querySelector('.jec1-comp-accion')?.value || '').trim();
      const crono = (tr.querySelector('.jec1-comp-crono')?.value || '').trim();
      if (aspecto || accion || crono) {
        compromisos.push({
          aspectoCritico: aspecto,
          accionMejora: accion,
          cronograma: crono
        });
      }
    });

    // Recomendaciones
    const recomendaciones = (host.querySelector('#jec1_recomendaciones')?.value || jec1erState.recomendaciones || '').trim();

    // 0. Sincronizar directamente desde los botones activos del DOM para garantizar 100% fidelidad
    if (host && host.querySelectorAll) {
      host.querySelectorAll('.jec1-cond-btn.active-si').forEach(b => {
        const cid = b.dataset.condId;
        if (cid) jec1erState.condiciones[cid] = 'SI';
      });
      host.querySelectorAll('.jec1-cond-btn.active-no').forEach(b => {
        const cid = b.dataset.condId;
        if (cid) jec1erState.condiciones[cid] = 'NO';
      });
      host.querySelectorAll('.jec1-cond-btn.active-na').forEach(b => {
        const cid = b.dataset.condId;
        if (cid) jec1erState.condiciones[cid] = 'NA';
      });
      host.querySelectorAll('.jec1-circle-btn.active-1').forEach(b => {
        const iid = b.dataset.itemId;
        if (iid) jec1erState.puntajes[iid] = 1;
      });
      host.querySelectorAll('.jec1-circle-btn.active-2').forEach(b => {
        const iid = b.dataset.itemId;
        if (iid) jec1erState.puntajes[iid] = 2;
      });
      host.querySelectorAll('.jec1-circle-btn.active-3').forEach(b => {
        const iid = b.dataset.itemId;
        if (iid) jec1erState.puntajes[iid] = 3;
      });
      host.querySelectorAll('.jec1-circle-btn.active-na').forEach(b => {
        const iid = b.dataset.itemId;
        if (iid) jec1erState.puntajes[iid] = 'NA';
      });
      host.querySelectorAll('.jec1-cond-hallazgo').forEach(inp => {
        const cid = inp.dataset.condId;
        if (cid && inp.value.trim()) jec1erState.condicionesHallazgos[cid] = inp.value.trim();
      });
      host.querySelectorAll('.jec1-item-hallazgo-input').forEach(inp => {
        const iid = inp.dataset.itemId;
        if (iid && inp.value.trim()) jec1erState.puntajesHallazgos[iid] = inp.value.trim();
      });
    }

    // Calcular Puntajes
    const scoreData = calculateJec1erScore(ft);

    // Formatear respuestas para compatibilidad general del sistema
    const respuestasArray = [];
    const respuestasObj = {};
    const respuestasCondicionesObj = {};

    const activeSecs = getActiveJec1erSections(ft);
    const condSec = activeSecs.find(s => s.id?.includes('cond') || /condici[oó]n/i.test(s.nombre || '')) || activeSecs[0];
    const rubricSecs = activeSecs.filter(s => s !== condSec);

    // Condiciones Sí / No (01 al 07)
    const condItems = (condSec?.items && condSec.items.length > 0) ? condSec.items : JEC_1ER_CONDICIONES_ITEMS;
    condItems.forEach((c, idx) => {
      const condNum = idx + 1;
      const cCanonical = `c${condNum}`;
      const val = (jec1erState.condiciones[c.id] || jec1erState.condiciones[cCanonical] || jec1erState.condiciones[`cond_${condNum}`] || '').toUpperCase();
      const hallazgo = (jec1erState.condicionesHallazgos[c.id] || jec1erState.condicionesHallazgos[cCanonical] || jec1erState.condicionesHallazgos[`cond_${condNum}`] || '').trim();
      respuestasCondicionesObj[c.id] = { valor: val, hallazgo };
      respuestasCondicionesObj[cCanonical] = { valor: val, hallazgo };
      respuestasArray.push({
        id: c.id,
        canonicalId: cCanonical,
        num: condNum,
        texto: c.texto || '',
        valor: val,
        hallazgo,
        seccion: condSec?.nombre || '01 ASPECTO: CONDICIONES'
      });
    });

    // Ítems de Puntaje (01 al 37 correlativos)
    let rubricCollectCounter = 0;
    const targetRubricSecs = (rubricSecs.length > 0) ? rubricSecs : JEC_1ER_SECCIONES_PUNTAJE;
    targetRubricSecs.forEach((sec) => {
      (sec.items || []).forEach((it) => {
        rubricCollectCounter++;
        const itNum = (it.num !== undefined && it.num !== null && it.num >= 1 && it.num <= 37) ? it.num : rubricCollectCounter;
        const canonicalId = `it_${String(itNum).padStart(2, '0')}`;
        const val = (jec1erState.puntajes[it.id] !== undefined && jec1erState.puntajes[it.id] !== null)
          ? jec1erState.puntajes[it.id] 
          : ((jec1erState.puntajes[canonicalId] !== undefined && jec1erState.puntajes[canonicalId] !== null)
              ? jec1erState.puntajes[canonicalId]
              : (jec1erState.puntajes[`it_${itNum}`] !== undefined ? jec1erState.puntajes[`it_${itNum}`] : null));
        const hallazgo = (jec1erState.puntajesHallazgos[it.id] || jec1erState.puntajesHallazgos[canonicalId] || jec1erState.puntajesHallazgos[`it_${itNum}`] || '').trim();
        respuestasObj[it.id] = { valor: val, hallazgo };
        if (it.id !== canonicalId) {
          respuestasObj[canonicalId] = { valor: val, hallazgo };
        }
        respuestasArray.push({
          id: it.id,
          canonicalId,
          num: itNum,
          texto: it.texto || '',
          valor: val,
          hallazgo,
          seccion: sec.nombre
        });
      });
    });

    const maxPtsOficial = scoreData.maxPuntos || 111;
    const pctOficial = maxPtsOficial > 0 ? Math.round((scoreData.puntajeTotal / maxPtsOficial) * 100) : 0;

    return {
      fichaTypeId: ft?.id || 'ft_msejec_2do',
      fichaTypeNombre: ft?.nombre || 'Monitoreo a la Implementación del Modelo JEC',
      modalidad: 'JEC',
      momento: 1,
      visita: 1,
      fecha,
      colegioId: jec1erState.colegioId || null,
      institucion: colegioNombre,
      colegioNombre,
      ie: colegioNombre,
      codModular,
      codigoModular: codModular,
      ugel,
      red,
      responsable: ESPECIALISTA_JEC_OFICIAL.nombresApellidos,
      responsableCargo: ESPECIALISTA_JEC_OFICIAL.cargo,
      monitorJec: ESPECIALISTA_JEC_OFICIAL.nombresApellidos,
      secciones: secciones ? parseInt(secciones, 10) : null,
      cantSecciones: secciones ? parseInt(secciones, 10) : null,
      estudiantes: estudiantes ? parseInt(estudiantes, 10) : null,
      cantEstudiantes: estudiantes ? parseInt(estudiantes, 10) : null,
      docentes: docentes ? parseInt(docentes, 10) : null,
      cantDocentes: docentes ? parseInt(docentes, 10) : null,
      secundariaTecnica,

      director: {
        nombres: dirNombres,
        dni: dirDni,
        telefono: dirTel,
        condicion: dirCond,
        correo: dirCorreo
      },

      subdirectores,
      coordinadoresPedagogicos,
      coordinadoresTutoria,

      // Respuestas y Puntajes Oficiales
      respuestasCondiciones: respuestasCondicionesObj,
      respuestas: respuestasArray,
      respuestasObj,
      subtotales: scoreData.subtotales,
      puntaje: scoreData.puntajeTotal,
      puntajeTotal: scoreData.puntajeTotal,
      maxPuntaje: maxPtsOficial,
      pct: pctOficial,
      porcentaje: pctOficial,
      nivel: scoreData.nivelInfo.nivel,
      estado_panel: scoreData.nivelInfo.estado_panel,
      estado: {
        label: scoreData.nivelInfo.nivel,
        estado_panel: scoreData.nivelInfo.estado_panel,
        cls: scoreData.nivelInfo.nivel === 'LOGRADO' ? 'st-logrado' : (scoreData.nivelInfo.nivel === 'PROCESO' ? 'st-proceso' : 'st-inicio')
      },
      nivelColor: scoreData.nivelInfo.color,
      nivelDescripcion: scoreData.nivelInfo.descripcion,
      condicionesCumplidas: scoreData.condSi,
      condicionesNoAplica: scoreData.condNa,
      totalCondiciones: 7,

      recomendaciones,
      compromisos,
      observacionesGenerales: recomendaciones
    };
  }