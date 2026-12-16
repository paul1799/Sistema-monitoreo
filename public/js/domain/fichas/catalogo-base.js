/* =========================================================================
   catalogo-plantillas-base.js — Catálogo Oficial de Plantillas de Fichas
   UGEL 03 · AGEBRE · Monitoreo y Acompañamiento 2026

   Contiene las 8 estructuras oficiales canónicas de las fichas del sistema,
   preservando al 100% los identificadores canónicos (fichaTypeId e IDs de ítems)
   para que no se pierda la conexión con ninguna visita histórica ni reporte.
   ========================================================================= */

import { CEBE_SECCIONES } from '../../cebe-gestion.js?v=20261015_v1';
import { PRITE_SECCIONES } from '../../prite-gestion.js?v=20261015_v1';
import {
  EBR_GESTION_VISITA_1_SECCIONES,
  EBR_GESTION_VISITA_2_SECCIONES,
  EBR_GESTION_VISITA_3_SECCIONES
} from '../../ebr-gestion.js?v=20261015_v1';
import { JEC_SECCIONES, JEC_3ER_SECCIONES } from '../../jec-monitoreo.js?v=20261120_v7';
import { JEC_1ER_SECCIONES } from '../../jec-1er-monitoreo.js?v=20261016_v4';

export { EBR_GESTION_VISITA_3_SECCIONES, JEC_1ER_SECCIONES, JEC_3ER_SECCIONES };

/**
 * 8. Secciones oficiales de Monitoreo de Materiales Educativos (CEBE/PRITE)
 * 14 indicadores oficiales organizados en 5 aspectos pedagógicos
 */
export const MATERIALES_CEBE_SECCIONES = [
  {
    nombre: 'Recepción',
    items: [
      { id: 'mc_1', num: 1, texto: 'La institución educativa recibió materiales educativos fungibles' },
      { id: 'mc_2', num: 2, texto: 'La institución educativa recibió materiales educativos no fungibles' },
      { id: 'mc_3', num: 3, texto: 'Los materiales no fungibles recibidos están registrados en el inventario institucional' }
    ]
  },
  {
    nombre: 'Distribución',
    items: [
      { id: 'mc_4', num: 4, texto: 'Se realizó la distribución de materiales fungibles a los docentes' },
      { id: 'mc_5', num: 5, texto: 'Se realizó la distribución de materiales no fungibles a los docentes' }
    ]
  },
  {
    nombre: 'Uso pedagógico',
    items: [
      { id: 'mc_6', num: 6, texto: 'Los docentes incorporan los materiales educativos en su planificación curricular' },
      { id: 'mc_7', num: 7, texto: 'Se evidencia el uso de los materiales durante las actividades de aprendizaje' },
      { id: 'mc_8', num: 8, texto: 'Los materiales utilizados guardan relación con los propósitos de aprendizaje planteados' },
      { id: 'mc_9', num: 9, texto: 'Los materiales cuentan con adaptaciones acordes a las características y necesidades de los estudiantes' }
    ]
  },
  {
    nombre: 'Seguimiento',
    items: [
      { id: 'mc_10', num: 10, texto: 'La dirección realiza monitoreo del uso de los materiales distribuidos a docentes/tutores' },
      { id: 'mc_11', num: 11, texto: 'La dirección brinda orientaciones a los docentes sobre el uso pertinente de los materiales durante el monitoreo pedagógico' }
    ]
  },
  {
    nombre: 'Conservación y control',
    items: [
      { id: 'mc_12', num: 12, texto: 'Los materiales fungibles se encuentran en espacios con condiciones adecuadas de conservación y seguridad' },
      { id: 'mc_13', num: 13, texto: 'Los materiales no fungibles entregados mantienen condiciones adecuadas para su uso' },
      { id: 'mc_14', num: 14, texto: 'La institución cuenta con un mecanismo de control de ingreso, salida y préstamo de materiales no fungibles' }
    ]
  }
];

/**
 * Catálogo completo de las 8 plantillas oficiales del sistema
 */
