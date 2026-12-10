import { createHash } from 'node:crypto';
import jsPDF, { GState } from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';
import type { DigitalField, DigitalRow, DigitalSection, DigitalTemplate, DigitalValues } from './schema';
import { calculateDigitalValues } from './calculations';
import { isOrgChart, orgAreas, orgConnectors, orgLabel, orgRoots, type OrgFlow } from './orgChart';
import { drawSmaaLogo, SYMBOL_RATIO } from './logo';

export type DigitalPdfInput = {
    template: DigitalTemplate;
    values: DigitalValues;
    folio: string;
    templateVersion: string;
    templateRevision: number;
    revision: number;
    status: 'draft' | 'finalized' | 'blank';
    documentStatus?: string;
    authorName: string;
    savedAt: string;
    /** Copia de una versión sustituida: se marca como obsoleta e indica la versión que la reemplaza. */
    obsolete?: { replacedBy: string };
};

const NAVY: [number, number, number] = [18, 33, 56];
const ORANGE: [number, number, number] = [234, 88, 12];
const MUTED: [number, number, number] = [87, 100, 117];
const PALE: [number, number, number] = [247, 249, 252];
const RED: [number, number, number] = [190, 18, 60];
const text = (value: unknown): string => String(value ?? '')
    .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"').replace(/\u2022/g, '-').replace(/\u2192/g, ' -> ')
    .replace(/\u2265/g, '>=').replace(/\u2264/g, '<=').replace(/\u2713/g, 'Sí');

function display(field: DigitalField, value: unknown, blank = false): string {
    if (field.type === 'signature') return typeof value === 'string' && value.startsWith('data:image/png;base64,') ? 'Firma registrada' : '';
    if (field.type === 'checkbox') return blank ? '' : value === true ? 'Sí' : value === false ? 'No' : '';
    return text(value);
}

