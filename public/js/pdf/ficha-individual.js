/* =========================================================================
   pdf/ficha-individual.js — Generador oficial de PDF para Fichas Individuales
   de Monitoreo (Directivo, Coordinador de Tutoría JEC, Coordinador Pedagógico, etc.)
   UGEL 03 · AGEBRE
   ========================================================================= */

import {
  createOfficialPdfDocument,
  formatDate,
  getLimaDateStr,
  sanitizeFilename,
  drawVectorCheckmark,
  drawVectorCheckbox,
  formatPersonName,
  resolveDirectorData
} from '../pdf-core.js?v=20261125_v6';

import {
  OFFICIAL_DIRECTIVO_ITEMS,
  OFFICIAL_DIRECTIVO_DIMENSIONS
} from './constants.js';

import { exportEbrGestionFichaPdf } from './ficha-ebr.js?v=20261125_v6';
import { exportJecFichaPdf } from './ficha-jec.js?v=20261125_v6';

import {
  isFichaEbrGestionEscolar,
  isFichaJec,
  isFichaCoordTutoriaJec,
  isFichaCoordPedagogico,
  isFichaEspecialistaJec,
  isFichaMonitoreoDocente,
  isFichaMaterialesCebe
} from '../calc/detectors.js';

import { _obtenerValorDocente } from '../matriz/format-helpers.js';

import {
  ESPECIALISTA_JEC_OFICIAL,
  REGLA_NIVEL_COORD_TUTORIA_JEC,
  REGLA_NIVEL_COORD_PEDAGOGICO
} from '../calc/reglas.js';

import {
  getNivelCoordTutoriaJec,
  getNivelCoordPedagogicoJec
} from '../calc/evaluador.js';

import { calcScore, buildResponseValMap, resolveItemValue } from '../calcEngine.js?v=20261103_v8';
import { resolverFilasTabla } from '../domain/fichas/tablas-dinamicas.js';

/**
 * Formatea el valor individual de un ítem para su presentación en el PDF individual
 * según la escala y tipo de respuesta de la ficha.
 * @param {any} val
 * @param {Object} ft
 * @returns {string}
 */
function formatIndividualItemVal(val, ft) {
  if (val === undefined || val === null || String(val).trim() === '' || val === 'Sin datos') {
    return 'Sin datos';
  }
  const raw = String(val).trim();
  const vLower = raw.toLowerCase();
  const tipoResp = String(ft?.tipoRespuesta || '').toLowerCase();
  const escala = String(ft?.escala || '').toUpperCase();
  const isSiNo = tipoResp === 'si_no' || escala === 'SI_NO' || escala === 'SI_NO_NA' || tipoResp.includes('si_no') || escala.includes('SI_NO');

  if (isSiNo) {
    if (vLower === 'si' || vLower === 'sí') return 'Sí';
    if (vLower === 'no') return 'No';
    if (vLower === 'na' || vLower === 'n/a') return 'N/A';
    return raw;
  }
  if (tipoResp === 'nivel_1_4' || escala === 'NIVEL_1_4' || tipoResp === 'escala_1_4' || escala === 'ESCALA_1_4' || isFichaMonitoreoDocente(ft)) {
    if (vLower === '4' || vLower === 'iv') return 'IV (Destacado)';
    if (vLower === '3' || vLower === 'iii') return 'III (Suficiente)';
    if (vLower === '2' || vLower === 'ii') return 'II (En proceso)';
    if (vLower === '1' || vLower === 'i') return 'I (Muy deficiente)';
    if (vLower === 'na' || vLower === 'n/a') return 'N/A';
    return raw;
  }
  if (tipoResp === 'escala_1_3' || escala === 'ESCALA_1_3' || isFichaCoordTutoriaJec(ft) || isFichaCoordPedagogico(ft)) {
    if (vLower === '3') return '3 (Logrado)';
    if (vLower === '2') return '2 (En proceso)';
    if (vLower === '1') return '1 (Inicio)';
    if (vLower === 'na' || vLower === 'n/a') return 'N/A';
    return raw;
  }
  if (tipoResp === 'ips' || escala === 'IPL') {
    if (vLower === 'logrado') return 'Logrado';
    if (vLower === 'proceso') return 'Proceso';
    if (vLower === 'inicio') return 'Inicio';
    if (vLower === 'na' || vLower === 'n/a') return 'N/A';
    return raw;
  }
  if (vLower === 'si' || vLower === 'sí') return 'Sí';
  if (vLower === 'no') return 'No';
  if (vLower === 'na' || vLower === 'n/a') return 'N/A';
  if (vLower === 'logrado') return 'Logrado';
  if (vLower === 'proceso') return 'Proceso';
  if (vLower === 'inicio') return 'Inicio';
  return raw;
}

/**
 * Exporta una Ficha de Monitoreo Individual a PDF en orientación VERTICAL (Portrait)
 */
