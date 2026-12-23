/* =========================================================================
   features/reportes/evolucion-pdf.js — PDF "Evolución por visita"
   UGEL 03 · AGEBRE
   Genera el PDF de lo que muestra el modal de Evolución (comparativa-visitas.js):
   barras de % promedio por visita, donas de distribución, tablas resumen,
   barras agrupadas por REI y tabla por institución.
   Usa jsPDF + autoTable ya cargados en index.html y los helpers oficiales
   de pdf-core.js / pdf/charts.js (sin dependencias nuevas).
   ========================================================================= */

import {
  getJsPdf,
  ensureUnicodeFont,
  drawOfficialHeader,
  getCurrentDateTimeStr,
  getLimaDateStr,
  generateVerificationCode,
  sanitizePdfText
} from '../../pdf-core.js?v=20261125_v6';
import { drawPdfDonutChart } from '../../pdf/charts.js';

const C_LOGRADO = [22, 163, 74];
const C_PROCESO = [217, 119, 6];
const C_INICIO = [220, 38, 38];
const C_NONE = [148, 163, 184];
const C_NAVY = [18, 41, 77];
const C_TITLE = [11, 27, 54];
const C_MUTED = [95, 106, 123];
const C_LINE = [227, 232, 239];
const C_VISITAS = [[96, 165, 250], [37, 99, 235], [30, 58, 138]]; // V1, V2, V3

/** Nombre de archivo: EVOLUCION_<FICHA>_<REI o TODAS>[_<RESPONSABLE>]_<AAAA-MM-DD>.pdf */
export function buildEvolucionFileName(fichaLabel, red, responsable = '') {
  const clean = (s) => String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
  const ficha = clean(fichaLabel) || 'FICHA';
  const rei = red ? `REI_${clean(red)}` : 'TODAS';
  const resp = clean(responsable);
  return `EVOLUCION_${ficha}_${rei}_${resp ? resp + '_' : ''}${getLimaDateStr()}.pdf`;
}

function fmtPct(v) {
  return (v === null || v === undefined || isNaN(v)) ? '—' : `${Math.round(v)}%`;
}

function fmtDelta(d) {
  if (d === null || d === undefined || isNaN(d)) return '—';
  const r = Math.round(d);
  return r > 0 ? `+${r} pp` : `${r} pp`;
}

function deltaColor(d) {
  if (d === null || d === undefined || isNaN(d)) return C_MUTED;
  const r = Math.round(d);
  return r > 0 ? C_LOGRADO : (r < 0 ? C_INICIO : C_MUTED);
}

/** Flecha vectorial ▲/▼ (no depende de glifos Unicode de la fuente) */
function drawArrow(doc, x, y, up, color, size = 4) {
  doc.setFillColor(color[0], color[1], color[2]);
  if (up) doc.triangle(x, y - size, x - size, y + size * 0.6, x + size, y + size * 0.6, 'F');
  else doc.triangle(x, y + size, x - size, y - size * 0.6, x + size, y - size * 0.6, 'F');
}

/**
 * @param {Object} p
 * @param {string} p.fichaLabel
 * @param {string} p.red - '' = todas
 * @param {string} p.reiLabel
 * @param {string} p.usuario
 * @param {boolean} p.notaIndicadores
 * @param {boolean} p.excluirConvenio
 * @param {string} [p.responsable] - responsable filtrado (va en el nombre del archivo)
 * @param {string} [p.filtrosTxt] - filtros de Reportes aplicados
 * @param {Object} p.data - resultado de compute() del modal
 * @param {boolean} [p.returnDoc] - pruebas: devuelve el doc sin guardar
 */