/** Creates the exact PDF archived with a capture revision. No browser globals. */
export function generateDigitalPdf(input: DigitalPdfInput): { bytes: Buffer; sha256: string; pageCount: number } {
    const { template, values } = input;
    const widest = Math.max(0, ...template.sections.map(s => s.table?.columns.length || 0));
    const pdf = new jsPDF({ orientation: widest >= 7 || template.sections.some(s => s.flow) ? 'landscape' : 'portrait', unit: 'mm', format: 'a4', compress: true });
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    const margin = 16;
    const contentWidth = width - margin * 2;
    const top = 49;
    const bottom = height - 18;
    const date = new Date(input.savedAt);
    if (!Number.isFinite(date.getTime())) throw new Error('Fecha de documento no válida.');
    pdf.setCreationDate(date);
    pdf.setFileId(createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 32).toUpperCase());
    pdf.setProperties({ title: `${template.code} ${template.title}`, subject: input.folio,
        author: 'SMAA S.A. de C.V.', creator: 'SMAA · Control de Documentos', keywords: `${template.code}, ${template.area}` });
    const decorated = new Set<number>();
    const shortDate = date.toLocaleString('es-MX', { timeZone: 'America/Chihuahua', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    const consultation = template.captureEnabled === false;
    // Las copias se imprimen limpias para firmar: sin leyendas de borrador, revisión o firma.
    // Solo una versión sustituida lleva la marca de obsoleta (ISO 9001, 7.5.3.2).
    const obsoleteLabel = input.obsolete ? `OBSOLETO · SUSTITUIDO POR LA v${input.obsolete.replacedBy}` : '';

    function decorate() {
        const page = pdf.getCurrentPageInfo().pageNumber;
        if (decorated.has(page)) return;
        decorated.add(page);
        // Encabezado: logotipo a la izquierda, razón social a la derecha y filete naranja.
        const logoHeight = 13;
        drawSmaaLogo(pdf, margin, 4.5, logoHeight);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(...NAVY);
        pdf.text('SMAA S.A. de C.V.', width - margin, 10, { align: 'right' });
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.setTextColor(...MUTED);
        pdf.text('SISTEMA DE GESTIÓN DE LA CALIDAD', width - margin, 14.5, { align: 'right' });
        pdf.setFillColor(...ORANGE);
        pdf.rect(margin, 20.2, contentWidth, 0.8, 'F');
        pdf.setTextColor(...NAVY);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.text(text(template.code), margin, 26.5);
        if (obsoleteLabel) { pdf.setTextColor(...RED); pdf.text(obsoleteLabel, width - margin, 26.5, { align: 'right' }); pdf.setTextColor(...NAVY); }
        pdf.setFontSize(12);
        const titleLines = pdf.splitTextToSize(text(template.title), contentWidth);
        pdf.text(titleLines.slice(0, 2), margin, 32.5);
        pdf.setFontSize(7.5);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(...MUTED);
        pdf.text(text(consultation ? `Documento v${input.templateVersion} / rev. ${input.templateRevision} · ${template.normativeBaseline || template.area}` : `Formato v${input.templateVersion} / rev. ${input.templateRevision} · Captura rev. ${input.revision || '-'} · ${input.folio}`), margin, 42.5);
        pdf.setDrawColor(218, 224, 232);
        pdf.setLineWidth(0.25);
        pdf.line(margin, 45, width - margin, 45);
    }
    decorate();
    let y = top;
    function newPage() { pdf.addPage(); decorate(); y = top; }
    function room(mm: number) { if (y + mm > bottom) newPage(); }
    function paragraph(value: string, size = 9, bold = false) {
        pdf.setFont('helvetica', bold ? 'bold' : 'normal');
        pdf.setFontSize(size);
        pdf.setTextColor(...NAVY);
        const lines: string[] = pdf.splitTextToSize(text(value), contentWidth);
        const lineHeight = size * 0.45;
        for (const line of lines) { room(lineHeight + 1); pdf.text(line, margin, y + lineHeight); y += lineHeight; }
        y += 2;
    }
    function heading(value: string) {
        room(16);
        pdf.setFillColor(...PALE);
        pdf.setDrawColor(228, 232, 239);
        pdf.roundedRect(margin, y, contentWidth, 8, 1.5, 1.5, 'FD');
        pdf.setFillColor(...ORANGE);
        pdf.rect(margin, y, 1.2, 8, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(...NAVY);
        const lines = pdf.splitTextToSize(text(value), contentWidth - 9);
        if (lines.length > 1) {
            // Long headings use their natural height instead of overlapping the content.
            pdf.setFillColor(...PALE);
            pdf.rect(margin + 1.4, y + 7, contentWidth - 1.4, (lines.length - 1) * 4, 'F');
        }
        pdf.text(lines, margin + 4, y + 5.2);
        y += 12 + (lines.length - 1) * 4;
    }
    function runTable(head: string[], body: (string | { content: string; styles: { minCellHeight: number } })[][],
        onDraw?: (data: CellHookData) => void, columnStyles?: Record<number, { cellWidth: number }>) {
        room(15);
        autoTable(pdf, {
            startY: y, margin: { top, right: margin, bottom: 18, left: margin },
            head: [head.map(text)], body, theme: 'grid', pageBreak: 'auto', rowPageBreak: 'avoid',
            styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.3, textColor: NAVY,
                lineColor: [220, 225, 233], lineWidth: 0.15, overflow: 'linebreak', valign: 'top' },
            headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
            alternateRowStyles: { fillColor: [250, 251, 253] }, columnStyles,
            willDrawPage: decorate,
            didDrawCell: onDraw,
        });
        y = ((pdf as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY || y) + 6;
    }
    function signature(data: CellHookData, value: unknown) {
        if (data.section !== 'body' || typeof value !== 'string' || !value.startsWith('data:image/png;base64,')) return;
        const properties = pdf.getImageProperties(value);
        const maxWidth = data.cell.width - 5;
        const maxHeight = data.cell.height - 9;
        const scale = Math.min(maxWidth / properties.width, maxHeight / properties.height);
        if (scale > 0) pdf.addImage(value, 'PNG', data.cell.x + 2.5, data.cell.y + 7,
            properties.width * scale, properties.height * scale, undefined, 'FAST');
    }
    /** Organigrama en una sola hoja: escala el diagrama al espacio libre, sin
     *  numeración, flechas ni tabla de pasos (los puestos van en su propia tabla). */
    function drawOrgChart(flow: OrgFlow, title?: string, introduction: string[] = []) {
        if (!flow.nodes.length) return;
        if (title) {
            if (y > top) newPage();
            heading(title);
            for (const value of introduction) paragraph(value);
        } else room(80);
        const roots = orgRoots(flow), areas = orgAreas(flow);
        const scale = Math.min(contentWidth / Math.max(flow.width, 1), Math.max(20, bottom - y - 4) / Math.max(flow.height, 1));
        const originX = margin + (contentWidth - flow.width * scale) / 2, originY = y + 2;
        const px = (value: number) => originX + value * scale, py = (value: number) => originY + value * scale;
        pdf.setDrawColor(150, 160, 174); pdf.setLineWidth(0.35);
        for (const points of orgConnectors(flow)) {
            for (let i = 1; i < points.length; i++) pdf.line(px(points[i - 1].x), py(points[i - 1].y), px(points[i].x), py(points[i].y));
        }
        const WHITE: [number, number, number] = [255, 255, 255];
        const lineHeight = (size: number) => size * 0.3528 * 1.22;
        for (const node of flow.nodes) {
            const x = px(node.x), boxTop = py(node.y), w = node.width * scale, h = node.height * scale;
            const root = roots.has(node.id), area = areas.has(node.id), vacant = node.vacant === true;
            pdf.setFillColor(...(root ? NAVY : area ? PALE : WHITE));
            pdf.setDrawColor(...(root || area ? NAVY : vacant ? MUTED : [170, 180, 194] as [number, number, number]));
            pdf.setLineWidth(root || area ? 0.4 : 0.3);
            if (vacant) pdf.setLineDashPattern([1.2, 0.9], 0);
            pdf.roundedRect(x, boxTop, w, h, 1.6, 1.6, 'FD');
            if (vacant) pdf.setLineDashPattern([], 0);
            if (area) { pdf.setFillColor(...ORANGE); pdf.rect(x + 1.6, boxTop, w - 3.2, 0.9, 'F'); }
            const { title: position, details } = orgLabel(node.label);
            let titleSize = root ? 9.5 : 8.5, detailSize = 7.5;
            let titleLines: string[] = [], detailLines: string[] = [], block = 0;
            for (;;) {
                pdf.setFont('helvetica', 'bold'); pdf.setFontSize(titleSize);
                titleLines = pdf.splitTextToSize(text(position), w - 3);
                pdf.setFont('helvetica', vacant ? 'italic' : 'normal'); pdf.setFontSize(detailSize);
                detailLines = details.flatMap(detail => pdf.splitTextToSize(text(detail), w - 3) as string[]);
                block = titleLines.length * lineHeight(titleSize) + (detailLines.length ? 0.8 : 0) + detailLines.length * lineHeight(detailSize);
                if (block <= h - 1.6 || titleSize <= 6) break;
                titleSize -= 0.5; detailSize -= 0.5;
            }
            let cursor = boxTop + (h - block) / 2;
            const write = (value: string, size: number) => {
                pdf.text(value, x + w / 2, cursor + lineHeight(size) / 2 + size * 0.3528 * 0.35, { align: 'center' });
                cursor += lineHeight(size);
            };
            pdf.setFont('helvetica', 'bold'); pdf.setFontSize(titleSize); pdf.setTextColor(...(root ? WHITE : vacant ? MUTED : NAVY));
            for (const value of titleLines) write(value, titleSize);
            if (detailLines.length) cursor += 0.8;
            pdf.setFont('helvetica', vacant ? 'italic' : 'normal'); pdf.setFontSize(detailSize); pdf.setTextColor(...(root ? WHITE : MUTED));
            for (const value of detailLines) write(value, detailSize);
        }
        pdf.setTextColor(...NAVY);
        y = originY + flow.height * scale + 6;
    }

    function drawFlow(flow: NonNullable<DigitalSection['flow']>, title = 'Diagrama del proceso', introduction: string[] = []) {
        if (!flow.nodes.length) return;
        const rowCoordinates = [...new Set(flow.nodes.map(node => node.y))].sort((a, b) => a - b);
        const byId = new Map(flow.nodes.map((node, index) => [node.id,
            { ...node, number: index + 1, row: rowCoordinates.indexOf(node.y) }]));
        const sorted = [...byId.values()].sort((a, b) => a.y - b.y || a.x - b.x);
        const scale = contentWidth / Math.max(flow.width, 1);
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9);
        const introductionHeight = introduction.length ? 12
            + (pdf.splitTextToSize(text(title), contentWidth - 9).length - 1) * 4
            + introduction.reduce((sum, value) => sum + pdf.splitTextToSize(text(value), contentWidth).length * 4.05 + 2, 0) : 0;
        const usableHeight = bottom - top - 14 - introductionHeight;
        const boxHeight = 13;
        const rowPitch = 17;
        const maxRows = Math.max(1, Math.floor((usableHeight + rowPitch - boxHeight) / rowPitch));
        const parts = Math.ceil(rowCoordinates.length / maxRows);
        const rowsPerPart = Math.ceil(rowCoordinates.length / parts);
        // Keep original columns and connections, compress vertical whitespace,
        // and balance pages so a final node never occupies a page by itself.
        const bands: typeof sorted[] = Array.from({ length: parts }, (_, part) => sorted.filter(node =>
            node.row >= part * rowsPerPart && node.row < (part + 1) * rowsPerPart));
        const arrow = (x1: number, y1: number, x2: number, y2: number) => {
            pdf.setDrawColor(...ORANGE); pdf.setLineWidth(0.45); pdf.line(x1, y1, x2, y2);
            const angle = Math.atan2(y2 - y1, x2 - x1);
            const len = 2;
            pdf.line(x2, y2, x2 - len * Math.cos(angle - 0.5), y2 - len * Math.sin(angle - 0.5));
            pdf.line(x2, y2, x2 - len * Math.cos(angle + 0.5), y2 - len * Math.sin(angle + 0.5));
        };
        for (const [part, band] of bands.entries()) {
            if (y > top) newPage();
            if (part === 0 && introduction.length) {
                heading(title);
                for (const value of introduction) paragraph(value);
            }
            paragraph(`${introduction.length ? 'Diagrama del proceso' : title} · Parte ${part + 1} de ${bands.length}`, 9, true);
            const originY = y + 3;
            const minRow = band[0].row;
            const inBand = new Set(band.map(n => n.id));
            const at = (node: typeof sorted[number]) => ({ x: margin + node.x * scale, y: originY + (node.row - minRow) * rowPitch,
                w: node.width * scale, h: boxHeight });
            // Edges are drawn first, so the nodes keep their text unobstructed.
            for (const edge of flow.edges) {
                const from = byId.get(edge.from), to = byId.get(edge.to);
                if (!from || !to || (!inBand.has(from.id) && !inBand.has(to.id))) continue;
                const f = at(from), t = at(to);
                pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7); pdf.setTextColor(...MUTED);
                if (inBand.has(from.id) && inBand.has(to.id)) {
                    const downward = to.row > from.row;
                    const upward = to.row < from.row;
                    if (!downward && !upward) {
                        const right = to.x > from.x;
                        const sx = right ? f.x + f.w : f.x, tx = right ? t.x : t.x + t.w;
                        arrow(sx, f.y + f.h / 2, tx, t.y + t.h / 2);
                        if (edge.label) pdf.text(text(edge.label), (sx + tx) / 2, (f.y + t.y) / 2 + f.h / 2 - 1, { align: 'center' });
                        continue;
                    }
                    if (upward) {
                        // Return loops travel around the outside of the diagram,
                        // separately from the forward connections between rows.
                        const rightEdge = Math.max(...band.map(node => { const box = at(node); return box.x + box.w; }));
                        const leftEdge = Math.min(...band.map(node => at(node).x));
                        const useRight = rightEdge + 5 <= width - 7;
                        const gutter = useRight ? rightEdge + 5 : Math.max(7, leftEdge - 5);
                        const sx = f.x + f.w / 2, sy = f.y + f.h;
                        const lowerY = Math.max(f.y + f.h, t.y + t.h) + 4;
                        const targetX = useRight ? t.x + t.w : t.x, targetY = t.y + t.h / 2;
                        pdf.setDrawColor(...ORANGE); pdf.setLineWidth(0.45);
                        pdf.line(sx, sy, sx, lowerY); pdf.line(sx, lowerY, gutter, lowerY);
                        pdf.line(gutter, lowerY, gutter, targetY); arrow(gutter, targetY, targetX, targetY);
                        if (edge.label) pdf.text(text(edge.label), gutter + (useRight ? -2 : 2), lowerY - 1, { align: useRight ? 'right' : 'left' });
                        continue;
                    }
                    const sx = f.x + f.w / 2, sy = downward ? f.y + f.h : upward ? f.y : f.y + f.h / 2;
                    const tx = t.x + t.w / 2, ty = downward ? t.y : upward ? t.y + t.h : t.y + t.h / 2;
                    const middle = (sy + ty) / 2;
                    pdf.setDrawColor(...ORANGE); pdf.setLineWidth(0.45);
                    pdf.line(sx, sy, sx, middle); pdf.line(sx, middle, tx, middle); arrow(tx, middle, tx, ty);
                    if (edge.label) pdf.text(text(edge.label), (sx + tx) / 2 + 2, middle - 1);
                } else if (inBand.has(from.id)) {
                    const down = to.y > from.y;
                    const sx = f.x + f.w / 2, sy = down ? f.y + f.h : f.y;
                    const ey = down ? Math.min(bottom - 3, sy + 8) : Math.max(originY - 1, sy - 6);
                    arrow(sx, sy, sx, ey);
                    pdf.text(text(`${edge.label ? `${edge.label}: ` : ''}Paso ${to.number} en otra parte`), sx + 3, ey);
                } else {
                    const down = from.y < to.y;
                    const tx = t.x + t.w / 2, ty = down ? t.y : t.y + t.h;
                    arrow(tx, down ? Math.max(originY - 1, ty - 7) : Math.min(bottom - 2, ty + 7), tx, ty);
                }
            }
            for (const node of band) {
                const box = at(node);
                pdf.setFillColor(...(node.decision ? [255, 242, 232] as [number, number, number] : PALE));
                pdf.setDrawColor(...NAVY); pdf.setLineWidth(0.35);
                if (node.decision) {
                    pdf.lines([[box.w / 2, box.h / 2], [-box.w / 2, box.h / 2], [-box.w / 2, -box.h / 2], [box.w / 2, -box.h / 2]], box.x + box.w / 2, box.y, [1, 1], 'FD', true);
                } else pdf.roundedRect(box.x, box.y, box.w, box.h, 1.5, 1.5, 'FD');
                pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(...NAVY);
                const textWidth = box.w * (node.decision ? 0.66 : 0.9);
                const lines: string[] = pdf.splitTextToSize(text(`${node.number}. ${node.label}`), textWidth);
                const maxLines = Math.max(1, Math.floor((box.h - 3) / 3.1));
                const visible = lines.slice(0, maxLines);
                if (lines.length > maxLines) visible[visible.length - 1] = `${visible.at(-1)?.slice(0, -3)}...`;
                pdf.text(visible, box.x + box.w / 2, box.y + (box.h - visible.length * 3.1) / 2 + 2.3, { align: 'center', lineHeightFactor: 1.15 });
            }
            y = Math.max(...band.map(node => at(node).y + at(node).h)) + 8;
        }
        newPage();
        heading('Pasos y conexiones del diagrama');
        runTable(['Paso', 'Actividad o decisión'], [...byId.values()].map(node => [String(node.number), text(node.label)]));
        runTable(['Desde', 'Hacia', 'Condición'], flow.edges.map(edge => [
            String(byId.get(edge.from)?.number ?? edge.from), String(byId.get(edge.to)?.number ?? edge.to), text(edge.label || 'Continuación'),
        ]));
    }

    if (consultation) runTable(['Código', 'Revisión', 'Referencia normativa'], [[template.code, `${input.templateVersion} / ${input.templateRevision}`, template.normativeBaseline || 'Sistema de gestión de la calidad SMAA']]);
    else runTable(['Folio de captura', 'Responsable', 'Fecha de guardado'], [[text(input.folio), text(input.authorName || 'Sin captura'), shortDate]]);
    if (template.needsAdaptation) {
        paragraph('Contenido de referencia para SMAA S.A. de C.V. Pendiente de revisión y adaptación antes de su aprobación.', 8);
    }
    if (input.status === 'blank' && !consultation) paragraph('Formato en blanco. Los espacios de captura y firma se completan al realizar la actividad.', 8);
    if (template.transitionNote) paragraph(template.transitionNote, 8);
    if (template.description) paragraph(template.description, 8);

    for (const section of template.sections) {
        if (section.flow && !section.fields?.length && !section.table) {
            if (isOrgChart(section.flow)) drawOrgChart(section.flow, section.title, section.paragraphs || []);
            else drawFlow(section.flow, section.title, section.paragraphs || []);
            continue;
        }
        // Keep a section title, its short instructions and its first data row
        // together. Otherwise autoTable can leave the heading on the prior page.
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9);
        const instructionHeight = (section.paragraphs || []).reduce((sum, p) =>
            sum + pdf.splitTextToSize(text(p), contentWidth).length * 4.05 + 2, 0);
        const headingHeight = 12 + (pdf.splitTextToSize(text(section.title), contentWidth - 9).length - 1) * 4;
        const lineHeight = (value: string, cellWidth: number, size = 8, bold = false) => {
            pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size);
            return pdf.splitTextToSize(text(value), Math.max(8, cellWidth - 4.6)).length * size * 0.405 + 4.6;
        };
        const fieldHeight = (field: DigitalField) => {
            const labelWidth = Math.min(65, contentWidth * 0.32);
            return Math.max(field.type === 'signature' ? 26 : 8, lineHeight(field.label, labelWidth),
                lineHeight(display(field, values[field.key], input.status === 'blank'), contentWidth - labelWidth));
        };
        const fieldGroups = (fields: DigitalField[]) => {
            if (8 + fields.reduce((sum, field) => sum + fieldHeight(field), 0) <= 80) {
                return [{ fields, keepTogether: true }];
            }
            const spans: { start: number; end: number }[] = [];
            for (const [index, field] of fields.entries()) {
                if (field.type !== 'signature') continue;
                let start = index, end = index;
                const prefix = field.key.match(/^(.*)[-_]firma$/)?.[1];
                if (prefix) {
                    const belongs = (candidate: DigitalField) => ['nombre', 'puesto', 'cargo', 'fecha', 'firma']
                        .some(suffix => candidate.key === `${prefix}-${suffix}` || candidate.key === `${prefix}_${suffix}`);
                    while (start > 0 && belongs(fields[start - 1])) start--;
                    while (end + 1 < fields.length && belongs(fields[end + 1])) end++;
                } else {
                    const role = field.key.match(/^firma[-_](.+)$/)?.[1];
                    const person = /^(nombre|puesto|cargo|persona|autoridad|aprob|elabor|revis|verific|coordinador|originador|asignado|responsable)/i;
                    const belongsBefore = (candidate: DigitalField) => candidate.type !== 'signature'
                        && (candidate.type === 'date' || person.test(candidate.label)
                            || !!role && candidate.key.includes(role) && /cliente|recepcion/.test(role));
                    const belongsAfter = (candidate: DigitalField) => candidate.type === 'date';
                    while (start > 0 && belongsBefore(fields[start - 1])) start--;
                    while (end + 1 < fields.length && belongsAfter(fields[end + 1])) end++;
                }
                spans.push({ start, end });
            }
            const groups: { fields: DigitalField[]; keepTogether: boolean }[] = [];
            let cursor = 0;
            for (const span of spans.sort((a, b) => a.start - b.start)) {
                if (span.end < cursor) continue;
                if (span.start > cursor) groups.push({ fields: fields.slice(cursor, span.start), keepTogether: false });
                groups.push({ fields: fields.slice(Math.max(cursor, span.start), span.end + 1), keepTogether: true });
                cursor = span.end + 1;
            }
            if (cursor < fields.length) groups.push({ fields: fields.slice(cursor), keepTogether: false });
            return groups;
        };
        let firstBlock = 0;
        if (section.fields?.length) {
            const heights = section.fields.map(fieldHeight);
            const completeBlock = 10 + heights.reduce((sum, height) => sum + height, 0);
            // Keep small sections intact; larger sections can split between signers.
            const availableOnFreshPage = bottom - top - headingHeight - Math.min(instructionHeight, 60);
            const firstGroup = fieldGroups(section.fields)[0];
            firstBlock = completeBlock <= Math.min(80, availableOnFreshPage) ? completeBlock
                : 10 + (firstGroup?.keepTogether ? firstGroup.fields.reduce((sum, field) => sum + fieldHeight(field), 0) : heights[0]);
        } else if (section.table) {
            const table = section.table;
            const cols = table.columns.length > 8 ? [table.columns[0], ...table.columns.slice(1, 7)] : table.columns;
            const cellWidth = (contentWidth - 10) / cols.length;
            const sourceRows = values[table.key];
            const firstRow = (Array.isArray(sourceRows) ? sourceRows[0] : {}) as DigitalRow | undefined;
            const headHeight = Math.max(...cols.map(field => lineHeight(field.label, cellWidth, 7.5, true)));
            const rowHeight = Math.max(8, ...cols.map(field => field.type === 'signature' ? 26 :
                lineHeight(display(field, firstRow?.[field.key]), cellWidth)));
            firstBlock = headHeight + rowHeight + (table.label !== section.title || table.columns.length > 8 ? 6 : 0) + 3;
        }
        room(Math.min(bottom - top, headingHeight + Math.min(instructionHeight, 60) + firstBlock));
        heading(section.title);
        for (const p of section.paragraphs || []) paragraph(p);
        if (section.flow) { if (isOrgChart(section.flow)) drawOrgChart(section.flow); else drawFlow(section.flow); }
        if (section.fields?.length) {
            for (const group of fieldGroups(section.fields)) {
                const fields = group.fields;
                if (group.keepTogether) room(Math.min(bottom - top, 9 + fields.reduce((sum, field) => sum + fieldHeight(field), 0)));
                runTable(['Campo', 'Información'], fields.map(field => [text(field.label), field.type === 'signature'
                    ? { content: display(field, values[field.key], input.status === 'blank'), styles: { minCellHeight: 26 } }
                    : display(field, values[field.key], input.status === 'blank')]), data => {
                    if (data.column.index === 1) signature(data, values[fields[data.row.index]?.key]);
                }, { 0: { cellWidth: Math.min(65, contentWidth * 0.32) } });
            }
        }
        if (!section.table) continue;
        const table = section.table;
        const rows = (Array.isArray(values[table.key]) ? values[table.key] : []) as DigitalRow[];
        const printableRows = rows.length ? rows : [Object.fromEntries(table.columns.map(c => [c.key, ''])) as DigitalRow];
        // Wide spreadsheets are printed in readable column groups, repeating the
        // row number and first identifying column. Every source column is retained.
        const groups: DigitalField[][] = table.columns.length <= 8 ? [table.columns] :
            Array.from({ length: Math.ceil((table.columns.length - 1) / 6) }, (_, i) =>
                [table.columns[0], ...table.columns.slice(1 + i * 6, 1 + (i + 1) * 6)]);
        for (let group = 0; group < groups.length; group++) {
            const columns = groups[group];
            if (groups.length > 1) {
                const cellWidth = (contentWidth - 10) / columns.length;
                const headHeight = Math.max(...columns.map(field => lineHeight(field.label, cellWidth, 7.5, true)));
                const rowHeight = Math.max(8, ...columns.map(field => field.type === 'signature' ? 26 :
                    lineHeight(display(field, printableRows[0]?.[field.key]), cellWidth)));
                room(6 + headHeight + rowHeight + 3);
                paragraph(`${table.label} · Parte ${group + 1} de ${groups.length}`, 8, true);
            } else if (table.label !== section.title) paragraph(table.label, 8, true);
            runTable(['N.º', ...columns.map(c => c.label)], printableRows.map((row, i) => [String(i + 1), ...columns.map(field =>
                field.type === 'signature' ? { content: display(field, row[field.key], input.status === 'blank'), styles: { minCellHeight: 26 } } : display(field, row[field.key], input.status === 'blank'))]),
            data => {
                if (data.column.index > 0) signature(data, printableRows[data.row.index]?.[columns[data.column.index - 1]?.key]);
            }, { 0: { cellWidth: 10 } });
        }
    }
    if (input.status !== 'blank') {
        const summary = calculateDigitalValues(template, values);
        if (summary.length) {
            pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8);
            const firstRowHeight = Math.max(8, ...[summary[0].label, summary[0].value].map(value =>
                pdf.splitTextToSize(text(value), contentWidth / 2 - 4.6).length * 8 * 0.405 + 4.6));
            room(Math.min(bottom - top, 12 + 8 + firstRowHeight + 3));
            heading('Resumen calculado');
            runTable(['Concepto', 'Resultado'], summary.map(s => [text(s.label), text(s.value)]));
        }
    }
    if (input.status === 'blank' && template.issuance) {
        const { preparedBy, reviewedBy, approvedBy } = template.issuance;
        room(78);
        heading(consultation ? 'Control de emisión y aprobación' : 'Control de emisión del formato');
        paragraph(`Versión ${input.templateVersion}. Se firma a mano; el escaneo firmado se conserva en la ficha del documento en el sistema.`, 7.5);
        runTable(['', 'Elaboró', 'Revisó', 'Aprobó'], [
            ['Nombre', text(preparedBy.name), text(reviewedBy.name), text(approvedBy.name)],
            ['Puesto', text(preparedBy.role), text(reviewedBy.role), text(approvedBy.role)],
            [{ content: 'Firma', styles: { minCellHeight: 20 } }, '', '', ''],
            [{ content: 'Fecha', styles: { minCellHeight: 9 } }, '', '', ''],
        ], undefined, { 0: { cellWidth: 22 } });
    }
    const referenceFooter = [template.relatedCodes?.length ? `Relacionados: ${template.relatedCodes.join(' · ')}` : '',
        template.sourceEvidence?.length ? 'Originales privados: ficha del documento en la app.' : ''].filter(Boolean).join(' · ');
    // El pie va en una sola línea: si la lista de relacionados no cabe, se corta en el último código completo y se
    // indica con «...»; la lista completa ya va en el cuerpo del documento.
    const fitFooter = (value: string) => {
        if (pdf.getTextWidth(value) <= contentWidth) return value;
        let cut = value;
        while (cut.length > 1 && pdf.getTextWidth(`${cut} ...`) > contentWidth) cut = cut.slice(0, cut.lastIndexOf(' · ') > 0 ? cut.lastIndexOf(' · ') : cut.length - 1);
        return `${cut} ...`;
    };
    const pages = pdf.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
        pdf.setPage(page);
        // Marca de agua al final, encima de tablas y rellenos: el símbolo de SMAA, centrado y muy tenue.
        pdf.saveGraphicsState();
        pdf.setGState(new GState({ opacity: 0.07 }));
        const markHeight = Math.min(contentWidth * 0.62, height * 0.42);
        drawSmaaLogo(pdf, (width - markHeight * SYMBOL_RATIO) / 2, (height - markHeight) / 2 + 4, markHeight, { symbolOnly: true });
        pdf.restoreGraphicsState();
        if (obsoleteLabel) {
            pdf.saveGraphicsState();
            pdf.setGState(new GState({ opacity: 0.18 }));
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(64);
            pdf.setTextColor(...RED);
            pdf.text('OBSOLETO', width / 2, height / 2 + 12, { align: 'center', angle: 28 });
            pdf.restoreGraphicsState();
        }
        pdf.setDrawColor(218, 224, 232);
        pdf.line(margin, height - 14, width - margin, height - 14);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7);
        pdf.setTextColor(...MUTED);
        pdf.text(text([input.folio === template.code ? template.code : `${template.code} · ${input.folio}`, `v${input.templateVersion}`, input.obsolete ? 'OBSOLETO' : ''].filter(Boolean).join(' · ')), margin, height - 10);
        pdf.text(`Página ${page} de ${pages}`, width - margin, height - 10, { align: 'right' });
        if (page === pages && referenceFooter) pdf.text(fitFooter(text(referenceFooter)), margin, height - 6);
    }
    const bytes = Buffer.from(pdf.output('arraybuffer'));
    return { bytes, sha256: createHash('sha256').update(bytes).digest('hex'), pageCount: pages };
}