export async function exportFichaIndividualPdf(sub, fichaType, colegio = null, downloadConfig = {}) {
  if (!sub || !fichaType) {
    throw new Error('Ficha o Tipo de Ficha no definido');
  }

  if (isFichaEbrGestionEscolar(fichaType)) {
    return await exportEbrGestionFichaPdf(sub, fichaType, colegio, downloadConfig);
  }

  if (isFichaJec(fichaType)) {
    return await exportJecFichaPdf(sub, fichaType, colegio, downloadConfig);
  }

  const rawTypeName = (fichaType.nombre || 'EVALUACIÓN').trim();
  const isDocenteFicha = isFichaMonitoreoDocente(fichaType) || isFichaMonitoreoDocente(sub);
  const isDirectivoFicha = !isDocenteFicha && ((fichaType.id || '').includes('directivo') || rawTypeName.toLowerCase().includes('directivo'));
  const isNivel14 = fichaType.tipoRespuesta === 'nivel_1_4' || fichaType.tipoRespuesta === 'escala_1_4' || isDirectivoFicha || isDocenteFicha;

  // F5: Título limpio sin duplicaciones
  const title = /^ficha\s+de\s+monitoreo/i.test(rawTypeName)
    ? rawTypeName.toUpperCase()
    : `FICHA DE MONITOREO — ${rawTypeName.toUpperCase()}`;

  const ieName = sub.institucion || (colegio ? colegio.ie : 'Institución Educativa');
  const fechaVisita = formatDate(sub.fecha);
  const numVisita = sub.visita ? `Visita N.° ${sub.visita}` : 'Visita única';
  const isJecFicha = isFichaEspecialistaJec(fichaType) || isFichaEspecialistaJec(sub);
  const responsable = isJecFicha
    ? ESPECIALISTA_JEC_OFICIAL.nombresApellidos
    : ((sub.responsable && !/^\d+$/.test(String(sub.responsable).trim()) && !sub.responsable.includes('@')) ? sub.responsable : 'Especialista UGEL 03');
  const dirData = resolveDirectorData(sub, colegio);
  const director = dirData.nombre;
  const ugel = sub.ugel || 'UGEL 03';
  const red = sub.red || (colegio ? colegio.rei : '—');

  // Datos específicos para ficha de docentes
  const docenteNombre = sub.docente || sub.docenteNombre || _obtenerValorDocente(sub, 'docenteNombre') || '';
  const docenteDni = sub.docenteDni || _obtenerValorDocente(sub, 'docenteDni') || '';
  const docenteNivel = sub.docenteNivel || _obtenerValorDocente(sub, 'docenteNivel') || '';
  const docenteGrado = sub.docenteGrado || _obtenerValorDocente(sub, 'docenteGrado') || '';
  const docenteSeccion = sub.docenteSeccion || _obtenerValorDocente(sub, 'docenteSeccion') || '';
  const docenteArea = sub.docenteArea || _obtenerValorDocente(sub, 'docenteArea') || '';
  const docenteMatriculados = sub.docenteEstMatriculados || _obtenerValorDocente(sub, 'docenteEstMatriculados') || '0';
  const docenteAsistentes = sub.docenteEstAsistentes || _obtenerValorDocente(sub, 'docenteEstAsistentes') || '0';
  const docenteDiscapacidad = sub.docenteEstDiscapacidad || _obtenerValorDocente(sub, 'docenteEstDiscapacidad') || '0';
  const docenteMonitor = sub.docenteMonitor || _obtenerValorDocente(sub, 'docenteMonitor') || responsable || 'Especialista UGEL 03';

  // Párrafo introductorio oficial (opcional, activo por defecto)
  let introParagraph = '';
  if (downloadConfig.incluirIntro !== false) {
    if (isDocenteFicha) {
      introParagraph = `En la ciudad de Lima, con fecha ${fechaVisita}, se procedió a realizar la jornada de monitoreo pedagógico correspondiente a la ${numVisita} en la institución educativa ${ieName}, perteneciente a la ${ugel} y ${red ? 'RED/REI ' + red : 'jurisdicción asignada'}, a cargo del especialista monitor ${docenteMonitor}, observando la práctica pedagógica del docente ${docenteNombre || 'del aula'} en el área de ${docenteArea || 'curricular'}. A continuación, se detallan los resultados de la observación y los compromisos asumidos.`;
    } else {
      introParagraph = `En la ciudad de Lima, con fecha ${fechaVisita}, se procedió a realizar la jornada de monitoreo y acompañamiento institucional correspondiente a la ${numVisita} en la institución educativa ${ieName}, perteneciente a la ${ugel} y ${red ? 'RED/REI ' + red : 'jurisdicción asignada'}, a cargo del especialista ${responsable}, con la presencia y coordinación de la dirección escolar a cargo de ${director}. A continuación, se detallan los resultados obtenidos y los compromisos asumidos.`;
    }
  }

  // Extraer valores adicionales de cabecera si están guardados en sub.extras
  const subExtras = sub.extras || [];
  const getExtraVal = (pattern) => {
    const found = subExtras.find(x => x && x.label && x.label.toLowerCase().includes(pattern.toLowerCase()));
    return found ? found.value : '';
  };

  const directorDni = (dirData.dni && dirData.dni !== '—') ? dirData.dni : (sub.directorDni || getExtraVal('dni del directivo') || (colegio && colegio.director ? (colegio.director.dni || '') : '') || '');
  const monitorDni = sub.monitorDni || getExtraVal('dni del monitor') || '';
  const condicion = (dirData.condicion && dirData.condicion !== '—') ? dirData.condicion : (sub.condicion || getExtraVal('condición') || getExtraVal('condicion') || (colegio ? colegio.tipoGestion : '') || '');
  const nivelAtencion = sub.nivelAtencion || getExtraVal('nivel educativo') || (colegio ? (colegio.nivelServicio || colegio.modalidad) : '') || '';
  const turnoAtencion = sub.turnoAtencion || getExtraVal('turno de atención') || getExtraVal('turno de atencion') || (colegio ? colegio.turnos : '') || '';
  const turnoVisitado = sub.turnoVisitado || getExtraVal('turno visitado') || '';
  const horaInicio = sub.horaInicio || getExtraVal('hora de inicio') || '';
  const horaTermino = sub.horaTermino || getExtraVal('hora de término') || getExtraVal('hora de termino') || '';
  const horarioStr = (horaInicio && horaTermino) ? `${horaInicio} – ${horaTermino}` : (horaInicio || horaTermino || '—');
  const codLocal = sub.codigoLocal || sub.codLocal || sub.codigoModular || (colegio ? (colegio.codigoLocal || colegio.codigoModular) : '') || '';

  const isCoordTutoria = isFichaCoordTutoriaJec(fichaType);
  const isCoordPedagogico = isFichaCoordPedagogico(fichaType);
  let tutoriaPts = sub.puntaje;
  let tutoriaNivel = sub.nivel_cumplimiento;
  let tutoriaDesc = sub.descripcion_cumplimiento;
  let tutoriaPct = null;

  if (isCoordTutoria) {
    if (tutoriaPts === undefined || tutoriaPts === null || !tutoriaNivel) {
      const stats = calcScore(sub.respuestas || [], { ...fichaType, regla_nivel: fichaType.regla_nivel || REGLA_NIVEL_COORD_TUTORIA_JEC });
      tutoriaPts = stats.puntaje;
      tutoriaNivel = stats.estado.nivel;
      tutoriaDesc = stats.estado.descripcion;
      tutoriaPct = stats.pct;
    } else {
      tutoriaPct = Math.round((tutoriaPts / 63) * 100);
      if (!tutoriaDesc) {
        tutoriaDesc = getNivelCoordTutoriaJec(tutoriaPts).descripcion;
      }
    }
  }

  let pedagPts = sub.puntaje;
  let pedagNivel = sub.nivel_cumplimiento;
  let pedagDesc = sub.descripcion_cumplimiento;
  let pedagPct = null;

  if (isCoordPedagogico) {
    // Si no está calculado o si fue guardado erróneamente con la base de 63 de Tutoría, recalcular con base oficial de 51
    if (pedagPts === undefined || pedagPts === null || !pedagNivel || sub.puntaje_maximo === 63) {
      const stats = calcScore(sub.respuestas || [], { ...fichaType, regla_nivel: REGLA_NIVEL_COORD_PEDAGOGICO });
      pedagPts = stats.puntaje;
      pedagNivel = stats.estado.nivel;
      pedagDesc = stats.estado.descripcion;
      pedagPct = stats.pct;
    } else {
      pedagPct = Math.round((pedagPts / 51) * 100);
      if (!pedagDesc) {
        pedagDesc = getNivelCoordPedagogicoJec(pedagPts).descripcion;
      }
    }
  }

  const customTables = [];
  let tableHeaders = [];
  let tableRows = [];
  let columnStyles = {};

  const vNumInd = Number(sub.visita) || 1;
  const vKeyInd = `v${vNumInd}`;
  let respuestas = sub.respuestas;
  if (!respuestas || (Array.isArray(respuestas) && respuestas.length === 0) || (typeof respuestas === 'object' && !Array.isArray(respuestas) && Object.keys(respuestas).length === 0)) {
    if (sub.respuestasPorVisita && sub.respuestasPorVisita[vKeyInd]) {
      respuestas = sub.respuestasPorVisita[vKeyInd];
    } else if (sub.items) {
      respuestas = sub.items;
    } else {
      respuestas = [];
    }
  }

  if (isNivel14) {
    // =========================================================================
    // F1: BLOQUE DATOS GENERALES (TABLA ESTRUCTURADA 6 COLUMNAS CON CASILLAS)
    // =========================================================================
    const lblStyle = { fillColor: [240, 243, 248], fontStyle: 'bold', textColor: [18, 41, 77], fontSize: 7.5, valign: 'middle' };
    const valStyle = { fillColor: [255, 255, 255], textColor: [15, 27, 45], fontSize: 7.5, valign: 'middle' };
    const valGrayStyle = { fillColor: [255, 255, 255], textColor: [138, 151, 168], fontStyle: 'italic', fontSize: 7.5, valign: 'middle' };

    const fmtVal = (v) => {
      if (!v || v === '—' || String(v).trim() === '') {
        return { content: 'No registrado', styles: valGrayStyle };
      }
      return { content: String(v).trim(), styles: valStyle };
    };

    // Parseo de casillas de Condición
    const condUp = condicion.toUpperCase();
    const isDesig = condUp.includes('DESIGNAD');
    const isEncarg = condUp.includes('ENCARGAD');
    const isOtroCond = !isDesig && !isEncarg && condUp !== '' && condUp !== '—';
    const otroCondLabel = isOtroCond ? `Otro: ${condicion}` : 'Otro: ____';

    // Parseo de casillas de Nivel Educativo
    const nivUp = nivelAtencion.toUpperCase();
    const hasIni = nivUp.includes('INICIAL');
    const hasPrim = nivUp.includes('PRIMARIA');
    const hasSec = nivUp.includes('SECUNDARIA');
    const hasEbe = nivUp.includes('EBE') || nivUp.includes('ESPECIAL') || nivUp.includes('BÁSICA ESPECIAL');

    // Parseo de casillas de Turno de Atención
    const turUp = turnoAtencion.toUpperCase();
    const hasTurM = turUp.includes('MAÑANA') || turUp.includes('MANANA');
    const hasTurT = turUp.includes('TARDE');

    // Parseo de casillas de Turno Visitado
    const visUp = turnoVisitado.toUpperCase();
    const visM = visUp.includes('MAÑANA') || visUp.includes('MANANA');
    const visT = visUp.includes('TARDE');

    let generalDataRows;
    if (isDocenteFicha) {
      // Casillas de Nivel Educativo del Docente
      const dNivUp = String(docenteNivel).toUpperCase();
      const docHasIni = dNivUp.includes('INICIAL');
      const docHasPrim = dNivUp.includes('PRIMARIA');
      const docHasSec = dNivUp.includes('SECUNDARIA');
      const docHasEbe = dNivUp.includes('EBE') || dNivUp.includes('ESPECIAL');

      generalDataRows = [
        [
          { content: 'Institución Educativa', styles: lblStyle },
          { content: ieName.toUpperCase(), colSpan: 5, styles: { ...valStyle, fontStyle: 'bold' } }
        ],
        [
          { content: 'Código local / Modular', styles: lblStyle },
          { content: codLocal || '—', styles: valStyle },
          { content: 'UGEL', styles: lblStyle },
          { content: ugel || 'UGEL 03', styles: valStyle },
          { content: 'RED / REI', styles: lblStyle },
          { content: red || '—', styles: { ...valStyle, fontStyle: 'bold' } }
        ],
        [
          { content: 'Docente Observado(a)', styles: lblStyle },
          { content: (docenteNombre && docenteNombre !== '—') ? formatPersonName(docenteNombre).toUpperCase() : 'No registrado', colSpan: 3, styles: (docenteNombre && docenteNombre !== '—') ? { ...valStyle, fontStyle: 'bold' } : valGrayStyle },
          { content: 'DNI', styles: lblStyle },
          fmtVal(docenteDni)
        ],
        [
          { content: 'Nivel educativo', styles: lblStyle },
          {
            content: '',
            colSpan: 5,
            styles: valStyle,
            raw: {
              isCheckboxes: true,
              items: [
                { label: 'Inicial', checked: docHasIni },
                { label: 'Primaria', checked: docHasPrim },
                { label: 'Secundaria', checked: docHasSec },
                { label: 'EBE', checked: docHasEbe }
              ]
            }
          }
        ],
        [
          { content: 'Grado', styles: lblStyle },
          fmtVal(docenteGrado),
          { content: 'Sección', styles: lblStyle },
          fmtVal(docenteSeccion),
          { content: 'N.° de Visita', styles: lblStyle },
          { content: numVisita, styles: { ...valStyle, fontStyle: 'bold' } }
        ],
        [
          { content: 'Área Curricular', styles: lblStyle },
          { content: docenteArea || '—', colSpan: 5, styles: { ...valStyle, fontStyle: 'bold' } }
        ],
        [
          { content: 'Est. Matriculados', styles: lblStyle },
          { content: String(docenteMatriculados), styles: { ...valStyle, halign: 'center' } },
          { content: 'Est. Asistentes', styles: lblStyle },
          { content: String(docenteAsistentes), styles: { ...valStyle, halign: 'center' } },
          { content: 'Est. c/ Discapacidad', styles: lblStyle },
          { content: String(docenteDiscapacidad), styles: { ...valStyle, halign: 'center' } }
        ],
        [
          { content: 'Observador / Monitor', styles: lblStyle },
          { content: docenteMonitor ? formatPersonName(docenteMonitor).toUpperCase() : 'No registrado', colSpan: 3, styles: valStyle },
          { content: 'Fecha de visita', styles: lblStyle },
          { content: fechaVisita, styles: valStyle }
        ],
        [
          { content: 'Horario de Observación', styles: lblStyle },
          { content: (sub.horaInicio && sub.horaTermino) ? `${sub.horaInicio} – ${sub.horaTermino}` : (sub.horaInicio || horarioStr || 'No registrado'), colSpan: 5, styles: horarioStr !== '—' ? valStyle : valGrayStyle }
        ]
      ];
    } else {
      generalDataRows = [
        [
          { content: 'Institución Educativa', styles: lblStyle },
          { content: ieName.toUpperCase(), colSpan: 5, styles: { ...valStyle, fontStyle: 'bold' } }
        ],
        [
          { content: 'Código local', styles: lblStyle },
          { content: codLocal || '—', styles: valStyle },
          { content: 'UGEL', styles: lblStyle },
          { content: ugel || 'UGEL 03', styles: valStyle },
          { content: 'REI / RED', styles: lblStyle },
          { content: red || '—', styles: valStyle }
        ],
        [
          { content: 'Nombre del directivo', styles: lblStyle },
          { content: director && director !== '—' ? formatPersonName(director).toUpperCase() : 'No registrado', colSpan: 3, styles: director && director !== '—' ? { ...valStyle, fontStyle: 'bold' } : valGrayStyle },
          { content: 'DNI', styles: lblStyle },
          fmtVal(directorDni)
        ],
        [
          { content: 'Condición', styles: lblStyle },
          {
            content: '',
            colSpan: 5,
            styles: valStyle,
            raw: {
              isCheckboxes: true,
              items: [
                { label: 'Designado', checked: isDesig },
                { label: 'Encargado', checked: isEncarg },
                { label: otroCondLabel, checked: isOtroCond }
              ]
            }
          }
        ],
        [
          { content: 'Nivel educativo', styles: lblStyle },
          {
            content: '',
            colSpan: 5,
            styles: valStyle,
            raw: {
              isCheckboxes: true,
              items: [
                { label: 'Inicial', checked: hasIni },
                { label: 'Primaria', checked: hasPrim },
                { label: 'Secundaria', checked: hasSec },
                { label: 'EBE', checked: hasEbe }
              ]
            }
          }
        ],
        [
          { content: 'Turno de atención', styles: lblStyle },
          {
            content: '',
            colSpan: 2,
            styles: valStyle,
            raw: {
              isCheckboxes: true,
              items: [
                { label: 'Mañana', checked: hasTurM },
                { label: 'Tarde', checked: hasTurT }
              ]
            }
          },
          { content: 'Turno visitado', styles: lblStyle },
          {
            content: '',
            colSpan: 2,
            styles: valStyle,
            raw: {
              isCheckboxes: true,
              items: [
                { label: 'Mañana', checked: visM },
                { label: 'Tarde', checked: visT }
              ]
            }
          }
        ],
        [
          { content: 'Nombre del monitor', styles: lblStyle },
          { content: responsable ? formatPersonName(responsable).toUpperCase() : 'No registrado', colSpan: 3, styles: valStyle },
          { content: 'DNI', styles: lblStyle },
          fmtVal(monitorDni)
        ],
        [
          { content: 'Fecha de visita', styles: lblStyle },
          { content: fechaVisita, styles: valStyle },
          { content: 'Horario', styles: lblStyle },
          { content: horarioStr !== '—' ? horarioStr : 'No registrado', styles: horarioStr !== '—' ? valStyle : valGrayStyle },
          { content: 'N.° de Visita', styles: lblStyle },
          { content: numVisita, styles: { ...valStyle, fontStyle: 'bold' } }
        ]
      ];
    }

    customTables.push({
      title: isDocenteFicha ? 'DATOS GENERALES DEL MONITOREO PEDAGÓGICO' : 'DATOS GENERALES DE LA VISITA',
      minHeight: 140,
      tableHeaders: null,
      tableRows: generalDataRows,
      styles: {
        minCellHeight: 18,
        cellPadding: { top: 3.5, right: 4, bottom: 3.5, left: 4 }
      },
      columnStyles: {
        0: { cellWidth: 115 },
        1: { cellWidth: 95 },
        2: { cellWidth: 55 },
        3: { cellWidth: 95 },
        4: { cellWidth: 55 },
        5: { cellWidth: 96 }
      },
      didDrawCell: (data) => {
        if (!data || data.section !== 'body' || !data.cell || !data.cell.raw) return;
        const rawObj = data.cell.raw;
        const cellMeta = (rawObj.isCheckboxes && Array.isArray(rawObj.items)) ? rawObj : rawObj.raw;
        if (cellMeta && cellMeta.isCheckboxes) {
          const doc = data.doc;
          if (!doc) return;
          const items = cellMeta.items || [];
          const boxSize = 7.5;
          const boxY = data.cell.y + (data.cell.height - boxSize) / 2;
          let curX = data.cell.x + 8;

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(15, 27, 45);

          items.forEach(it => {
            drawVectorCheckbox(doc, curX, boxY, boxSize, it.checked, 'X', [18, 41, 77]);
            doc.text(it.label, curX + boxSize + 3.5, boxY + 6);
            curX += boxSize + 3.5 + doc.getTextWidth(it.label) + 12;
          });
        }
      }
    });

    // =========================================================================
    // 2. ESCALA DE VALORACIÓN (NIVELES DESCRIPTIVOS CON TONOS SUAVES)
    // =========================================================================
    customTables.push({
      title: 'ESCALA DE VALORACIÓN (NIVELES DESCRIPTIVOS)',
      subtitle: isDocenteFicha
        ? 'Criterios de valoración del desempeño pedagógico en el aula según rúbricas oficiales (DRELM/MINEDU).'
        : 'Criterios de valoración del desempeño y gestión directiva institucional.',
      minHeight: 80,
      tableHeaders: ['Nivel', 'Valor', 'Descriptor'],
      tableRows: [
        [
          { content: 'IV', styles: { halign: 'center', fontStyle: 'bold', fillColor: [236, 253, 245], textColor: [4, 120, 87] } },
          { content: '100%', styles: { halign: 'center', fontStyle: 'bold', fillColor: [236, 253, 245], textColor: [4, 120, 87] } },
          { content: 'Evidencia el cumplimiento integral de los criterios establecidos para el aspecto evaluado. Las acciones desarrolladas son consistentes, sistemáticas y se encuentran debidamente sustentadas con evidencias verificables, contribuyendo al logro de los resultados previstos.', styles: { fontSize: 7.2 } }
        ],
        [
          { content: 'III', styles: { halign: 'center', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [180, 83, 9] } },
          { content: '75%', styles: { halign: 'center', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [180, 83, 9] } },
          { content: 'Evidencia el cumplimiento de la mayoría de los criterios establecidos para el aspecto evaluado. Si bien se observan avances significativos y acciones orientadas al logro de resultados, aún existen aspectos que requieren fortalecimiento para asegurar un desempeño plenamente satisfactorio.', styles: { fontSize: 7.2 } }
        ],
        [
          { content: 'II', styles: { halign: 'center', fontStyle: 'bold', fillColor: [255, 237, 213], textColor: [194, 65, 12] } },
          { content: '50%', styles: { halign: 'center', fontStyle: 'bold', fillColor: [255, 237, 213], textColor: [194, 65, 12] } },
          { content: 'Evidencia el cumplimiento parcial de los criterios establecidos para el aspecto evaluado. Las acciones desarrolladas muestran avances incipientes o poco sistemáticos, requiriendo asistencia técnica y seguimiento para consolidar su implementación.', styles: { fontSize: 7.2 } }
        ],
        [
          { content: 'I', styles: { halign: 'center', fontStyle: 'bold', fillColor: [254, 226, 226], textColor: [185, 28, 28] } },
          { content: '25%', styles: { halign: 'center', fontStyle: 'bold', fillColor: [254, 226, 226], textColor: [185, 28, 28] } },
          { content: 'No evidencia el cumplimiento de los criterios mínimos establecidos para el aspecto evaluado. Las acciones desarrolladas resultan insuficientes para garantizar el logro de los resultados esperados, requiriendo acciones prioritarias de fortalecimiento y acompañamiento.', styles: { fontSize: 7.2 } }
        ]
      ],
      columnStyles: {
        0: { cellWidth: 36 },
        1: { cellWidth: 44 },
        2: { cellWidth: 431 }
      }
    });

    // =========================================================================
    // 3. DIMENSIONES A–F (TABLAS CON CASILLAS COLOREADAS Y CHECKMARKS VECTORIALES)
    // =========================================================================
    let globalItemCounter = 1;
    const dimensionAverages = [];
    const levelCounts = { 4: 0, 3: 0, 2: 0, 1: 0 };
    let totalScoreSum = 0;
    let totalScoreCount = 0;

    const sectionsToRender = (fichaType.secciones && fichaType.secciones.length > 0)
      ? fichaType.secciones
      : OFFICIAL_DIRECTIVO_DIMENSIONS.map(d => ({
        nombre: d.nombre,
        items: Array.from({ length: d.itemsCount }, (_, i) => ({
          id: `dir_${d.id.toLowerCase()}_${i + 1}`,
          texto: OFFICIAL_DIRECTIVO_ITEMS[d.startIdx + i]
        }))
      }));

    sectionsToRender.forEach((sec, sIdx) => {
      let dimSum = 0;
      let dimCount = 0;

      const secRows = (sec.items || []).map(it => {
        const itemNum = globalItemCounter++;
        const resp = respuestas.find(r => r.id === it.id) || respuestas[itemNum - 1];
        const rawVal = resp ? String(resp.valor || '').trim() : '';
        const evid = resp ? (resp.evidencia || '') : '';

        let valNum = null;
        if (rawVal === '4' || rawVal.toLowerCase() === 'iv') valNum = 4;
        else if (rawVal === '3' || rawVal.toLowerCase() === 'iii') valNum = 3;
        else if (rawVal === '2' || rawVal.toLowerCase() === 'ii') valNum = 2;
        else if (rawVal === '1' || rawVal.toLowerCase() === 'i') valNum = 1;

        if (valNum !== null) {
          levelCounts[valNum]++;
          const score = valNum === 4 ? 100 : (valNum === 3 ? 75 : (valNum === 2 ? 50 : 25));
          dimSum += score;
          dimCount++;
          totalScoreSum += score;
          totalScoreCount++;
        }

        // F7: Garantizar redacción oficial verbatim del ítem
        const itemOfficialText = (isDirectivoFicha && OFFICIAL_DIRECTIVO_ITEMS[itemNum]) || it.texto;

        // F3: Celda de nivel con fondo suave y marca vectorial
        const makeLevelCell = (lvl) => {
          if (valNum === lvl) {
            let bg = [236, 253, 245];
            if (lvl === 3) bg = [254, 243, 199];
            else if (lvl === 2) bg = [255, 237, 213];
            else if (lvl === 1) bg = [254, 226, 226];
            return {
              content: '',
              isCheckmark: true,
              level: lvl,
              raw: { isCheckmark: true, level: lvl },
              styles: { fillColor: bg, halign: 'center', valign: 'middle' }
            };
          }
          return { content: '', styles: { fillColor: [255, 255, 255] } };
        };

        // F6: Evidencia vacía en blanco (sin '—')
        const evidText = (evid && evid !== '—') ? evid.trim() : '';

        return [
          String(itemNum),
          itemOfficialText,
          makeLevelCell(1),
          makeLevelCell(2),
          makeLevelCell(3),
          makeLevelCell(4),
          evidText
        ];
      });

      const dimPct = dimCount ? Math.round(dimSum / dimCount) : null;
      const dimStatus = dimPct === null ? 'Sin datos' : (dimPct >= 85 ? 'Logrado' : (dimPct >= 70 ? 'En proceso' : 'Por mejorar'));
      const dimStatusCol = dimPct >= 85 ? [5, 150, 105] : (dimPct >= 70 ? [217, 119, 6] : [220, 38, 38]);

      dimensionAverages.push({
        nombre: sec.nombre || `Dimensión ${sIdx + 1}`,
        itemsCount: (sec.items || []).length,
        pct: dimPct,
        status: dimStatus,
        statusColor: dimStatusCol
      });

      // Fila de cierre con promedio de dimensión
      secRows.push([
        {
          content: `Promedio de la dimensión: ${dimPct !== null ? dimPct + '%' : '—'}  ·  ${dimStatus.toUpperCase()}`,
          colSpan: 7,
          styles: {
            halign: 'right',
            fontStyle: 'bold',
            fillColor: [247, 249, 252],
            textColor: dimStatusCol,
            fontSize: 8
          }
        }
      ]);

      // Dimensión con título oficial
      const dimTitleOfficial = (isDirectivoFicha && OFFICIAL_DIRECTIVO_DIMENSIONS[sIdx]) ? OFFICIAL_DIRECTIVO_DIMENSIONS[sIdx].nombre : (sec.nombre || 'DIMENSIÓN').toUpperCase();

      customTables.push({
        title: dimTitleOfficial,
        minHeight: 80,
        tableHeaders: ['N.°', 'Ítem / Criterio de Evaluación', 'I', 'II', 'III', 'IV', 'Evidencia'],
        tableRows: secRows,
        columnStyles: {
          0: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
          1: { halign: 'left', cellWidth: 260 },
          2: { halign: 'center', cellWidth: 22 },
          3: { halign: 'center', cellWidth: 22 },
          4: { halign: 'center', cellWidth: 22 },
          5: { halign: 'center', cellWidth: 22 },
          6: { halign: 'left', cellWidth: 119, fontSize: 7.2 }
        },
        didDrawCell: (data) => {
          if (!data || data.section !== 'body' || !data.cell || !data.cell.raw) return;
          const rawObj = data.cell.raw;
          const cellMeta = rawObj.isCheckmark ? rawObj : rawObj.raw;
          if (cellMeta && cellMeta.isCheckmark) {
            const doc = data.doc;
            if (!doc) return;
            const cx = data.cell.x + data.cell.width / 2;
            const cy = data.cell.y + data.cell.height / 2;
            const lvl = cellMeta.level;
            let col = [18, 41, 77];
            if (lvl === 4) col = [4, 120, 87];
            else if (lvl === 3) col = [180, 83, 9];
            else if (lvl === 2) col = [194, 65, 12];
            else if (lvl === 1) col = [185, 28, 28];
            drawVectorCheckmark(doc, cx, cy, 7.5, col, 1.4);
          }
        }
      });
    });

    // =========================================================================
    // F9: RESUMEN DE RESULTADOS (CUMPLIMIENTO POR DIMENSIÓN Y GLOBAL)
    // =========================================================================
    if (downloadConfig.incluirResumen !== false) {
      const globalPct = totalScoreCount ? Math.round(totalScoreSum / totalScoreCount) : null;
      const globalStatus = globalPct === null ? 'Sin datos' : (globalPct >= 85 ? 'LOGRADO' : (globalPct >= 70 ? 'EN PROCESO' : 'POR MEJORAR'));
      const globalStatusCol = globalPct >= 85 ? [5, 150, 105] : (globalPct >= 70 ? [217, 119, 6] : [220, 38, 38]);

      const resumenRows = dimensionAverages.map(d => [
        d.nombre,
        String(d.itemsCount),
        d.pct !== null ? `${d.pct}%` : '—',
        { content: d.status, styles: { fontStyle: 'bold', textColor: d.statusColor, halign: 'center' } }
      ]);

      // Fila total global
      resumenRows.push([
        { content: 'CUMPLIMIENTO GLOBAL INSTITUCIONAL', styles: { fontStyle: 'bold', fillColor: [240, 243, 248] } },
        { content: String(globalItemCounter - 1), styles: { fontStyle: 'bold', halign: 'center', fillColor: [240, 243, 248] } },
        { content: globalPct !== null ? `${globalPct}%` : '—', styles: { fontStyle: 'bold', halign: 'center', fillColor: [240, 243, 248], textColor: globalStatusCol } },
        { content: globalStatus, styles: { fontStyle: 'bold', halign: 'center', fillColor: [240, 243, 248], textColor: globalStatusCol } }
      ]);

      customTables.push({
        title: 'RESUMEN DE RESULTADOS',
        subtitle: `Cumplimiento global: ${globalPct !== null ? globalPct + '%' : '—'} — ${globalStatus}  ·  Distribución: IV × ${levelCounts[4]}  ·  III × ${levelCounts[3]}  ·  II × ${levelCounts[2]}  ·  I × ${levelCounts[1]}`,
        minHeight: 90,
        tableHeaders: ['Dimensión Evaluada', 'N.° Ítems', 'Promedio', 'Nivel Alcanzado'],
        tableRows: resumenRows,
        columnStyles: {
          0: { cellWidth: 260 },
          1: { halign: 'center', cellWidth: 65 },
          2: { halign: 'center', cellWidth: 80, fontStyle: 'bold' },
          3: { halign: 'center', cellWidth: 106, fontStyle: 'bold' }
        }
      });
    }

    if (!isDocenteFicha) {
      // =========================================================================
      // 4. SÍNTESIS POR DIMENSIÓN (LOGROS, DIFICULTADES, RECOMENDACIONES)
      // =========================================================================
      const sintesisData = (sub.sintesis && sub.sintesis.length > 0)
        ? sub.sintesis
        : OFFICIAL_DIRECTIVO_DIMENSIONS.map(d => ({ dimension: d.nombre, logros: '', dificultades: '', recomendaciones: '' }));

      customTables.push({
        title: 'SÍNTESIS POR DIMENSIÓN',
        subtitle: 'Logros, dificultades y recomendaciones acordadas durante la jornada de monitoreo.',
        minHeight: 100,
        tableHeaders: ['Dimensiones', 'Logros', 'Dificultades', 'Recomendaciones'],
        tableRows: sintesisData.map(s => [
          s.dimension || 'Dimensión',
          (s.logros && s.logros !== '—') ? s.logros : '',
          (s.dificultades && s.dificultades !== '—') ? s.dificultades : '',
          (s.recomendaciones && s.recomendaciones !== '—') ? s.recomendaciones : ''
        ]),
        styles: {
          minCellHeight: 38, // Altura suficiente (~14mm) para llenado a mano
          fontSize: 7.2
        },
        columnStyles: {
          0: { halign: 'left', cellWidth: 131, fontStyle: 'bold' },
          1: { halign: 'left', cellWidth: 126 },
          2: { halign: 'left', cellWidth: 126 },
          3: { halign: 'left', cellWidth: 128 }
        }
      });

      // =========================================================================
      // F2: COMPROMISOS ASUMIDOS (DIRECTOR Y MONITOR — CON LÍNEAS PUNTEADAS SI VACÍO)
      // =========================================================================
      const compDir = (sub.compromisoDirector && sub.compromisoDirector !== '—') ? sub.compromisoDirector.trim() : '';
      const compMon = (sub.compromisoMonitor && sub.compromisoMonitor !== '—') ? sub.compromisoMonitor.trim() : '';

      customTables.push({
        title: 'COMPROMISOS ASUMIDOS',
        subtitle: 'Compromisos de mejora institucional asumidos por la dirección y el equipo monitor.',
        minHeight: 110,
        tableHeaders: ['DEL DIRECTOR(A) DE LA IE', 'DEL MONITOR / ESPECIALISTA'],
        tableRows: [[
          { content: compDir, styles: { minCellHeight: 90, valign: 'top' } },
          { content: compMon, styles: { minCellHeight: 90, valign: 'top' } }
        ]],
        columnStyles: {
          0: { cellWidth: 255 },
          1: { cellWidth: 256 }
        },
        didDrawCell: (data) => {
          if (data.section === 'body') {
            const text = (data.cell.text || []).join('').trim();
            if (!text && downloadConfig.imprimirLineas !== false) {
              // Dibujar 5 líneas punteadas para escribir a mano si está vacío
              const doc = data.doc;
              if (!doc) return;
              doc.saveGraphicsState && doc.saveGraphicsState();
              doc.setDrawColor(190, 200, 215);
              doc.setLineWidth(0.5);
              doc.setLineDashPattern && doc.setLineDashPattern([2, 3], 0);
              const startX = data.cell.x + 8;
              const endX = data.cell.x + data.cell.width - 8;
              for (let l = 1; l <= 5; l++) {
                const ly = data.cell.y + l * 16 + 2;
                if (ly < data.cell.y + data.cell.height - 4) {
                  doc.line(startX, ly, endX, ly);
                }
              }
              doc.setLineDashPattern && doc.setLineDashPattern([], 0);
              doc.restoreGraphicsState && doc.restoreGraphicsState();
            }
          }
        }
      });
    }

    // =========================================================================
    // F2: OBSERVACIONES (CON LÍNEAS PUNTEADAS SI VACÍO)
    // =========================================================================
    const obsText = (sub.observaciones && sub.observaciones !== '—') ? sub.observaciones.trim() : '';

    customTables.push({
      title: 'OBSERVACIONES',
      subtitle: 'Aspectos relevantes o contingencias registradas durante la visita.',
      minHeight: 75,
      tableHeaders: ['OBSERVACIONES REGISTRADAS EN LA VISITA'],
      tableRows: [[
        { content: obsText, styles: { minCellHeight: 65, valign: 'top' } }
      ]],
      columnStyles: {
        0: { cellWidth: 511 }
      },
      didDrawCell: (data) => {
        if (data.section === 'body') {
          const text = (data.cell.text || []).join('').trim();
          if (!text && downloadConfig.imprimirLineas !== false) {
            // Dibujar 4 líneas punteadas si está vacío
            const doc = data.doc;
            if (!doc) return;
            doc.saveGraphicsState && doc.saveGraphicsState();
            doc.setDrawColor(190, 200, 215);
            doc.setLineWidth(0.5);
            doc.setLineDashPattern && doc.setLineDashPattern([2, 3], 0);
            const startX = data.cell.x + 8;
            const endX = data.cell.x + data.cell.width - 8;
            for (let l = 1; l <= 4; l++) {
              const ly = data.cell.y + l * 15 + 2;
              if (ly < data.cell.y + data.cell.height - 4) {
                doc.line(startX, ly, endX, ly);
              }
            }
            doc.setLineDashPattern && doc.setLineDashPattern([], 0);
            doc.restoreGraphicsState && doc.restoreGraphicsState();
          }
        }
      }
    });
      // Renderizar tablas especializadas (ej. Datos informativos, Observaciones y Retroalimentación)
    if (Array.isArray(fichaType.tablas) && fichaType.tablas.length > 0) {
      const tResp = sub.tablasRespuestas || {};
      fichaType.tablas.forEach((tbl, ti) => {
        const omitirCat = tbl.tipo === 'vacia' || tbl.sinColumnaCategoria === true || (tbl.id && String(tbl.id).startsWith('tbl_custom_') && tbl.sinColumnaCategoria !== false);
        const headers = [];
        if (!omitirCat) headers.push(tbl.nombreColumnaCategoria || 'Fila / Categoría');
        (tbl.columnas || []).forEach(c => headers.push(c.nombre));

        const rows = resolverFilasTabla(tbl, tbl.filas || [], tResp[tbl.id]).map((r, ri) => {
          const rowVals = [];
          if (!omitirCat) rowVals.push(r.etiqueta || Fila );
          const fId = r.id || ('f_' + ri);
          (tbl.columnas || []).forEach((c, ci) => {
            const cId = c.id || ('c_' + ci);
            const val = (tResp[tbl.id] && tResp[tbl.id][fId] && tResp[tbl.id][fId][cId]) || '';
            rowVals.push(val);
          });
          return rowVals;
        });

        customTables.push({
          title: (tbl.titulo || 'TABLA ADICIONAL').toUpperCase(),
          subtitle: tbl.descripcion || '',
          minHeight: 70,
          tableHeaders: headers,
          tableRows: rows,
          styles: { minCellHeight: 25, fontSize: 7.5 }
        });
      });
    }

  } else {
    // =========================================================================
    // Modo tradicional para los otros tipos de ficha
    // =========================================================================
    if (isCoordTutoria) {
      customTables.push({
        title: 'NIVEL DE CUMPLIMIENTO OFICIAL (SEGÚN PUNTAJE OBTENIDO)',
        subtitle: 'Escala de valoración establecida en la Ficha de Monitoreo a las Funciones del Coordinador(a) de Tutoría (JEC)',
        minHeight: 75,
        tableHeaders: ['Nivel de cumplimiento', 'Puntaje', 'Descripción oficial de la función'],
        tableRows: [
          [
            { content: 'Cumple' + (tutoriaNivel === 'Cumple' ? '  ✓ (OBTENIDO)' : ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: tutoriaNivel === 'Cumple' ? [209, 250, 229] : [255, 255, 255], textColor: [4, 120, 87] } },
            { content: 'De 53 a 63', styles: { halign: 'center', fontStyle: 'bold', fillColor: tutoriaNivel === 'Cumple' ? [209, 250, 229] : [255, 255, 255] } },
            { content: 'El/la coordinador(a) de tutoría cumple con la función de manera oportuna, pertinente y sostenida.', styles: { fontSize: 7.5, fillColor: tutoriaNivel === 'Cumple' ? [209, 250, 229] : [255, 255, 255] } }
          ],
          [
            { content: 'Cumple parcialmente' + (tutoriaNivel === 'Cumple parcialmente' ? '  ✓ (OBTENIDO)' : ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: tutoriaNivel === 'Cumple parcialmente' ? [254, 243, 199] : [255, 255, 255], textColor: [180, 83, 9] } },
            { content: 'De 42 a 52', styles: { halign: 'center', fontStyle: 'bold', fillColor: tutoriaNivel === 'Cumple parcialmente' ? [254, 243, 199] : [255, 255, 255] } },
            { content: 'El/la coordinador(a) de tutoría cumple parcialmente con la función o se encuentra en proceso de consolidación.', styles: { fontSize: 7.5, fillColor: tutoriaNivel === 'Cumple parcialmente' ? [254, 243, 199] : [255, 255, 255] } }
          ],
          [
            { content: 'No cumple' + (tutoriaNivel === 'No cumple' ? '  ✓ (OBTENIDO)' : ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: tutoriaNivel === 'No cumple' ? [254, 226, 226] : [255, 255, 255], textColor: [185, 28, 28] } },
            { content: 'De 21 a 41', styles: { halign: 'center', fontStyle: 'bold', fillColor: tutoriaNivel === 'No cumple' ? [254, 226, 226] : [255, 255, 255] } },
            { content: 'El/la coordinador(a) de tutoría no cumple o cumple de forma mínima, sin responder al propósito pedagógico esperado.', styles: { fontSize: 7.5, fillColor: tutoriaNivel === 'No cumple' ? [254, 226, 226] : [255, 255, 255] } }
          ]
        ],
        columnStyles: {
          0: { cellWidth: 110 },
          1: { cellWidth: 65 },
          2: { cellWidth: 336 }
        }
      });
    }

    if (isCoordPedagogico) {
      customTables.push({
        title: 'NIVEL DE CUMPLIMIENTO OFICIAL (SEGÚN PUNTAJE OBTENIDO)',
        subtitle: 'Escala de valoración establecida en la Ficha de Monitoreo a las Funciones que cumple el/la Coordinador(a) Pedagógico (JEC)',
        minHeight: 75,
        tableHeaders: ['Nivel de cumplimiento', 'Puntaje', 'Descripción oficial de la función'],
        tableRows: [
          [
            { content: 'Cumple' + (pedagNivel === 'Cumple' ? '  ✓ (OBTENIDO)' : ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: pedagNivel === 'Cumple' ? [209, 250, 229] : [255, 255, 255], textColor: [4, 120, 87] } },
            { content: 'De 41 a 51', styles: { halign: 'center', fontStyle: 'bold', fillColor: pedagNivel === 'Cumple' ? [209, 250, 229] : [255, 255, 255] } },
            { content: 'El/la coordinador(a) pedagógico cumple con la función de manera oportuna, pertinente y sostenida.', styles: { fontSize: 7.5, fillColor: pedagNivel === 'Cumple' ? [209, 250, 229] : [255, 255, 255] } }
          ],
          [
            { content: 'Cumple parcialmente' + (pedagNivel === 'Cumple parcialmente' ? '  ✓ (OBTENIDO)' : ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: pedagNivel === 'Cumple parcialmente' ? [254, 243, 199] : [255, 255, 255], textColor: [180, 83, 9] } },
            { content: 'De 28 a 40', styles: { halign: 'center', fontStyle: 'bold', fillColor: pedagNivel === 'Cumple parcialmente' ? [254, 243, 199] : [255, 255, 255] } },
            { content: 'El/la coordinador(a) pedagógico cumple parcialmente con la función o se encuentra en proceso de consolidación.', styles: { fontSize: 7.5, fillColor: pedagNivel === 'Cumple parcialmente' ? [254, 243, 199] : [255, 255, 255] } }
          ],
          [
            { content: 'No cumple' + (pedagNivel === 'No cumple' ? '  ✓ (OBTENIDO)' : ''), styles: { halign: 'center', fontStyle: 'bold', fillColor: pedagNivel === 'No cumple' ? [254, 226, 226] : [255, 255, 255], textColor: [185, 28, 28] } },
            { content: 'De 17 a 27', styles: { halign: 'center', fontStyle: 'bold', fillColor: pedagNivel === 'No cumple' ? [254, 226, 226] : [255, 255, 255] } },
            { content: 'El/la coordinador(a) pedagógico no cumple o cumple de forma mínima, sin responder al propósito pedagógico esperado.', styles: { fontSize: 7.5, fillColor: pedagNivel === 'No cumple' ? [254, 226, 226] : [255, 255, 255] } }
          ]
        ],
        columnStyles: {
          0: { cellWidth: 110 },
          1: { cellWidth: 65 },
          2: { cellWidth: 336 }
        }
      });
    }

    tableHeaders = (isCoordTutoria || isCoordPedagogico)
      ? ['N.°', 'Sección / Función Monitoreada', 'Calificación (1–3)']
      : ['N.°', 'Sección / Indicador de Evaluación', 'Resultado'];
    let itemCounter = 1;

    const isJec = isFichaJec(fichaType) || isCoordTutoria || isCoordPedagogico || isFichaEspecialistaJec(fichaType);
    const valMap = buildResponseValMap(respuestas, isJec);

    if (fichaType.secciones && fichaType.secciones.length > 0) {
      fichaType.secciones.forEach((sec, sIdx) => {
        (sec.items || []).forEach((it, iIdx) => {
          const val = resolveItemValue(valMap, it, sec, sIdx, iIdx, isJec);
          const valText = formatIndividualItemVal(val, fichaType);
          tableRows.push([
            String(itemCounter++),
            `${sec.nombre}\n${it.texto}`,
            valText
          ]);
        });
      });
    } else {
      respuestas.forEach(r => {
        const valText = formatIndividualItemVal(r.valor, fichaType);
        tableRows.push([
          String(itemCounter++),
          `${r.seccion || 'General'}\n${r.texto || 'Indicador'}`,
          valText
        ]);
      });
    }

    columnStyles = {
      0: { halign: 'center', cellWidth: 32, fontStyle: 'bold' },
      1: { halign: 'left', cellWidth: 'auto' },
      2: { halign: 'center', cellWidth: 90, fontStyle: 'bold' }
    };

    // Opt-in (`pdfIncluirTablas: true` en la plantilla): tablas especializadas también en el modo tradicional
    if (fichaType.pdfIncluirTablas === true && Array.isArray(fichaType.tablas) && fichaType.tablas.length > 0) {
      const tResp = sub.tablasRespuestas || {};
      fichaType.tablas.forEach((tbl, ti) => {
        const tblKey = tbl.id || ti;
        const omitirCat = tbl.tipo === 'vacia' || tbl.sinColumnaCategoria === true || (tbl.id && String(tbl.id).startsWith('tbl_custom_') && tbl.sinColumnaCategoria !== false);
        const headers = [];
        if (!omitirCat) headers.push(tbl.nombreColumnaCategoria || 'Fila / Categoría');
        (tbl.columnas || []).forEach(c => headers.push(c.nombre));
        const rows = resolverFilasTabla(tbl, tbl.filas || [], tResp[tblKey]).map((r, ri) => {
          const rowVals = [];
          if (!omitirCat) rowVals.push(r.etiqueta || ('Fila ' + (ri + 1)));
          const fId = r.id || ('f_' + ri);
          (tbl.columnas || []).forEach((c, ci) => {
            const cId = c.id || ('c_' + ci);
            rowVals.push((tResp[tblKey] && tResp[tblKey][fId] && tResp[tblKey][fId][cId]) || '');
          });
          return rowVals;
        });
        if (!rows.length) return;
        customTables.push({
          title: (tbl.titulo || 'TABLA ADICIONAL').toUpperCase(),
          subtitle: tbl.descripcion || '',
          minHeight: 70,
          tableHeaders: headers,
          tableRows: rows,
          styles: { minCellHeight: 25, fontSize: 7.5 }
        });
      });
    }
  }

  // F8: Nombre de archivo limpio y estandarizado
  const cleanCodLocal = sanitizeFilename(String(codLocal).replace(/[^0-9A-Za-z_-]/g, ''));
  const cleanIeName = sanitizeFilename(ieName);
  const filename = isDocenteFicha
    ? `Ficha_Monitoreo_Docente_Visita_${Number(sub.visita) || 1}_${cleanIeName}_${sanitizeFilename(docenteNombre || 'Docente')}_${getLimaDateStr()}.pdf`
    : (isNivel14
      ? `Ficha_Monitoreo_Directivo_IE_${cleanCodLocal || 'IE'}_${cleanIeName}_${getLimaDateStr()}.pdf`
      : `Ficha_${sanitizeFilename(rawTypeName)}_${cleanIeName}_${getLimaDateStr()}.pdf`);

  // Firmas por defecto (Docente, Director, Monitor, Jefatura opcional)
  const areaSigla = (downloadConfig.areaConfig && downloadConfig.areaConfig.sigla) ? downloadConfig.areaConfig.sigla : 'AGEBRE';
  const monitorCargo = isDocenteFicha ? `Especialista Monitor — ${areaSigla}` : (isJecFicha ? 'Especialista de JEC — UGEL 03' : (isNivel14 ? `Monitor(a) — ${areaSigla}` : `Especialista que monitorea — ${areaSigla}`));
  const defaultSignatures = isDocenteFicha ? [
    { cargo: 'Docente Observado(a)', entidad: ieName, nombre: (docenteNombre && docenteNombre !== '—') ? formatPersonName(docenteNombre) : '', leyenda: 'Firma' },
    { cargo: monitorCargo, entidad: 'UGEL 03 – DRELM', nombre: docenteMonitor ? formatPersonName(docenteMonitor) : (responsable ? formatPersonName(responsable) : ''), leyenda: 'Firma y Sello' },
    { cargo: 'Director(a) de la I.E.', entidad: ieName, nombre: (director && director !== '—') ? formatPersonName(director) : '', leyenda: 'Firma y Sello' }
  ] : (isNivel14 ? [
    { cargo: 'Director(a) de la I.E.', entidad: ieName, nombre: (director && director !== '—') ? formatPersonName(director) : '', leyenda: 'Firma y Sello' },
    { cargo: monitorCargo, entidad: 'UGEL 03 – DRELM', nombre: responsable ? formatPersonName(responsable) : '', leyenda: 'Firma y Sello' },
    { cargo: `V.° B.° Jefatura de ${areaSigla}`, entidad: 'UGEL 03', nombre: '', leyenda: 'V.° B.°' }
  ] : [
    { cargo: monitorCargo, entidad: 'UGEL 03 – DRELM', nombre: responsable ? formatPersonName(responsable) : '', leyenda: 'Firma y Sello' },
    { cargo: 'Director(a) / Autoridad de la I.E.', entidad: ieName, nombre: (director && director !== '—') ? formatPersonName(director) : '', leyenda: 'Firma y Sello' },
    { cargo: `Jefatura de ${areaSigla}`, entidad: 'UGEL 03', nombre: '', leyenda: 'V.° B.°' }
  ]);

  const normTxt = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const getExtraByIdOrLabel = (extraId, labelPattern) => {
    const byId = extraId ? subExtras.find(x => x && x.id === extraId) : null;
    if (byId && byId.value !== undefined && byId.value !== null && String(byId.value).trim() !== '') {
      return String(byId.value).trim();
    }
    if (labelPattern) {
      const pNorm = normTxt(labelPattern);
      const byLbl = subExtras.find(x => x && x.label && normTxt(x.label).includes(pNorm));
      if (byLbl && byLbl.value !== undefined && byLbl.value !== null && String(byLbl.value).trim() !== '') {
        return String(byLbl.value).trim();
      }
    }
    return '';
  };

  const ftIdLower = String(fichaType.id || '').toLowerCase();
  const ftNameNorm = normTxt(rawTypeName);
  const isCebeGestion = ftIdLower === 'ft_gestion_cebe' || (ftNameNorm.includes('cebe') && !ftNameNorm.includes('materiales') && !ftNameNorm.includes('lector'));
  const isPriteGestion = ftIdLower === 'ft_prite_gestion' || ftNameNorm.includes('prite');
  const isMateriales = isFichaMaterialesCebe(fichaType);

  const codDisplay = sub.codigoLocal || sub.codLocal || codLocal || '—';
  const redDisplay = (red && red !== '—') ? (String(red).toUpperCase().startsWith('RE') ? String(red) : `REI ${red}`) : '—';
  const dirDisplay = (director && director !== '—')
    ? (directorDni ? `${formatPersonName(director)} (DNI: ${directorDni})` : formatPersonName(director))
    : '—';

  let metaTitle = '';
  let metaGrid = [];

  if (!isNivel14) {
    if (isCebeGestion || isPriteGestion) {
      metaTitle = 'I. DATOS GENERALES DE LA INSTITUCIÓN EDUCATIVA';
      const nivObj = sub.nivelesAtiende || {};
      const nivSelected = [nivObj.inicial ? 'Inicial' : '', nivObj.primaria ? 'Primaria' : ''].filter(Boolean);
      const nivelesText = nivSelected.length > 0 ? nivSelected.join(' · ') : (getExtraVal('niveles') || nivelAtencion || '—');
      const accEst = (sub.tablasPersonal && sub.tablasPersonal.accesoEstudiantes) || sub.accesoEstudiantes || {};
      const totEst = (accEst.total !== undefined && accEst.total !== '') ? accEst.total : (getExtraVal('matriculados') || getExtraVal('total') || '—');
      metaGrid = [
        [
          { label: isPriteGestion ? 'PROGRAMA (PRITE)' : 'INSTITUCIÓN EDUCATIVA (CEBE)', value: ieName, span: 2 },
          { label: 'CÓDIGO DE LOCAL', value: codDisplay }
        ],
        [
          { label: 'UGEL', value: ugel },
          { label: 'REI', value: redDisplay },
          { label: 'FECHA DE VISITA', value: fechaVisita }
        ],
        [
          { label: 'N.° DE VISITA', value: numVisita },
          { label: 'NIVELES QUE ATIENDE', value: nivelesText },
          { label: isPriteGestion ? 'NIÑOS MATRICULADOS' : 'TOTAL ESTUDIANTES MATRICULADOS', value: String(totEst) }
        ],
        [
          { label: isPriteGestion ? 'DIRECTORA / COORDINADORA' : 'DIRECTOR(A)', value: dirDisplay, span: 2 },
          { label: 'ESPECIALISTA / MONITOR', value: responsable }
        ]
      ];
    } else if (isMateriales) {
      metaTitle = 'I. DATOS GENERALES DE LA INSTITUCIÓN EDUCATIVA';
      metaGrid = [
        [
          { label: 'INSTITUCIÓN EDUCATIVA (CEBE / PRITE)', value: ieName, span: 2 },
          { label: 'CÓDIGO LOCAL', value: getExtraByIdOrLabel('ex_cod_local', 'codigo local') || codDisplay }
        ],
        [
          { label: 'UGEL', value: getExtraByIdOrLabel('ex_ugel', 'ugel') || ugel },
          { label: 'REI', value: getExtraByIdOrLabel('ex_rei', 'rei') || redDisplay },
          { label: 'FECHA DE MONITOREO', value: fechaVisita }
        ],
        [
          { label: 'DIRECCIÓN', value: getExtraByIdOrLabel('ex_direccion', 'direccion') || (colegio && colegio.direccion) || '—', span: 2 },
          { label: 'TELÉFONO', value: getExtraByIdOrLabel('ex_telefono', 'telefono') || '—' }
        ],
        [
          { label: 'DIRECTORA', value: getExtraByIdOrLabel('ex_directora', 'directora') || director },
          { label: 'CORREO ELECTRÓNICO', value: getExtraByIdOrLabel('ex_correo', 'correo') || '—' },
          { label: 'RESPONSABLE DEL MONITOREO', value: getExtraByIdOrLabel('ex_responsable', 'responsable') || responsable }
        ]
      ];
    } else if (isCoordTutoria || isCoordPedagogico) {
      metaTitle = 'I. DATOS GENERALES Y DE IDENTIFICACIÓN (JEC)';
      const coordLabel = isCoordTutoria ? 'COORDINADOR(A) DE TUTORÍA' : 'COORDINADOR(A) PEDAGÓGICO(A)';
      const coordName = getExtraByIdOrLabel('ex_coord', 'coordinador') || sub.coordinador || '—';
      const coordCond = getExtraByIdOrLabel('ex_coord_condicion', 'condicion del coordinador') || '';
      const coordEsp = getExtraByIdOrLabel('ex_coord_esp', 'especialidad') || '';
      const coordDni = getExtraByIdOrLabel('ex_coord_dni', 'dni del coordinador') || '';
      const cantDoc = getExtraByIdOrLabel('ex_cant_tut', 'docentes') || '—';
      const horasVis = getExtraByIdOrLabel('ex_horas_visita', 'horas') || '—';
      const dirJecName = getExtraByIdOrLabel('ex_dir_nombre', 'director') || dirDisplay;
      const ptsVal = isCoordTutoria ? `${tutoriaPts} / 63 pts (${tutoriaPct}%)` : `${pedagPts} / 51 pts (${pedagPct}%)`;
      const nivVal = ((isCoordTutoria ? tutoriaNivel : pedagNivel) || '—').toUpperCase();
      metaGrid = [
        [
          { label: 'INSTITUCIÓN EDUCATIVA JEC', value: ieName, span: 2 },
          { label: 'CÓDIGO MODULAR / LOCAL', value: codDisplay }
        ],
        [
          { label: 'UGEL', value: ugel },
          { label: 'REI', value: redDisplay },
          { label: 'FECHA / VISITA', value: `${fechaVisita} · ${numVisita}` }
        ],
        [
          { label: coordLabel, value: coordDni ? `${coordName} (DNI: ${coordDni})` : coordName, span: 2 },
          { label: 'CONDICIÓN / ESPECIALIDAD', value: [coordCond, coordEsp].filter(Boolean).join(' · ') || '—' }
        ],
        [
          { label: 'DIRECTOR(A) DE LA I.E.', value: dirJecName },
          { label: 'ESPECIALISTA / MONITOR', value: responsable },
          { label: isCoordTutoria ? 'TUTORES A CARGO / HORAS' : 'DOCENTES A CARGO / HORAS', value: `${cantDoc} · ${horasVis}` }
        ],
        [
          { label: 'PUNTAJE TOTAL OBTENIDO', value: ptsVal, span: 2 },
          { label: 'NIVEL DE CUMPLIMIENTO', value: nivVal }
        ]
      ];
    } else {
      metaTitle = 'I. DATOS GENERALES DE LA FICHA';
      metaGrid = [
        [
          { label: 'INSTITUCIÓN EDUCATIVA', value: ieName, span: 2 },
          { label: 'CÓDIGO MODULAR / LOCAL', value: codDisplay }
        ],
        [
          { label: 'UGEL', value: ugel },
          { label: 'REI / RED', value: redDisplay },
          { label: 'FECHA DE MONITOREO', value: fechaVisita }
        ],
        [
          { label: 'N.° DE VISITA', value: numVisita },
          { label: 'DIRECTOR(A)', value: dirDisplay },
          { label: 'ESPECIALISTA / MONITOR', value: responsable }
        ]
      ];
      const skipExtras = ['institucion', 'ugel', 'red', 'rei', 'fecha', 'codigo', 'director', 'responsable', 'visita'];
      const extraCells = subExtras
        .filter(ex => ex && ex.label && ex.value !== undefined && ex.value !== null && String(ex.value).trim() !== '')
        .filter(ex => !skipExtras.some(sk => normTxt(ex.label).includes(sk)))
        .map(ex => ({ label: ex.label, value: String(ex.value).trim() }));
      for (let i = 0; i < extraCells.length; i += 3) {
        metaGrid.push(extraCells.slice(i, i + 3));
      }
    }
  }

  await createOfficialPdfDocument({
    title,
    subtitle: 'Monitoreo y Acompañamiento 2026 · UGEL 03',
    orientation: downloadConfig.orientation || 'portrait',
    introParagraph,
    metaTitle,
    metaGrid,
    tableHeaders,
    tableRows,
    columnStyles,
    customTables,
    summarySections: [],
    signatures: downloadConfig.signatures || defaultSignatures,
    lugarFecha: downloadConfig.lugarFecha || `Lima, ${formatDate(getLimaDateStr())}`,
    sinFirmas: downloadConfig.sinFirmas || false,
    areaConfig: downloadConfig.areaConfig || null,
    incluirQr: downloadConfig.incluirQr !== false,
    datosIncompletos: downloadConfig.datosIncompletos || false,
    marcaBorrador: downloadConfig.marcaBorrador || false,
  });
}