export async function exportEvolucionVisitasPdf(p) {
  const jsPDF = getJsPdf();
  const doc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
  const unicodeReady = await ensureUnicodeFont(doc).then(() => true).catch(() => false);
  let baseFont = 'helvetica';
  try {
    if (unicodeReady && doc.getFontList && doc.getFontList().LiberationSans) baseFont = 'LiberationSans';
  } catch (_) { }

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentW = pageW - 2 * margin;
  const bottomLimit = pageH - 46;
  const verif = generateVerificationCode();
  const emission = getCurrentDateTimeStr();
  const data = p.data || {};
  const visitas = data.visitas || [];

  const headerOnPage = new Set();
  const drawHeader = () => {
    const pn = doc.internal.getCurrentPageInfo().pageNumber;
    const y = drawOfficialHeader(doc, pageW, margin, pageH, null, null);
    headerOnPage.add(pn);
    return y;
  };
  const contentTop = margin + 34 + 6 + 16;

  let y = drawHeader();
  const newPage = () => { doc.addPage(); y = drawHeader(); };
  const ensure = (h) => { if (y + h > bottomLimit) newPage(); };
  const setFont = (style = 'normal', size = 9, color = C_TITLE) => {
    doc.setFont(baseFont, style);
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
  };
  const sectionTitle = (txt, need = 60) => {
    ensure(24 + need);
    doc.setFillColor(C_NAVY[0], C_NAVY[1], C_NAVY[2]);
    doc.rect(margin, y, 4, 14, 'F');
    setFont('bold', 11, C_TITLE);
    doc.text(sanitizePdfText(txt), margin + 10, y + 11);
    y += 24;
  };
  const tableDefaults = () => ({
    margin: { left: margin, right: margin, top: contentTop, bottom: 46 },
    theme: 'plain',
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    styles: { font: baseFont, fontSize: 8, cellPadding: 4, lineColor: C_LINE, lineWidth: 0.5, textColor: [15, 27, 45], overflow: 'linebreak' },
    headStyles: { fillColor: C_NAVY, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center', valign: 'middle' },
    alternateRowStyles: { fillColor: [247, 249, 252] },
    didParseCell: (d) => {
      if (Array.isArray(d.cell.text)) d.cell.text = d.cell.text.map(t => sanitizePdfText(t));
    },
    didDrawPage: () => {
      const pn = doc.internal.getCurrentPageInfo().pageNumber;
      if (!headerOnPage.has(pn)) { drawOfficialHeader(doc, pageW, margin, pageH, null, null); headerOnPage.add(pn); }
    }
  });
  const hasAutoTable = typeof doc.autoTable === 'function';
  const runTable = (opts) => {
    if (!hasAutoTable) throw new Error('La librería jsPDF-AutoTable no está disponible en la página.');
    doc.autoTable({ ...tableDefaults(), ...opts, startY: y });
    y = doc.lastAutoTable.finalY + 16;
  };

  /* ---------------- Título y datos generales ---------------- */
  setFont('bold', 13, C_TITLE);
  const title = doc.splitTextToSize(sanitizePdfText(`EVOLUCIÓN POR VISITA — ${String(p.fichaLabel || '').toUpperCase()}`), contentW);
  doc.text(title, pageW / 2, y, { align: 'center' });
  y += title.length * 15;
  setFont('normal', 9.5, [183, 121, 31]);
  doc.text('Comparativa de Visita 1, Visita 2 y Visita 3 · Monitoreo 2026 · UGEL 03', pageW / 2, y, { align: 'center' });
  y += 14;
  doc.setDrawColor(C_LINE[0], C_LINE[1], C_LINE[2]);
  doc.setLineWidth(0.75);
  doc.line(margin + 40, y, pageW - margin - 40, y);
  y += 12;

  const meta = [
    ['Ficha', p.fichaLabel || '—'],
    ['REI', p.reiLabel || 'Todas'],
    ['Generado', emission],
    ['Usuario', p.usuario || '—']
  ];
  const metaColW = contentW / 2;
  doc.setFillColor(247, 250, 252);
  doc.setDrawColor(217, 225, 234);
  doc.roundedRect(margin, y, contentW, 40, 3, 3, 'FD');
  meta.forEach((m, i) => {
    const cx = margin + 10 + (i % 2) * metaColW;
    const cy = y + 15 + Math.floor(i / 2) * 16;
    setFont('bold', 8, C_MUTED);
    doc.text(`${m[0]}:`, cx, cy);
    setFont('normal', 8.5, C_TITLE);
    const val = doc.splitTextToSize(sanitizePdfText(m[1]), metaColW - 70)[0] || '';
    doc.text(val, cx + 52, cy);
  });
  y += 50;

  const notas = [];
  if (p.notaIndicadores) notas.push('Cada visita evalúa indicadores distintos; la comparación es por % de logro y nivel alcanzado.');
  notas.push((p.filtrosTxt ? `Filtros aplicados: ${p.filtrosTxt}.` : 'Se consideran solo la ficha, la REI y el alcance del usuario.')
    + ' Las variaciones se expresan en puntos porcentuales (pp).');
  if (p.excluirConvenio) notas.push('Filtro "Excluir Convenio/Parroquial" activo: solo afecta el conteo de IE pendientes; no modifica los promedios de las fichas registradas.');
  setFont('normal', 8, [30, 58, 138]);
  const notaLines = notas.flatMap(n => doc.splitTextToSize('• ' + sanitizePdfText(n), contentW - 16));
  const notaH = notaLines.length * 10 + 10;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(margin, y, contentW, notaH, 3, 3, 'FD');
  doc.text(notaLines, margin + 8, y + 12);
  y += notaH + 14;

  /* ---------------- I. Barras de % promedio ---------------- */
  const chartH = 150;
  sectionTitle('I. % promedio de logro por visita', chartH + 40);
  ensure(chartH + 40);
  {
    const axisX = margin + 30;
    const axisW = contentW - 40;
    const baseY = y + chartH;
    setFont('normal', 7, C_MUTED);
    doc.setLineWidth(0.4);
    [0, 25, 50, 75, 100].forEach(t => {
      const ty = baseY - (t / 100) * chartH;
      doc.setDrawColor(t === 0 ? 148 : 226, t === 0 ? 163 : 232, t === 0 ? 184 : 240);
      doc.line(axisX, ty, axisX + axisW, ty);
      doc.text(`${t}%`, axisX - 4, ty + 2.5, { align: 'right' });
    });
    const slot = axisW / 3;
    const barW = Math.min(70, slot * 0.45);
    let prev = null;
    visitas.forEach((v, i) => {
      const cx = axisX + slot * i + slot / 2;
      const hasData = v.n > 0 && v.avg !== null && v.avg !== undefined;
      if (hasData) {
        const h = Math.max(1, (v.avg / 100) * chartH);
        const col = C_VISITAS[i];
        doc.setFillColor(col[0], col[1], col[2]);
        doc.rect(cx - barW / 2, baseY - h, barW, h, 'F');
        setFont('bold', 10, C_TITLE);
        doc.text(fmtPct(v.avg), cx, baseY - h - 5, { align: 'center' });
        if (prev !== null) {
          const d = v.avg - prev;
          const dc = deltaColor(d);
          const r = Math.round(d);
          const lx = cx + barW / 2 + 6;
          const ly = baseY - h + 10;
          if (r !== 0) drawArrow(doc, lx + 4, ly - 3, r > 0, dc, 3.5);
          setFont('bold', 8, dc);
          doc.text(fmtDelta(d), lx + (r !== 0 ? 11 : 0), ly);
        }
        prev = v.avg;
      } else {
        setFont('normal', 8, C_MUTED);
        doc.text('Sin registros', cx, baseY - 8, { align: 'center' });
      }
      setFont('bold', 8.5, C_TITLE);
      doc.text(`Visita ${i + 1}`, cx, baseY + 12, { align: 'center' });
      setFont('normal', 7.5, C_MUTED);
      doc.text(`${v.n} ficha${v.n === 1 ? '' : 's'} · ${v.ies} I.E.`, cx, baseY + 22, { align: 'center' });
    });
    y = baseY + 36;
  }

  /* ---------------- II. Donas por visita ---------------- */
  sectionTitle('II. Distribución Logrado / Proceso / Inicio por visita', 150);
  ensure(150);
  {
    const slot = contentW / 3;
    const outer = 40;
    const inner = 25;
    const cy = y + outer + 14;
    visitas.forEach((v, i) => {
      const cx = margin + slot * i + slot / 2;
      setFont('bold', 9, C_TITLE);
      doc.text(`Visita ${i + 1}`, cx, y + 6, { align: 'center' });
      const segs = [
        { val: v.logrado || 0, color: C_LOGRADO, label: 'Logrado' },
        { val: v.proceso || 0, color: C_PROCESO, label: 'En proceso' },
        { val: v.inicio || 0, color: C_INICIO, label: 'Inicio' },
        ...((v.none || 0) > 0 ? [{ val: v.none, color: C_NONE, label: 'Sin nivel' }] : [])
      ];
      drawPdfDonutChart(doc, cx, cy, outer, inner, segs, String(v.n || 0), v.n === 1 ? 'ficha' : 'fichas');
      let ly = cy + outer + 14;
      const items = [
        ['Logrado', v.logrado || 0, v.pLogrado || 0, C_LOGRADO],
        ['En proceso', v.proceso || 0, v.pProceso || 0, C_PROCESO],
        ['Inicio', v.inicio || 0, v.pInicio || 0, C_INICIO]
      ];
      items.forEach(it => {
        doc.setFillColor(it[3][0], it[3][1], it[3][2]);
        doc.rect(cx - 46, ly - 6, 7, 7, 'F');
        setFont('normal', 7.5, C_TITLE);
        doc.text(`${it[0]}: ${it[1]} (${it[2]}%)`, cx - 35, ly);
        ly += 10;
      });
    });
    y = cy + outer + 14 + 34;
  }

  /* ---------------- III. Tabla resumen ---------------- */
  sectionTitle('III. Resumen por visita');
  {
    let prev = null;
    const body = visitas.map((v, i) => {
      if (!v.n) return [`Visita ${i + 1}`, '0', '0', '—', '—', '—', '—', 'Sin registros'];
      const d = (prev !== null && v.avg !== null) ? v.avg - prev : null;
      const row = [`Visita ${i + 1}`, String(v.n), String(v.ies), fmtPct(v.avg),
        `${v.logrado} (${v.pLogrado}%)`, `${v.proceso} (${v.pProceso}%)`, `${v.inicio} (${v.pInicio}%)`,
        prev === null ? 'Base' : fmtDelta(d)];
      if (v.avg !== null) prev = v.avg;
      return row;
    });
    runTable({
      head: [['Visita', 'N° fichas', 'N° I.E.', '% prom.', 'Logrado', 'Proceso', 'Inicio', 'Variación']],
      body,
      columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center', fontStyle: 'bold' }, 4: { halign: 'center' }, 5: { halign: 'center' }, 6: { halign: 'center' }, 7: { halign: 'center' } },
      didParseCell: (d) => {
        if (Array.isArray(d.cell.text)) d.cell.text = d.cell.text.map(t => sanitizePdfText(t));
        if (d.section === 'body' && d.column.index === 7) {
          const t = String(d.cell.raw || '');
          if (t.startsWith('+')) d.cell.styles.textColor = C_LOGRADO;
          else if (t.startsWith('-')) d.cell.styles.textColor = C_INICIO;
        }
      }
    });
  }

  /* ---------------- IV. Por REI ---------------- */
  const porRei = Array.isArray(data.porRei) ? data.porRei : null;
  if (porRei && porRei.length) {
    const chartH2 = 130;
    sectionTitle('IV. % promedio por REI y visita', chartH2 + 50);
    ensure(chartH2 + 50);
    {
      const axisX = margin + 30;
      const axisW = contentW - 40;
      const baseY = y + chartH2;
      setFont('normal', 7, C_MUTED);
      doc.setLineWidth(0.4);
      [0, 50, 100].forEach(t => {
        const ty = baseY - (t / 100) * chartH2;
        doc.setDrawColor(t === 0 ? 148 : 226, t === 0 ? 163 : 232, t === 0 ? 184 : 240);
        doc.line(axisX, ty, axisX + axisW, ty);
        doc.text(`${t}%`, axisX - 4, ty + 2.5, { align: 'right' });
      });
      const slot = axisW / porRei.length;
      const bw = Math.max(2, Math.min(14, (slot * 0.75) / 3));
      porRei.forEach((r, gi) => {
        const gx = axisX + slot * gi + slot / 2 - (bw * 3) / 2;
        r.pcts.forEach((pv, vi) => {
          if (pv === null || pv === undefined) return;
          const h = Math.max(1, (pv / 100) * chartH2);
          const col = C_VISITAS[vi];
          doc.setFillColor(col[0], col[1], col[2]);
          doc.rect(gx + vi * bw, baseY - h, bw - 0.6, h, 'F');
          if (porRei.length <= 8) {
            setFont('normal', 6, C_TITLE);
            doc.text(fmtPct(pv), gx + vi * bw + bw / 2, baseY - h - 2, { align: 'center' });
          }
        });
        setFont('bold', 7, C_TITLE);
        doc.text(String(r.rei), axisX + slot * gi + slot / 2, baseY + 10, { align: 'center' });
      });
      // Leyenda
      let lx = axisX;
      const ly = baseY + 24;
      ['Visita 1', 'Visita 2', 'Visita 3'].forEach((lbl, i) => {
        doc.setFillColor(C_VISITAS[i][0], C_VISITAS[i][1], C_VISITAS[i][2]);
        doc.rect(lx, ly - 6, 8, 8, 'F');
        setFont('normal', 7.5, C_TITLE);
        doc.text(lbl, lx + 11, ly + 1);
        lx += 60;
      });
      setFont('normal', 7, C_MUTED);
      doc.text('Eje horizontal: número de REI', axisX + axisW, ly + 1, { align: 'right' });
      y = ly + 16;
    }
    runTable({
      head: [['REI', 'V1 %', 'V1 fichas', 'V2 %', 'V2 fichas', 'V3 %', 'V3 fichas', 'Var. (última - V1)']],
      body: porRei.map(r => [`REI ${r.rei}`,
        ...r.sums.flatMap(s => [s.n ? fmtPct(s.avg) : '—', String(s.n)]),
        fmtDelta(r.delta)]),
      columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' }, 6: { halign: 'center' }, 7: { halign: 'center', fontStyle: 'bold' } },
      didParseCell: (d) => {
        if (Array.isArray(d.cell.text)) d.cell.text = d.cell.text.map(t => sanitizePdfText(t));
        if (d.section === 'body' && d.column.index === 7) {
          const t = String(d.cell.raw || '');
          if (t.startsWith('+')) d.cell.styles.textColor = C_LOGRADO;
          else if (t.startsWith('-')) d.cell.styles.textColor = C_INICIO;
        }
      }
    });
  }

  /* ---------------- V. Por institución ---------------- */
  const inst = Array.isArray(data.instituciones) ? data.instituciones : [];
  sectionTitle(`${porRei && porRei.length ? 'V' : 'IV'}. Por institución (${inst.length} I.E.)`);
  if (!inst.length) {
    setFont('normal', 9, C_MUTED);
    doc.text('Sin registros.', margin, y);
    y += 14;
  } else {
    const cellFor = (it, i) => {
      const c = it.v[i];
      if (!c || !c.n) return '—';
      return `${fmtPct(it.pcts[i])}${c.label ? '\n' + c.label : ''}`;
    };
    runTable({
      head: [['N°', 'Institución educativa', 'REI', 'Visita 1', 'Visita 2', 'Visita 3', 'Var.']],
      body: inst.map((it, idx) => [String(idx + 1), it.nombre, it.rei || '—', cellFor(it, 0), cellFor(it, 1), cellFor(it, 2), fmtDelta(it.delta)]),
      styles: { font: baseFont, fontSize: 7.5, cellPadding: 3.5, lineColor: C_LINE, lineWidth: 0.5, textColor: [15, 27, 45], overflow: 'linebreak' },
      columnStyles: { 0: { halign: 'center', cellWidth: 24 }, 1: { cellWidth: 'auto' }, 2: { halign: 'center', cellWidth: 34 }, 3: { halign: 'center', cellWidth: 62 }, 4: { halign: 'center', cellWidth: 62 }, 5: { halign: 'center', cellWidth: 62 }, 6: { halign: 'center', cellWidth: 46, fontStyle: 'bold' } },
      didParseCell: (d) => {
        if (Array.isArray(d.cell.text)) d.cell.text = d.cell.text.map(t => sanitizePdfText(t));
        if (d.section !== 'body') return;
        if (d.column.index === 6) {
          const t = String(d.cell.raw || '');
          if (t.startsWith('+')) d.cell.styles.textColor = C_LOGRADO;
          else if (t.startsWith('-')) d.cell.styles.textColor = C_INICIO;
        } else if (d.column.index >= 3 && d.column.index <= 5) {
          const t = String(d.cell.raw || '');
          if (t.includes('Logrado')) d.cell.styles.textColor = [21, 128, 61];
          else if (t.includes('proceso')) d.cell.styles.textColor = [180, 83, 9];
          else if (t.includes('Inicio')) d.cell.styles.textColor = [185, 28, 28];
        }
      }
    });
  }

  /* ---------------- Pie de página ---------------- */
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(C_LINE[0], C_LINE[1], C_LINE[2]);
    doc.setLineWidth(0.5);
    doc.line(margin, pageH - 28, pageW - margin, pageH - 28);
    setFont('normal', 6.5, [138, 151, 168]);
    doc.text(`Documento generado por el Sistema de Fichas de Monitoreo · UGEL 03 · Emitido el ${emission}`, margin, pageH - 18);
    doc.text(`Cód. Verif: ${verif}`, margin, pageH - 9);
    doc.text(`Página ${i} de ${total}`, pageW - margin, pageH - 18, { align: 'right' });
  }

  const fileName = buildEvolucionFileName(p.fichaLabel, p.red, p.responsable);
  if (p.returnDoc) return { doc, fileName };
  doc.save(fileName);
  return { fileName };
}