export const PLANTILLAS_BASE_OFICIALES = {
  // 1. GESTIÓN ESCOLAR EBR
  ft_gestion_ugel03_ebr: {
    id: 'ft_gestion_ugel03_ebr',
    nombre: 'Monitoreo y Asistencia Técnica a la Gestión Escolar - UGEL 03 EBR',
    nombreCorto: 'Gestión Escolar EBR',
    descripcion: 'Monitorea el cumplimiento de las condiciones de gestión escolar y el desempeño de la práctica docente en IE de Educación Básica Regular.',
    icono: '🏛️',
    color: '#1E40AF',
    modalidad: 'EBR Primaria',
    tipoRespuesta: 'ips',
    regla_nivel: 'porcentaje',
    tieneVisitas: true,
    tipoVisitas: 'items_por_visita',
    visitas: [
      'Visita 1 · Primer momento',
      'Visita 2 · Segundo momento',
      'Visita 3 · Tercer momento (Salida)'
    ],
    seccionesPorVisita: {
      0: EBR_GESTION_VISITA_1_SECCIONES,
      1: EBR_GESTION_VISITA_2_SECCIONES,
      2: EBR_GESTION_VISITA_3_SECCIONES
    },
    secciones: EBR_GESTION_VISITA_1_SECCIONES,
    extras: [
      { id: 'ex_red', label: 'RED / REI', tipo: 'texto', required: false },
      { id: 'ex_doc_ini', label: 'Total docentes Inicial', tipo: 'numero', required: false },
      { id: 'ex_doc_pri', label: 'Total docentes Primaria', tipo: 'numero', required: false },
      { id: 'ex_doc_sec', label: 'Total docentes Secundaria', tipo: 'numero', required: false }
    ],
    tablas: [
      {
        id: 'tbl_directivos_ebr',
        titulo: 'Equipo Directivo de la IE',
        descripcion: 'Directores y Subdirectores a cargo de la gestión escolar',
        columnas: [
          { id: 'c_cargo', nombre: 'Cargo', tipo: 'texto' },
          { id: 'c_nombres', nombre: 'Apellidos y Nombres', tipo: 'texto' },
          { id: 'c_dni', nombre: 'DNI', tipo: 'texto' },
          { id: 'c_tel', nombre: 'Teléfono', tipo: 'texto' },
          { id: 'c_correo', nombre: 'Correo electrónico', tipo: 'texto' }
        ],
        filas: [
          { id: 'f_dir', etiqueta: 'Director(a)' },
          { id: 'f_sub1', etiqueta: 'Subdirector(a) 1' },
          { id: 'f_sub2', etiqueta: 'Subdirector(a) 2' }
        ]
      }
    ],
    compromisos: {
      habilitado: true,
      director: true,
      especialista: true,
      filasPorVisita: 3
    },
    version: '2026.1',
    esBorrador: false
  },

  // 2. MODELO JEC (MSE JEC) — FICHA UNIFICADA MULTI-MOMENTO (ESTILO EBR)
  ft_msejec_2do: {
    id: 'ft_msejec_2do',
    nombre: 'Monitoreo a la Implementación del Modelo JEC',
    nombreCorto: 'Monitoreo a la Implementación del Modelo JEC',
    descripcion: 'Monitoreo y asistencia técnica a la implementación del Modelo de Servicio Educativo Jornada Escolar Completa (JEC) a lo largo del año escolar (1er momento Inicio, 2do momento Proceso y 3er momento Salida).',
    icono: '🏫',
    color: '#059669',
    modalidad: 'JEC',
    tipoRespuesta: 'si_no',
    regla_nivel: 'conteo_rangos',
    regla_nivel_config: {
      minIni: 0, maxIni: 11, lblIni: 'Implementación incipiente',
      minProc: 12, maxProc: 23, lblProc: 'Implementación parcial',
      minLog: 24, maxLog: 31, lblLog: 'Implementación lograda'
    },
    tieneVisitas: true,
    tipoVisitas: 'items_por_visita',
    visitas: [
      '1er Monitoreo · Primer momento (Inicio)',
      '2do Monitoreo · Segundo momento (Proceso)',
      '3er Monitoreo · Tercer momento (Salida)'
    ],
    seccionesPorVisita: {
      0: JEC_1ER_SECCIONES,
      1: JEC_SECCIONES,
      2: JEC_3ER_SECCIONES
    },
    secciones: JEC_SECCIONES,
    extras: [
      { id: 'ex_tecnica', label: '¿La IE implementa Secundaria con Formación Técnica?', tipo: 'opciones', required: true, opciones: 'Sí, No' },
      { id: 'ex_secciones', label: 'N° de secciones', tipo: 'numero', required: true },
      { id: 'ex_estudiantes', label: 'Cantidad de estudiantes', tipo: 'numero', required: true },
      { id: 'ex_docentes', label: 'Cantidad de docentes', tipo: 'numero', required: true }
    ],
    tablas: [
      {
        id: 'tbl_directivo_jec',
        titulo: 'Datos del Directivo Entrevistado',
        descripcion: 'Información de contacto del directivo que proporciona los datos',
        columnas: [
          { id: 'c_cargo', nombre: 'Cargo / Condición', tipo: 'texto' },
          { id: 'c_nombres', nombre: 'Apellidos y Nombres', tipo: 'texto' },
          { id: 'c_dni', nombre: 'DNI', tipo: 'texto' },
          { id: 'c_cel', nombre: 'Celular', tipo: 'texto' },
          { id: 'c_email', nombre: 'Correo institucional', tipo: 'texto' }
        ],
        filas: [
          { id: 'f_resp', etiqueta: 'Directivo informante' }
        ]
      }
    ],
    compromisos: {
      habilitado: true,
      director: true,
      especialista: true,
      filasPorVisita: 3
    },
    version: '2026.1',
    esBorrador: false
  },

  // 3. GESTIÓN ESCOLAR CEBE
  ft_gestion_cebe: {
    id: 'ft_gestion_cebe',
    nombre: 'Monitoreo y Asistencia Técnica a la Gestión Escolar - CEBE',
    nombreCorto: 'Gestión Escolar CEBE',
    descripcion: 'Monitorea el acompañamiento a la práctica docente, fortalecimiento docente, evaluación de aprendizajes, uso de materiales, Plan Lector, enfoque ambiental e innovación educativa en los CEBE.',
    icono: '🎯',
    color: '#7C3AED',
    modalidad: 'CEBE',
    tipoRespuesta: 'ips',
    regla_nivel: 'porcentaje',
    tieneVisitas: true,
    tipoVisitas: 'mismos_items',
    visitas: ['Visita 1', 'Visita 2', 'Visita 3'],
    secciones: CEBE_SECCIONES,
    extras: [
      { id: 'ex_rei', label: 'REI', tipo: 'texto', required: false },
      { id: 'ex_niveles', label: 'Niveles que atiende', tipo: 'texto', required: false },
      { id: 'ex_tot_est', label: 'Total de estudiantes matriculados', tipo: 'numero', required: false }
    ],
    tablas: [
      {
        id: 'tbl_personal_cebe',
        titulo: 'Cuadro de Personal del CEBE',
        descripcion: 'Distribución del personal docente, auxiliar y administrativo',
        columnas: [
          { id: 'c_cant', nombre: 'Cantidad', tipo: 'numero' }
        ],
        filas: [
          { id: 'f_dir', etiqueta: 'Director(a)' },
          { id: 'f_doc_nom', etiqueta: 'N° Docentes nombrados' },
          { id: 'f_doc_con', etiqueta: 'N° Docentes contratados' },
          { id: 'f_aux', etiqueta: 'N° Auxiliares de educación' },
          { id: 'f_lsp', etiqueta: 'Modelos lingüísticos de LSP' },
          { id: 'f_cas', etiqueta: 'Personal CAS' },
          { id: 'f_adm', etiqueta: 'Personal administrativo' }
        ]
      },
      {
        id: 'tbl_saanee_cebe',
        titulo: 'Personal SAANEE',
        descripcion: 'Equipo de apoyo pedagógico para la inclusión',
        columnas: [
          { id: 'c_cant', nombre: 'Cantidad', tipo: 'numero' }
        ],
        filas: [
          { id: 'f_saanee_nom', etiqueta: 'Docentes SAANEE nombrados' },
          { id: 'f_saanee_con', etiqueta: 'Docentes SAANEE contratados' },
          { id: 'f_saanee_prof', etiqueta: 'Profesionales no docentes SAANEE' }
        ]
      }
    ],
    compromisos: {
      habilitado: true,
      director: true,
      especialista: true,
      filasPorVisita: 3
    },
    version: '2026.1',
    esBorrador: false
  },

  // 4. GESTIÓN ESCOLAR PRITE
  ft_prite_gestion: {
    id: 'ft_prite_gestion',
    nombre: 'Monitoreo y Asistencia Técnica a la Gestión Escolar - PRITE',
    nombreCorto: 'Gestión Escolar PRITE',
    descripcion: 'Monitorea la gestión institucional, planificación curricular, evaluación psicopedagógica, intervención no escolarizada y trabajo con familias en los PRITE.',
    icono: '👶',
    color: '#DB2777',
    modalidad: 'PRITE',
    tipoRespuesta: 'ips',
    regla_nivel: 'porcentaje',
    tieneVisitas: true,
    tipoVisitas: 'mismos_items',
    visitas: ['Visita 1', 'Visita 2', 'Visita 3'],
    secciones: PRITE_SECCIONES,
    extras: [
      { id: 'ex_rei', label: 'REI', tipo: 'texto', required: false },
      { id: 'ex_tot_est', label: 'Total niños matriculados', tipo: 'numero', required: false }
    ],
    tablas: [
      {
        id: 'tbl_personal_prite',
        titulo: 'Personal del PRITE',
        descripcion: 'Personal docente, profesionales de apoyo y auxiliares',
        columnas: [
          { id: 'c_cant', nombre: 'Cantidad', tipo: 'numero' }
        ],
        filas: [
          { id: 'f_dir', etiqueta: 'Directora' },
          { id: 'f_doc_nom', etiqueta: 'Docentes tutores nombrados' },
          { id: 'f_doc_con', etiqueta: 'Docentes tutores contratados' },
          { id: 'f_aux', etiqueta: 'Auxiliares de educación' },
          { id: 'f_psic', etiqueta: 'Psicólogo(a)' },
          { id: 'f_ter_fis', etiqueta: 'Terapeuta físico / ocupacional' },
          { id: 'f_ter_len', etiqueta: 'Terapeuta de lenguaje' },
          { id: 'f_ts', etiqueta: 'Trabajador(a) social' }
        ]
      }
    ],
    compromisos: {
      habilitado: true,
      director: true,
      especialista: true,
      filasPorVisita: 3
    },
    version: '2026.1',
    esBorrador: false
  },

  // 5. DIRECTIVO DE IE (EBR / EBE)
  ft_directivo: {
    id: 'ft_directivo',
    nombre: 'Ficha de monitoreo al directivo de IE',
    nombreCorto: 'Directivo de IE',
    descripcion: 'Monitoreo y acompañamiento pedagógico e institucional al directivo de Instituciones Educativas de Educación Básica (EBR/EBE).',
    icono: '👔',
    color: '#2563EB',
    modalidad: 'Directivos',
    tipoRespuesta: 'nivel_1_4',
    regla_nivel: 'porcentaje',
    tieneVisitas: false,
    tipoVisitas: 'mismos_items',
    visitas: [],
    extras: [
      { id: 'ex_ugel', label: 'UGEL', tipo: 'texto', required: false },
      { id: 'ex_codigo', label: 'Código modular / Local', tipo: 'texto', required: false },
      { id: 'ex_rei', label: 'RED / REI', tipo: 'texto', required: false },
      { id: 'ex_director_nombre', label: 'Nombre del directivo', tipo: 'texto', required: false },
      { id: 'ex_director_dni', label: 'DNI del directivo', tipo: 'texto', required: false },
      { id: 'ex_condicion', label: 'Condición del directivo', tipo: 'texto', required: false },
      { id: 'ex_nivel_atencion', label: 'Nivel educativo que atiende', tipo: 'texto', required: false },
      { id: 'ex_turno_atencion', label: 'Turno de atención de la IE', tipo: 'texto', required: false },
      { id: 'ex_turno_visitado', label: 'Turno visitado', tipo: 'texto', required: false },
      { id: 'ex_responsable', label: 'Responsable / Especialista (Monitor)', tipo: 'texto', required: false },
      { id: 'ex_monitor_dni', label: 'DNI del monitor', tipo: 'texto', required: false },
      { id: 'ex_hora_inicio', label: 'Hora de inicio', tipo: 'texto', required: false },
      { id: 'ex_hora_termino', label: 'Hora de término', tipo: 'texto', required: false }
    ],
    secciones: [
      {
        nombre: 'A. DIMENSIÓN ESTRATÉGICA',
        items: [
          { id: 'dir_a_1', texto: 'La IE cuenta con instrumentos de gestión aprobados mediante RD y evidencia la articulación entre el PEI y el PAT, de modo que el diagnóstico, los objetivos y las metas institucionales se traducen en acciones planificadas para el año escolar.' },
          { id: 'dir_a_2', texto: 'El PCI de la IE se encuentra actualizado y contiene el Plan de Estudios y orientaciones para la planificación, mediación y evaluación formativa, en correspondencia con las características y necesidades de los estudiantes.' },
          { id: 'dir_a_3', texto: 'El PAT de la IE articula los objetivos y metas del PEI con la programación de actividades para cada compromiso de gestión escolar y la calendarización de las horas lectivas.' },
          { id: 'dir_a_4', texto: 'En la IE se cuenta con evidencia de seguimiento periódico a las actividades planificadas en el PAT y se registra su avance.' },
          { id: 'dir_a_5', texto: 'En la IE se evalúa y se toman decisiones para mejorar o reajustar las actividades del PAT a partir de un proceso de evaluación continua.' }
        ]
      },
      {
        nombre: 'B. DIMENSIÓN PEDAGÓGICA: ESTRATEGIAS PRIORIZADAS',
        items: [
          { id: 'dir_b_1', texto: 'El directivo realiza seguimiento periódico a la estrategia de Refuerzo Escolar y verifica la implementación de las acciones previstas.' },
          { id: 'dir_b_2', texto: 'El directivo implementa, realiza seguimiento y fortalece el uso de los materiales educativos (textos y cuadernos de trabajo entregados en el año en curso).' },
          { id: 'dir_b_3', texto: 'El directivo planifica, da seguimiento y evalúa la implementación del Plan Lector de la IE.' },
          { id: 'dir_b_4', texto: 'El directivo planifica, da seguimiento y evalúa la implementación del Proyecto Educativo Ambiental Integrado (PEAI) de la IE.' },
          { id: 'dir_b_5', texto: 'El directivo planifica, implementa y evalúa la Gestión del Riesgo de Desastres (GRD) en la IE, incluyendo acciones de prevención, mitigación y preparación para la respuesta.' }
        ]
      },
      {
        nombre: 'C. PLANIFICACIÓN CURRICULAR',
        items: [
          { id: 'dir_c_1', texto: 'Los docentes de la IE cuentan con la planificación de la unidad didáctica correspondiente al grado y sección a su cargo, vigente para el periodo en curso.' },
          { id: 'dir_c_2', texto: 'Los docentes de la IE cuentan con la planificación de sus sesiones o actividades de aprendizaje correspondientes al grado y sección a su cargo, vigente para el periodo en curso y articulada con la unidad didáctica correspondiente.' },
          { id: 'dir_c_3', texto: 'El directivo brinda asesoría pedagógica a los docentes para mejorar la planificación curricular, orientándola hacia el desarrollo de las competencias de los estudiantes.' },
          { id: 'dir_c_4', texto: 'En la IE se promueve que los docentes realicen la planificación curricular de manera colegiada (programación anual y unidades didácticas) evidenciando acuerdos pedagógicos.' }
        ]
      },
      {
        nombre: 'D. MONITOREO DE LA PRÁCTICA PEDAGÓGICA EN AULA',
        items: [
          { id: 'dir_d_1', texto: 'En la IE se cuenta con un cronograma de monitoreo de la práctica pedagógica en el aula del presente año y se han ejecutado las visitas programadas.' },
          { id: 'dir_d_2', texto: 'En la IE se organiza e interpreta la información obtenida a partir del monitoreo, identificando logros y oportunidades de mejora de la práctica pedagógica docente.' },
          { id: 'dir_d_3', texto: 'En la IE se identifican, plantean e implementan propuestas de mejora que atienden las dificultades identificadas en la práctica pedagógica a partir del monitoreo.' }
        ]
      },
      {
        nombre: 'E. FORTALECIMIENTO DE LAS COMPETENCIAS DOCENTES',
        items: [
          { id: 'dir_e_1', texto: 'En la IE se realiza un diagnóstico de necesidades formativas docentes y se implementa al menos una acción de fortalecimiento que responde a una necesidad identificada en el diagnóstico.' },
          { id: 'dir_e_2', texto: 'La IE planifica e implementa (o viene implementando) al menos un proyecto de innovación pedagógica formulado, cuyos resultados son verificables y se difunden a la comunidad educativa.' }
        ]
      },
      {
        nombre: 'F. SEGUIMIENTO AL PROGRESO DE LOS APRENDIZAJES',
        items: [
          { id: 'dir_f_1', texto: 'El directivo gestiona la entrega oportuna de los informes de progreso de las competencias de los estudiantes que contienen el nivel de logro alcanzado en cada competencia y, cuando corresponde, las conclusiones descriptivas de los aprendizajes.' },
          { id: 'dir_f_2', texto: 'En la IE se analizan los resultados de aprendizaje y, a partir de ellos, se implementan estrategias pedagógicas para la mejora de los aprendizajes.' }
        ]
      }
    ],
    tablas: [],
    compromisos: {
      habilitado: true,
      director: true,
      especialista: true,
      filasPorVisita: 3
    },
    version: '2026.1',
    esBorrador: false
  },

  // 6. RÚBRICAS DE OBSERVACIÓN DE AULA
  ft_rubricas_aula: {
    id: 'ft_rubricas_aula',
    nombre: 'CUADERNILLO DEL MONITOREO PEDAGÓGICO A DOCENTES DE LIMA METROPOLITANA EBR-EBA 2026',
    nombreCorto: 'Monitoreo a Docentes (EBR-EBA)',
    descripcion: 'Cuadernillo oficial de monitoreo pedagógico a docentes de Lima Metropolitana EBR-EBA 2026. Comprende dos instrumentos: (1) Rúbricas de observación de aula MINEDU y (2) Ficha de monitoreo a la planificación curricular docente DRELM con retroalimentación.',
    icono: '👩‍🏫',
    color: '#0D9488',
    modalidad: 'Docentes',
    grupo: 'Docentes',
    orden: 22,
    tipoRespuesta: 'nivel_1_4',
    regla_nivel: 'porcentaje',
    tieneVisitas: false,
    tipoVisitas: 'mismos_items',
    visitas: [],
    extras: [
      { id: 'ex_rei', label: 'REI (Red Educativa Institucional)', tipo: 'texto', required: false },
      { id: 'ex_docente', label: 'Docente observado', tipo: 'texto', required: true },
      { id: 'ex_dni', label: 'DNI del docente', tipo: 'texto', required: false },
      { id: 'ex_nivel', label: 'Nivel educativo', tipo: 'texto', required: true },
      { id: 'ex_grado', label: 'Grado', tipo: 'texto', required: false },
      { id: 'ex_seccion', label: 'Sección', tipo: 'texto', required: false },
      { id: 'ex_area', label: 'Área curricular observada', tipo: 'texto', required: true },
      { id: 'ex_est_matriculados', label: 'N° de estudiantes matriculados', tipo: 'numero', required: false },
      { id: 'ex_est_asistentes', label: 'N° de estudiantes asistentes', tipo: 'numero', required: false },
      { id: 'ex_est_discapacidad', label: 'N° de estudiantes con discapacidad o condición con diagnóstico', tipo: 'numero', required: false },
      { id: 'ex_monitor', label: 'Nombre del observador/monitor', tipo: 'responsable', required: false }
    ],
    secciones: [
      {
        num: 'I',
        nombre: 'INSTRUMENTO 1: RÚBRICAS DE OBSERVACIÓN DE AULA (MINEDU)',
        items: [
          {
            id: 'ra_1',
            num: 1,
            texto: 'Rúbrica 1: Involucra activamente a los estudiantes en el proceso de aprendizaje',
            evidencia: 'Acciones del docente para promover el interés de los estudiantes en las actividades de aprendizaje. Proporción de estudiantes involucrados en la sesión. Acciones del docente para favorecer la comprensión del sentido, importancia o utilidad de lo que se aprende.'
          },
          {
            id: 'ra_2',
            num: 2,
            texto: 'Rúbrica 2: Promueve el razonamiento, la creatividad y/o el pensamiento crítico',
            evidencia: 'Actividades e interacciones (sea entre docente y estudiantes, o entre estudiantes) que promueven efectivamente el razonamiento, la creatividad y/o el pensamiento crítico.'
          },
          {
            id: 'ra_3',
            num: 3,
            texto: 'Rúbrica 3: Evalúa el progreso de los aprendizajes para retroalimentar a los estudiantes y adecuar su enseñanza',
            evidencia: 'Monitoreo que realiza el docente del trabajo de los estudiantes y de sus avances durante la sesión. Calidad de la retroalimentación que el docente brinda y/o la adaptación de las actividades que realiza en la sesión a partir de las necesidades de aprendizaje identificadas.'
          },
          {
            id: 'ra_4',
            num: 4,
            texto: 'Rúbrica 4: Propicia un ambiente de respeto y proximidad',
            evidencia: 'Trato respetuoso y consideración hacia la perspectiva de los estudiantes. Cordialidad o calidez que transmite el docente. Comprensión y empatía del docente ante las necesidades afectivas o físicas de los estudiantes.'
          },
          {
            id: 'ra_5',
            num: 5,
            texto: 'Rúbrica 5: Regula positivamente el comportamiento de los estudiantes',
            evidencia: 'Tipos de mecanismos que emplea el docente para regular el comportamiento y promover el respeto de las normas de convivencia en el aula: formativos, de control externo, de maltrato. Eficacia con que el docente implementa los mecanismos para regular el comportamiento.'
          }
        ]
      },
      {
        num: 'II',
        nombre: 'INSTRUMENTO 2 - PARTE III: PLANIFICACIÓN CURRICULAR DOCENTE (DRELM)',
        items: [
          {
            id: 'pc_1',
            num: 1,
            texto: '1. La planificación anual se sustenta en el diagnóstico de los estudiantes y organiza, de manera secuenciada, las unidades didácticas, competencias y enfoques transversales, en atención a las necesidades e intereses, identificados.',
            evidencia: 'Solicita al docente la información diagnóstica de los aprendizajes de los estudiantes del aula a cargo, respetando el formato utilizado por cada IE.'
          },
          {
            id: 'pc_2',
            num: 2,
            texto: '2. El proyecto o unidad de aprendizaje parte de una situación significativa, pertinente y desafiante, que plantea retos a los estudiantes y se desarrolla de manera articulada a lo largo de las sesiones y actividades de aprendizaje.',
            evidencia: 'Verifica la coherencia entre situación significativa, propósitos de aprendizaje, retos y secuencia de actividades.'
          },
          {
            id: 'pc_3',
            num: 3,
            texto: '3. Las sesiones/actividades de aprendizaje planificadas en la unidad didáctica incorporan una secuencia metodológica estructurada en la que se incluye los componentes clave, atendiendo a la diversidad de estudiantes.',
            evidencia: 'Componentes clave: inicio, desarrollo, cierre, criterios de evaluación, adecuaciones o adaptaciones para la diversidad.'
          },
          {
            id: 'pc_4',
            num: 4,
            texto: '4. Las sesiones/actividades de aprendizaje planificadas a lo largo de la unidad o proyecto, consideran una propuesta de metodología activa con estrategias retadoras que promueven la reflexión y el pensamiento crítico y creativo de los estudiantes.',
            evidencia: 'Estrategias retadoras, preguntas orientadoras, metodología activa y desarrollo del pensamiento reflexivo.'
          },
          {
            id: 'pc_5',
            num: 5,
            texto: '5. Las sesiones/actividades de aprendizaje planificadas a lo largo de la unidad o proyecto, contempla el uso pedagógico de diversos recursos y/o materiales que promueven el logro de competencias y aprendizajes significativos para los estudiantes, atendiendo a la diversidad.',
            evidencia: 'Uso pedagógico de materiales educativos, recursos del contexto, tecnológicos y adaptaciones pertinentes.'
          }
        ]
      }
    ],
    tablas: [
      {
        id: 'tbl_compromisos_rubricas_aula',
        titulo: 'III. COMPROMISOS DE MEJORA',
        descripcion: 'A partir de las conductas observables registradas por cada uno de los desempeños y del diálogo reflexivo y haciendo uso de preguntas orientadoras (ver protocolo) anote en la primera columna el o los desempeños que el docente requiere mejorar. En la segunda columna, registre los compromisos de mejora relacionados con cada uno de los desempeños.',
        nombreColumnaCategoria: 'N°',
        sinColumnaCategoria: true,
        columnas: [
          { id: 'c_desempeno', nombre: 'Desempeño por mejorar', tipo: 'area' },
          { id: 'c_compromiso', nombre: 'Compromisos de mejora', tipo: 'area' }
        ],
        filas: [
          { id: 'f_comp_1', etiqueta: 'Compromiso' }
        ]
      },
      {
        id: 'tbl_datos_planif_2_1',
        titulo: '2.1 Formas organizativas de la planificación',
        descripcion: 'El docente planifica sus sesiones de clase haciendo uso de proyectos, unidades de aprendizaje, talleres, u otros.',
        nombreColumnaCategoria: 'Ítems',
        sinColumnaCategoria: false,
        columnas: [
          { id: 'c_proyectos', nombre: 'PROYECTOS', tipo: 'checkbox' },
          { id: 'c_unidades', nombre: 'UNIDADES DE APRENDIZAJE', tipo: 'checkbox' },
          { id: 'c_talleres', nombre: 'TALLERES', tipo: 'checkbox' },
          { id: 'c_otros', nombre: 'OTROS', tipo: 'checkbox' }
        ],
        filas: [
          { id: 'f_2_1', etiqueta: '2.1 El docente planifica sus sesiones de clase haciendo uso de proyectos, unidades de aprendizaje, talleres, u otros.' }
        ]
      },
      {
        id: 'tbl_datos_planif_2_2',
        titulo: '2.2 Ejecución de la sesión/actividad planificada',
        descripcion: 'La sesión/actividad de aprendizaje planificada es ejecutada el día de la observación o visita al aula, según programación.',
        nombreColumnaCategoria: 'Ítems',
        sinColumnaCategoria: false,
        columnas: [
          { id: 'c_si', nombre: 'SI', tipo: 'checkbox' },
          { id: 'c_no', nombre: 'NO', tipo: 'checkbox' },
          { id: 'c_observaciones', nombre: 'OBSERVACIONES', tipo: 'texto' }
        ],
        filas: [
          { id: 'f_2_2', etiqueta: '2.2 La sesión/actividad de aprendizaje planificada es ejecutada el día de la observación o visita al aula, según programación.' }
        ]
      },
      {
        id: 'tbl_observaciones_docente',
        titulo: 'IV. OBSERVACIONES',
        descripcion: 'En caso de no contar con la carpeta de planificación curricular o presentarse incidencias pedagógicas, registre el sustento en este numeral.',
        nombreColumnaCategoria: 'Numeral',
        sinColumnaCategoria: false,
        columnas: [
          { id: 'c_detalle_obs', nombre: 'Detalle de las observaciones y sustento pedagógico', tipo: 'area' }
        ],
        filas: [
          { id: 'f_obs_planif', etiqueta: 'Observaciones generales / Sustento de planificación curricular' }
        ]
      },
      {
        id: 'tbl_retroalimentacion_planificacion',
        titulo: 'V. ASPECTOS PARA RETROALIMENTACIÓN AL DOCENTE EN RELACIÓN A LOS ÍTEMS OBSERVADAS EN LA PLANIFICACIÓN CURRICULAR',
        descripcion: 'Cuadro de diálogo reflexivo y retroalimentación pedagógica a partir de los ítems observados en la planificación curricular.',
        nombreColumnaCategoria: 'Aspecto',
        sinColumnaCategoria: false,
        columnas: [
          { id: 'c_retroalimentacion', nombre: 'Detalle de la retroalimentación y compromisos acordados', tipo: 'area' }
        ],
        filas: [
          { id: 'f_fortalezas', etiqueta: 'FORTALEZAS' },
          { id: 'f_aspectos_mejora', etiqueta: 'ASPECTOS DE MEJORA' },
          { id: 'f_compromisos', etiqueta: 'COMPROMISOS' }
        ]
      }
    ],
    compromisos: {
      habilitado: true,
      director: true,
      especialista: true,
      filasPorVisita: 3
    },
    version: '2026.3',
    esBorrador: false
  },

  // 7. COORDINADOR DE TUTORÍA (JEC)
  ft_coord_tutoria_jec: {
    id: 'ft_coord_tutoria_jec',
    nombre: 'Monitoreo a las Funciones del Coordinador(a) de Tutoría (JEC)',
    nombreCorto: 'Coord. de Tutoría (JEC)',
    descripcion: 'Evalúa el cumplimiento de las funciones del coordinador de tutoría: planificación, visitas de aula, reuniones colegiadas, tutoría individual y trabajo con familias.',
    icono: '🧭',
    color: '#0284C7',
    modalidad: 'Tutoría',
    tipoRespuesta: 'escala_1_3',
    regla_nivel: {
      tipo: 'puntaje',
      escala: 'escala_1_3',
      maxPuntaje: 63,
      minPuntaje: 21,
      nota: 'Regla oficial Coordinador(a) de Tutoría JEC: Cumple (53–63), Cumple parcialmente (42–52), No cumple (21–41)',
      rangos: [
        {
          nivel: 'Cumple',
          min: 53,
          max: 63,
          estado_panel: 'Logrado',
          descripcion: 'El/la coordinador(a) de tutoría cumple con la función de manera oportuna, pertinente y sostenida.'
        },
        {
          nivel: 'Cumple parcialmente',
          min: 42,
          max: 52,
          estado_panel: 'En proceso',
          descripcion: 'El/la coordinador(a) de tutoría cumple parcialmente con la función o se encuentra en proceso de consolidación.'
        },
        {
          nivel: 'No cumple',
          min: 21,
          max: 41,
          estado_panel: 'Inicio',
          descripcion: 'El/la coordinador(a) de tutoría no cumple o cumple de forma mínima, sin responder al propósito pedagógico esperado.'
        }
      ]
    },
    tieneVisitas: true,
    tipoVisitas: 'mismos_items',
    visitas: ['2do Momento (V2)', '3er Momento (V3)'],
    extras: [
      { id: 'ex_coord', label: 'Coordinador(a) de tutoría', tipo: 'texto', required: true },
      { id: 'ex_coord_esp', label: 'Especialidad del coordinador(a)', tipo: 'texto', required: false },
      { id: 'ex_coord_condicion', label: 'Condición del coordinador(a)', tipo: 'seleccion', opciones: ['Nombrado(a)', 'Contratado(a)'], required: false },
      { id: 'ex_coord_dni', label: 'DNI del coordinador(a)', tipo: 'texto', required: false },
      { id: 'ex_coord_correo', label: 'Correo del coordinador(a)', tipo: 'texto', required: false },
      { id: 'ex_dir_nombre', label: 'Director(a) de la IE', tipo: 'texto', required: false },
      { id: 'ex_dir_condicion', label: 'Condición del director(a)', tipo: 'seleccion', opciones: ['Encargado(a)', 'Designado(a)'], required: false },
      { id: 'ex_dir_dni', label: 'DNI del director(a)', tipo: 'texto', required: false },
      { id: 'ex_dir_correo', label: 'Correo del director(a)', tipo: 'texto', required: false },
      { id: 'ex_cant_tut', label: 'N° de docentes tutores a cargo', tipo: 'numero', required: false },
      { id: 'ex_horas_visita', label: 'Horas pedagógicas / de acompañamiento', tipo: 'texto', required: false }
    ],
    secciones: [
      {
        nombre: 'Planificación de la tutoría grupal',
        items: [
          { id: 'ct_1', num: 1, texto: 'Orienta a los docentes tutores en la planificación colegiada de la tutoría grupal', evidencia: 'Acta con orientaciones para la tutoría grupal según necesidades estudiantiles' },
          { id: 'ct_2', num: 2, texto: 'Analiza las planificaciones de las sesiones de tutoría grupal con el fin de orientar su mejora', evidencia: 'Planificación de tutoría grupal revisada, con anotaciones y sugerencias escritas' },
          { id: 'ct_3', num: 3, texto: 'Brinda retroalimentación reflexiva, logrando compromisos de mejora con el docente tutor', evidencia: 'Registro de retroalimentación con compromisos acordados.' }
        ]
      },
      {
        nombre: 'Visita al aula',
        items: [
          { id: 'ct_4', num: 4, texto: 'Elabora un cronograma y comunica oportunamente a los docentes tutores a su cargo', evidencia: 'Cronograma de visita y evidencia de comunicados.' },
          { id: 'ct_5', num: 5, texto: 'Realiza visitas de acompañamiento al docente tutor de forma planificada, conforme a cronograma', evidencia: 'Registro de visitas de acompañamiento realizadas según cronograma establecido.' },
          { id: 'ct_6', num: 6, texto: 'Registra información utilizando el cuaderno de campo u otro instrumento de observación', evidencia: 'Cuaderno de campo u otro instrumento' },
          { id: 'ct_7', num: 7, texto: 'Prepara preguntas reflexivas para brindar la retroalimentación al docente tutor', evidencia: 'Cuaderno de campo u otro instrumento con preguntas elaboradas' },
          { id: 'ct_8', num: 8, texto: 'Brinda retroalimentación mediante un diálogo reflexivo con el docente tutor visitado', evidencia: 'Registro de retroalimentación (cuaderno de campo u otro instrumento).' }
        ]
      },
      {
        nombre: 'Reuniones colegiadas',
        items: [
          { id: 'ct_9', num: 9, texto: 'Planifica reuniones colegiadas orientadas al acompañamiento tutorial de los docentes', evidencia: 'Ficha de planificación de la reunión colegiada con propósito pedagógico, estrategias y recursos definidos.' },
          { id: 'ct_10', num: 10, texto: 'Conduce reuniones semanales de trabajo colegiado según lo planificado', evidencia: 'Acta de reunión colegiada' },
          { id: 'ct_11', num: 11, texto: 'Registra los acuerdos asumidos en las actas de las reuniones colegiadas', evidencia: 'Archivo organizado de actas de reuniones colegiadas.' }
        ]
      },
      {
        nombre: 'Tutoría individual y trabajo con las familias',
        items: [
          { id: 'ct_12', num: 12, texto: 'Asegura que los docentes realicen tutorías individuales según las necesidades de los estudiantes, incluyendo casos priorizados', evidencia: 'Registro de tutorías individuales realizadas por los docentes' },
          { id: 'ct_13', num: 13, texto: 'Coordina acciones con el psicólogo para identificar, atender y derivar casos priorizados', evidencia: 'Registro de coordinación con el psicólogo, que incluye acciones realizadas e identificación de casos priorizados.' },
          { id: 'ct_14', num: 14, texto: 'Coordina con el psicólogo espacios de orientación y encuentro con las familias', evidencia: 'Agenda o acta de reuniones con el psicólogo' },
          { id: 'ct_15', num: 15, texto: 'Gestiona junto al psicólogo las redes de apoyo de instituciones y redes comunitarias para familias vulnerables', evidencia: 'Registro de coordinación o acta de coordinación' }
        ]
      },
      {
        nombre: 'Participación estudiantil y orientación educativa permanente',
        items: [
          { id: 'ct_16', num: 16, texto: 'Realiza el seguimiento a los espacios de participación estudiantil', evidencia: 'Registro de seguimiento a las actividades de participación estudiantil (actas, informes o cronogramas).' },
          { id: 'ct_17', num: 17, texto: 'Planifica actividades específicas que promuevan la participación activa e inclusiva de los estudiantes', evidencia: 'Plan de Tutoría y Orientación Educativa (PTOE) actualizado en proceso de implementación o implementado.' },
          { id: 'ct_18', num: 18, texto: 'Gestiona y articula con docentes tutores y no tutores la implementación de la orientación educativa', evidencia: 'Plan de Tutoría y Orientación Educativa (PTOE) actualizado en proceso de implementación o implementado.' }
        ]
      },
      {
        nombre: 'Reuniones de trabajo con el equipo directivo de la institución educativa',
        items: [
          { id: 'ct_19', num: 19, texto: 'Participa activamente en las reuniones de trabajo colegiado con los directivos de la IE', evidencia: 'Actas de reuniones colegiadas con participación del Coordinador(a) de Tutoría' },
          { id: 'ct_20', num: 20, texto: 'Presenta a la dirección un informe sobre los hallazgos del proceso de acompañamiento a los docentes tutores', evidencia: 'Informe sobre los hallazgos del proceso de acompañamiento a los docentes tutores.' },
          { id: 'ct_21', num: 21, texto: 'Socializa los resultados del acompañamiento a la acción tutorial, proponiendo alternativas de mejora', evidencia: 'Informe sobre los hallazgos del proceso de acompañamiento a los docentes tutores.' }
        ]
      }
    ],
    tablas: [],
    compromisos: {
      habilitado: true,
      director: true,
      especialista: true,
      filasPorVisita: 3
    },
    version: '2026.1',
    esBorrador: false
  },

  // 8. MATERIALES EDUCATIVOS (CEBE/PRITE)
  ft_materiales_cebe: {
    id: 'ft_materiales_cebe',
    nombre: 'Ficha de Monitoreo de la Gestión y Uso Pedagógico de los Materiales Educativos en los CEBE y PRITE',
    nombreCorto: 'Materiales educativos (CEBE/PRITE)',
    descripcion: 'Verifica la recepción, distribución, uso pedagógico, seguimiento y conservación de los materiales educativos en los CEBE y PRITE de la UGEL 03.',
    icono: '📦',
    color: '#EAB308',
    modalidad: 'CEBE / PRITE',
    grupo: 'CEBE / PRITE',
    tipoRespuesta: 'si_no',
    escala: 'SI_NO_NA',
    regla_nivel: {
      tipo: 'porcentaje',
      escala: 'SI_NO_NA',
      umbrales: [
        { nivel: 'Logrado', min: 67, estado_panel: 'Logrado' },
        { nivel: 'En proceso', min: 34, max: 66, estado_panel: 'En proceso' },
        { nivel: 'Inicio', min: 0, max: 33, estado_panel: 'Inicio' }
      ]
    },
    tieneVisitas: false,
    tipoVisitas: 'mismos_items',
    visitas: [],
    extras: [
      { id: 'ex_ugel', label: 'UGEL', tipo: 'texto', required: false },
      { id: 'ex_cod_local', label: 'Código local', tipo: 'texto', required: false },
      { id: 'ex_rei', label: 'REI', tipo: 'texto', required: false },
      { id: 'ex_direccion', label: 'Dirección', tipo: 'texto', required: false },
      { id: 'ex_telefono', label: 'Teléfono', tipo: 'texto', required: false },
      { id: 'ex_directora', label: 'Directora', tipo: 'texto', required: false },
      { id: 'ex_correo', label: 'Correo Electrónico', tipo: 'texto', required: false },
      { id: 'ex_responsable', label: 'Responsable Del Monitoreo', tipo: 'texto', required: false }
    ],
    secciones: MATERIALES_CEBE_SECCIONES,
    tablas: [],
    compromisos: {
      habilitado: true,
      director: true,
      especialista: true,
      filasPorVisita: 2
    },
    version: '2026.1',
    esBorrador: false
  },

  // 9. MONITOREO EN CASCADA EBR — Acompañamiento del directivo al docente (RM N° 501-2025-MINEDU)
  // Nota: el nombre evita a propósito la palabra "directivo" para no activar las
  // heurísticas de ft_directivo (síntesis A–F, compromisos del director) en form-render/save.
  ft_cascada_ebr: {
    id: 'ft_cascada_ebr',
    nombre: 'Ficha de Monitoreo en Cascada EBR - Observación del acompañamiento al docente (RM N° 501-2025-MINEDU)',
    nombreCorto: 'Monitoreo en Cascada EBR',
    descripcion: 'Observación de acompañamiento del equipo de dirección al docente en el marco de la RM N° 501-2025-MINEDU. Escala: 1 = No cumple con el ítem · 2 = Cumple parcialmente el ítem · 3 = Cumple con el ítem.',
    icono: '🔁',
    color: '#0F766E',
    modalidad: 'EBR',
    tipoRespuesta: 'escala_1_3',
    regla_nivel: 'porcentaje',
    tieneVisitas: false,
    tipoVisitas: 'mismos_items',
    visitas: [],
    tituloTablas: 'DATOS INFORMATIVOS',
    pdfIncluirTablas: true,
    extras: [
      { id: 'ex_hora_inicio', label: 'Hora de inicio', tipo: 'texto', required: false },
      { id: 'ex_hora_fin', label: 'Hora de fin', tipo: 'texto', required: false }
    ],
    secciones: [
      {
        num: 'ASPECTO 1',
        nombre: 'PLANIFICACIÓN DE MONITOREO',
        items: [
          { id: 'cas_1', num: 1, texto: 'Cuenta con su plan de monitoreo (docentes y coordinadores), cronograma actualizado con las fichas e instrumentos aplicados del primer momento.', evidencia: 'Evidencias sugeridas: Carpeta pedagógica' },
          { id: 'cas_2', num: 2, texto: 'Presenta la sistematización del monitoreo realizado durante el primer momento.', evidencia: 'Evidencias sugeridas: Matriz de sistematización' },
          { id: 'cas_3', num: 3, texto: 'Cuenta con un planificador de acciones formativas a ejecutar a partir de las necesidades identificadas en el primer monitoreo.', evidencia: 'Evidencias sugeridas: Planificador / Plan de capacitación' },
          { id: 'cas_4', num: 4, texto: 'Acompaña a los docentes durante la realización de los colegiados.', evidencia: 'Evidencias sugeridas: Planificador, actas' },
          { id: 'cas_5', num: 5, texto: 'Se ha ejecutado durante la semana de gestión, asistencias técnicas a los docentes sobre planificación u otros temas pedagógicos.', evidencia: 'Evidencias sugeridas: Actas' },
          { id: 'cas_6', num: 6, texto: 'Verifica la estructura de la sesión de aprendizaje del docente a observar.', evidencia: 'Evidencias sugeridas: Sesión de aprendizaje' },
          { id: 'cas_7', num: 7, texto: 'Brinda retroalimentación sobre la planificación de la sesión de aprendizaje a observar.', evidencia: 'Evidencias sugeridas: Sesión de aprendizaje' }
        ]
      },
      {
        num: 'ASPECTO 2',
        nombre: 'ACOMPAÑAMIENTO PEDAGÓGICO',
        items: [
          { id: 'cas_8', num: 8, texto: 'Utiliza las rúbricas de observación de aula para el monitoreo y acompañamiento al docente.', evidencia: 'Evidencias: Instrumentos para el recojo de información (rúbrica, cuaderno de campo, matriz de diálogo reflexivo)' },
          { id: 'cas_9', num: 9, texto: 'Registra las evidencias de la práctica docente en relación a los propósitos planteados en la sesión de aprendizaje y para verificar el involucramiento de los estudiantes, relaciones entre docente estudiante y entre pares, así como la retroalimentación realizadas por el docente y el manejo del comportamiento durante el desarrollo de la sesión.', evidencia: 'Evidencias: Registro de las evidencias, cuaderno de campo' },
          { id: 'cas_10', num: 10, texto: 'Genera las condiciones para realizar el diálogo reflexivo con el docente (espacio, horario, preguntas, repreguntas, y/o ejemplos) priorizando las relacionadas con la promoción del pensamiento crítico y razonamiento.', evidencia: 'Evidencias: Observación del acompañamiento' },
          { id: 'cas_11', num: 11, texto: 'Durante el acompañamiento, formula preguntas y/o repreguntas para la reflexión en base a las evidencias obtenidas.', evidencia: 'Evidencias: Registro de las evidencias con formulación de preguntas' },
          { id: 'cas_12', num: 12, texto: 'Promueve la reflexión del docente sobre su práctica, en el marco del CNEB y/o herramientas pedagógicas del nivel brindadas por el MINEDU.', evidencia: 'Evidencias: Observación de la asesoría' },
          { id: 'cas_13', num: 13, texto: 'Comparte material de lectura u otros recursos (videos, links, fotocopias de libros, etc.) que permitan fortalecer los desempeños docentes.', evidencia: 'Evidencias: Observación de la asesoría' },
          { id: 'cas_14', num: 14, texto: 'Establecen acuerdos y compromisos de mejora a partir de la reflexión sobre la práctica pedagógica.', evidencia: 'Evidencias: Observación de la asesoría' }
        ]
      }
    ],
    tablas: [
      {
        id: 'tbl_cascada_directivos',
        autocompletar: 'directivos_colegio',
        selector: { etiqueta: 'Directivo acompañado', placeholder: '— Seleccione al Director(a) o Subdirector(a) —' },
        // Registros previos a la lista desplegable (16-12-2026) guardaban una fila f_sub: se sigue mostrando en el PDF
        filasLegado: [{ id: 'f_sub', etiqueta: 'Subdirector(a) (SD)' }],
        titulo: 'Datos del Director(a) y/o Subdirector(a)',
        descripcion: 'Seleccione al directivo que realiza el acompañamiento al docente: (D) Director · (SD) Subdirector.',
        nombreColumnaCategoria: 'Rol',
        columnas: [
          { id: 'c_cargo', nombre: 'Cargo', tipo: 'select', campo: 'cargo', opciones: ['Director(a) (D)', 'Subdirector(a) (SD)'] },
          { id: 'c_nombres', nombre: 'Nombres completos', tipo: 'texto' },
          { id: 'c_apellidos', nombre: 'Apellidos completos', tipo: 'texto' },
          { id: 'c_doc', nombre: 'Documento de identidad', tipo: 'texto' },
          { id: 'c_tel', nombre: 'Teléfono', tipo: 'texto' },
          { id: 'c_correo', nombre: 'Correo electrónico', tipo: 'texto' }
        ],
        filas: [
          { id: 'f_dir', etiqueta: 'Directivo acompañado' }
        ]
      },
      {
        id: 'tbl_cascada_especialista',
        autocompletar: 'especialista_responsable',
        selector: { etiqueta: 'Especialista que realiza el monitoreo', placeholder: '— Seleccione al especialista —' },
        titulo: 'Datos del especialista',
        descripcion: 'La fecha de aplicación se registra en "Fecha" y las horas en "Hora de inicio" / "Hora de fin".',
        nombreColumnaCategoria: 'Rol',
        columnas: [
          { id: 'c_nombres', nombre: 'Nombres completos', tipo: 'texto' },
          { id: 'c_apellidos', nombre: 'Apellidos completos', tipo: 'texto' },
          { id: 'c_doc', nombre: 'Documento de identidad', tipo: 'texto' },
          { id: 'c_cel', nombre: 'Celular', tipo: 'texto' }
        ],
        filas: [
          { id: 'f_esp', etiqueta: 'Especialista' }
        ]
      },
      {
        id: 'tbl_cascada_docente',
        titulo: 'Datos del docente observado',
        nombreColumnaCategoria: 'Rol',
        columnas: [
          { id: 'c_nombres', nombre: 'Nombres completos', tipo: 'texto' },
          { id: 'c_apellidos', nombre: 'Apellidos completos', tipo: 'texto' },
          { id: 'c_doc', nombre: 'Documento de identidad', tipo: 'texto' },
          { id: 'c_grado', nombre: 'Grado/Sección', tipo: 'texto' },
          { id: 'c_condicion', nombre: 'Condición', tipo: 'texto' },
          { id: 'c_area', nombre: 'Área', tipo: 'texto' },
          { id: 'c_titulo', nombre: 'Título de la sesión y/o proyecto', tipo: 'area' }
        ],
        filas: [
          { id: 'f_doc', etiqueta: 'Docente observado' }
        ]
      },
      {
        id: 'tbl_cascada_cierre',
        ubicacion: 'final',
        titulo: 'Observaciones, recomendaciones y compromisos',
        descripcion: 'Completar al cierre del acompañamiento.',
        nombreColumnaCategoria: 'Registro',
        columnas: [
          { id: 'c_obs', nombre: 'Observaciones', tipo: 'area' },
          { id: 'c_rec', nombre: 'Recomendaciones', tipo: 'area' },
          { id: 'c_comp', nombre: 'Compromisos', tipo: 'area' }
        ],
        filas: [
          { id: 'f_cierre', etiqueta: 'Acompañamiento' }
        ]
      }
    ],
    compromisos: {
      habilitado: true,
      director: true,
      especialista: true,
      filasPorVisita: 3
    },
    version: '2026.1',
    esBorrador: false
  }
};

// Mapa canónico de resolución de aliases históricos (EBR y JEC) para no duplicar fichas en el catálogo
export const ALIAS_A_PLANTILLA_BASE = {
  ft_ebr_gestion_1er: 'ft_gestion_ugel03_ebr',
  ft_ebr_gestion: 'ft_gestion_ugel03_ebr',
  ft_ebr_gestion_2do: 'ft_gestion_ugel03_ebr',
  ft_ebr_gestion_3er: 'ft_gestion_ugel03_ebr',
  ft_jec: 'ft_msejec_2do',
  ft_msejec_1er: 'ft_msejec_2do',
  ft_msejec_3er: 'ft_msejec_2do',
  ft_coord_tutoria: 'ft_coord_tutoria_jec',
};
