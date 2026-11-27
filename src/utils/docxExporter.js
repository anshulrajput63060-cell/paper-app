import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';

function getMarginTwips(preset) {
  if (preset === 'narrow') return 720;
  if (preset === 'moderate') return 1080;
  return 1440;
}

function normalizeHexColor(cssColor) {
  if (!cssColor) return undefined;
  const trimmed = cssColor.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.slice(1).toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const r = trimmed[1], g = trimmed[2], b = trimmed[3];
    return `${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgb = trimmed.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgb) {
    const toHex = (n) => parseInt(n, 10).toString(16).padStart(2, '0').toUpperCase();
    return `${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`;
  }
  return undefined;
}

function dataUrlToUint8Array(dataUrl) {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch { return null; }
}

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const THIN_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '475569' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '475569' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '475569' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '475569' },
};

function collectInlineRuns(node, inherited, baseFont, baseHalfPt) {
  const runs = [];
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.textContent ?? '';
    const cleaned = raw.replace(/\s+/g, ' ');
    if (cleaned.length > 0) {
      runs.push(new TextRun({
        text: cleaned,
        bold: inherited.bold,
        italics: inherited.italics,
        underline: inherited.underline ? { type: UnderlineType.SINGLE } : undefined,
        strike: inherited.strike,
        superScript: inherited.superScript,
        subScript: inherited.subScript,
        color: inherited.color,
        size: inherited.sizeHalfPt ?? baseHalfPt,
        font: inherited.font ?? baseFont,
      }));
    }
    return runs;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return runs;
  const el = node;
  const tag = el.tagName.toUpperCase();
  if (tag === 'BR') { runs.push(new TextRun({ break: 1 })); return runs; }
  if (el.classList.contains('blank-line')) {
    runs.push(new TextRun({ text: '____________', font: inherited.font ?? baseFont, size: inherited.sizeHalfPt ?? baseHalfPt }));
    return runs;
  }
  const nextStyle = { ...inherited };
  if (tag === 'B' || tag === 'STRONG') nextStyle.bold = true;
  if (tag === 'I' || tag === 'EM') nextStyle.italics = true;
  if (tag === 'U') nextStyle.underline = true;
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') nextStyle.strike = true;
  if (tag === 'SUP') nextStyle.superScript = true;
  if (tag === 'SUB') nextStyle.subScript = true;
  if (el.style.fontWeight === 'bold' || parseInt(el.style.fontWeight, 10) >= 600) nextStyle.bold = true;
  if (el.style.fontStyle === 'italic') nextStyle.italics = true;
  if (el.style.textDecoration.includes('underline')) nextStyle.underline = true;
  const parsedColor = normalizeHexColor(el.style.color || el.getAttribute('color'));
  if (parsedColor) nextStyle.color = parsedColor;
  if (el.classList.contains('section-marks')) nextStyle.bold = true;
  for (const child of Array.from(el.childNodes)) runs.push(...collectInlineRuns(child, nextStyle, baseFont, baseHalfPt));
  return runs;
}

function getAlignment(el) {
  const align = el.style.textAlign || el.getAttribute('align') || '';
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right') return AlignmentType.RIGHT;
  if (align === 'justify') return AlignmentType.JUSTIFIED;
  return undefined;
}

function buildDocxBlocksFromContainer(container, baseFont, baseHalfPt, contentWidthTwips) {
  const blocks = [];
  for (const node of Array.from(container.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent ?? '').trim();
      if (txt) blocks.push(new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: txt, font: baseFont, size: baseHalfPt })] }));
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node;
    const tag = el.tagName.toUpperCase();

    if (el.classList.contains('page-break')) { blocks.push(new Paragraph({ children: [new PageBreak()] })); continue; }

    if (el.classList.contains('paper-section') || /^H[1-4]$/.test(tag)) {
      const size = tag === 'H1' ? baseHalfPt + 8 : tag === 'H2' ? baseHalfPt + 5 : baseHalfPt + 2;
      const runs = collectInlineRuns(el, { bold: true, sizeHalfPt: size }, baseFont, size);
      blocks.push(new Paragraph({
        alignment: getAlignment(el) ?? AlignmentType.LEFT,
        keepNext: true,
        spacing: { before: 200, after: 100 },
        border: el.classList.contains('paper-section') ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: '334155' } } : undefined,
        children: runs.length ? runs : [new TextRun({ text: el.textContent || '', bold: true, font: baseFont, size })],
      }));
      continue;
    }

    if (el.classList.contains('q-row')) {
      const qTextEl = el.querySelector('.q-text');
      const qMarksEl = el.querySelector('.q-marks');
      const isSub = el.classList.contains('q-sub');
      const indentLeft = isSub ? 360 : 0;
      const textRuns = qTextEl ? collectInlineRuns(qTextEl, {}, baseFont, baseHalfPt) : collectInlineRuns(el, {}, baseFont, baseHalfPt);
      const marksText = (qMarksEl?.textContent ?? '').trim();
      const leftColWidth = Math.round(contentWidthTwips * 0.87);
      const rightColWidth = contentWidthTwips - leftColWidth;
      blocks.push(new Table({
        width: { size: contentWidthTwips, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } },
        rows: [new TableRow({ cantSplit: true, children: [
          new TableCell({ width: { size: leftColWidth, type: WidthType.DXA }, borders: NO_BORDER, margins: { top: 40, bottom: 40, left: indentLeft, right: 80 }, children: [new Paragraph({ spacing: { after: 40 }, children: textRuns })] }),
          new TableCell({ width: { size: rightColWidth, type: WidthType.DXA }, borders: NO_BORDER, margins: { top: 40, bottom: 40, left: 40, right: 0 }, children: [new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 40 }, children: marksText ? [new TextRun({ text: marksText, bold: true, font: baseFont, size: baseHalfPt })] : [] })] }),
        ]})],
      }));
      continue;
    }

    if (el.classList.contains('mcq-grid-4') || el.classList.contains('mcq-grid-2')) {
      const cols = el.classList.contains('mcq-grid-4') ? 4 : 2;
      const optEls = Array.from(el.querySelectorAll('.mcq-opt'));
      const cellWidth = Math.floor(contentWidthTwips / cols);
      const tableRows = [];
      for (let i = 0; i < optEls.length; i += cols) {
        const rowCells = [];
        for (let c = 0; c < cols; c++) {
          const opt = optEls[i + c];
          rowCells.push(new TableCell({ width: { size: cellWidth, type: WidthType.DXA }, borders: NO_BORDER, margins: { top: 20, bottom: 40, left: c === 0 ? 280 : 60, right: 60 }, children: [new Paragraph({ spacing: { after: 20 }, children: opt ? collectInlineRuns(opt, {}, baseFont, baseHalfPt) : [] })] }));
        }
        tableRows.push(new TableRow({ cantSplit: true, children: rowCells }));
      }
      if (tableRows.length > 0) blocks.push(new Table({ width: { size: contentWidthTwips, type: WidthType.DXA }, layout: TableLayoutType.FIXED, borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } }, rows: tableRows }));
      continue;
    }

    if (el.classList.contains('or-divider')) {
      blocks.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 80 }, children: [new TextRun({ text: (el.textContent || 'OR').trim(), bold: true, font: baseFont, size: baseHalfPt })] }));
      continue;
    }

    if (el.classList.contains('passage-box') || el.classList.contains('diagram-placeholder')) {
      const innerBlocks = buildDocxBlocksFromContainer(el, baseFont, baseHalfPt, contentWidthTwips - 240);
      const isDiagram = el.classList.contains('diagram-placeholder');
      blocks.push(new Table({ width: { size: contentWidthTwips, type: WidthType.DXA }, rows: [new TableRow({ children: [new TableCell({ width: { size: contentWidthTwips, type: WidthType.DXA }, borders: THIN_BORDER, shading: { type: ShadingType.CLEAR, fill: isDiagram ? 'F8FAFC' : 'F1F5F9' }, margins: { top: 120, bottom: 120, left: 160, right: 160 }, children: innerBlocks.length > 0 ? innerBlocks : [new Paragraph({ alignment: isDiagram ? AlignmentType.CENTER : AlignmentType.LEFT, children: collectInlineRuns(el, { italics: isDiagram }, baseFont, baseHalfPt) })] })] })] }));
      blocks.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
      continue;
    }

    if (tag === 'TABLE') {
      const trs = Array.from(el.querySelectorAll('tr'));
      if (trs.length > 0) {
        const maxCols = Math.max(...trs.map(r => r.querySelectorAll('th, td').length), 1);
        const colW = Math.floor(contentWidthTwips / maxCols);
        const rows = trs.map(tr => {
          const cells = Array.from(tr.querySelectorAll('th, td'));
          return new TableRow({ cantSplit: true, children: cells.map(cell => {
            const isHeader = cell.tagName.toUpperCase() === 'TH';
            return new TableCell({ width: { size: colW, type: WidthType.DXA }, borders: THIN_BORDER, shading: isHeader ? { type: ShadingType.CLEAR, fill: 'E2E8F0' } : undefined, margins: { top: 70, bottom: 70, left: 100, right: 100 }, children: [new Paragraph({ spacing: { after: 0 }, children: collectInlineRuns(cell, { bold: isHeader }, baseFont, baseHalfPt) })] });
          }) });
        });
        blocks.push(new Table({ width: { size: contentWidthTwips, type: WidthType.DXA }, layout: TableLayoutType.FIXED, rows }));
        blocks.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
      }
      continue;
    }

    if (tag === 'UL' || tag === 'OL') {
      Array.from(el.querySelectorAll(':scope > li')).forEach((li, idx) => {
        const prefix = tag === 'OL' ? `${idx + 1}. ` : '• ';
        blocks.push(new Paragraph({ indent: { left: 360 }, spacing: { after: 60 }, children: [new TextRun({ text: prefix, bold: true, font: baseFont, size: baseHalfPt }), ...collectInlineRuns(li, {}, baseFont, baseHalfPt)] }));
      });
      continue;
    }

    if (tag === 'HR') {
      blocks.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' } }, spacing: { before: 80, after: 80 }, children: [] }));
      continue;
    }

    const runs = collectInlineRuns(el, {}, baseFont, baseHalfPt);
    if (runs.length > 0) blocks.push(new Paragraph({ alignment: getAlignment(el), spacing: { after: 90 }, children: runs }));
  }
  return blocks;
}

/**
 * Builds and downloads a .docx file for the given paper.
 * @param {Object} paper
 * @param {Object} school
 * @param {boolean} includeAnswerKey
 */
export async function exportPaperToDocx(paper, school, includeAnswerKey) {
  const marginTwips = getMarginTwips(paper.marginPreset);
  const a4WidthTwips = 11906;
  const a4HeightTwips = 16838;
  const contentWidthTwips = a4WidthTwips - marginTwips * 2;
  const baseFont = paper.fontFamily || school.defaultFont || 'Times New Roman';
  const baseHalfPt = Math.round((paper.fontSizePt || 11.5) * 2);
  const children = [];

  if (paper.metadata.showSchoolHeader) {
    if (school.logoDataUrl) {
      const logoBytes = dataUrlToUint8Array(school.logoDataUrl);
      if (logoBytes) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new ImageRun({ data: logoBytes, transformation: { width: 54, height: 54 } })] }));
    }
    if (school.schoolName) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 30 }, children: [new TextRun({ text: school.schoolName, bold: true, font: baseFont, size: baseHalfPt + 10 })] }));
    if (school.affiliationOrMotto) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 20 }, children: [new TextRun({ text: school.affiliationOrMotto, italics: true, font: baseFont, size: baseHalfPt - 2 })] }));
    if (school.address) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [new TextRun({ text: school.address, font: baseFont, size: baseHalfPt - 2 })] }));
    if (paper.metadata.examTitle) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 80 }, children: [new TextRun({ text: paper.metadata.examTitle, bold: true, underline: { type: UnderlineType.SINGLE }, font: baseFont, size: baseHalfPt + 3 })] }));

    const colW = Math.floor(contentWidthTwips / 2);
    const metaRows = [new TableRow({ children: [
      new TableCell({ width: { size: colW, type: WidthType.DXA }, borders: NO_BORDER, children: [new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: 'Class: ', bold: true, font: baseFont, size: baseHalfPt }), new TextRun({ text: paper.metadata.className || '________', font: baseFont, size: baseHalfPt }), new TextRun({ text: '    Subject: ', bold: true, font: baseFont, size: baseHalfPt }), new TextRun({ text: paper.metadata.subject || '________', font: baseFont, size: baseHalfPt })] })] }),
      new TableCell({ width: { size: contentWidthTwips - colW, type: WidthType.DXA }, borders: NO_BORDER, children: [new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 20 }, children: [new TextRun({ text: 'Time: ', bold: true, font: baseFont, size: baseHalfPt }), new TextRun({ text: paper.metadata.timeAllowed || '____', font: baseFont, size: baseHalfPt }), new TextRun({ text: '    Max. Marks: ', bold: true, font: baseFont, size: baseHalfPt }), new TextRun({ text: paper.metadata.maxMarks || '____', bold: true, font: baseFont, size: baseHalfPt })] })] }),
    ]})];

    if (paper.metadata.showRollNoBox) {
      metaRows.push(new TableRow({ children: [
        new TableCell({ width: { size: colW, type: WidthType.DXA }, borders: NO_BORDER, children: [new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: 'Student Name: ', bold: true, font: baseFont, size: baseHalfPt - 1 }), new TextRun({ text: '_________________________', font: baseFont, size: baseHalfPt - 1 })] })] }),
        new TableCell({ width: { size: contentWidthTwips - colW, type: WidthType.DXA }, borders: NO_BORDER, children: [new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 20 }, children: [new TextRun({ text: 'Roll No.: ', bold: true, font: baseFont, size: baseHalfPt - 1 }), new TextRun({ text: '________', font: baseFont, size: baseHalfPt - 1 }), ...(paper.metadata.examDate ? [new TextRun({ text: '   Date: ', bold: true, font: baseFont, size: baseHalfPt - 1 }), new TextRun({ text: paper.metadata.examDate, font: baseFont, size: baseHalfPt - 1 })] : [])] })] }),
      ]}));
    }

    children.push(new Table({ width: { size: contentWidthTwips, type: WidthType.DXA }, layout: TableLayoutType.FIXED, borders: { top: { style: BorderStyle.SINGLE, size: 8, color: '1E293B' }, bottom: { style: BorderStyle.SINGLE, size: 8, color: '1E293B' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } }, rows: metaRows }));

    if (paper.metadata.generalInstructions.trim()) {
      const instrLines = paper.metadata.generalInstructions.split('\n').map(l => l.trim()).filter(Boolean);
      children.push(new Paragraph({ spacing: { before: 100, after: 40 }, children: [new TextRun({ text: 'General Instructions:', bold: true, italics: true, font: baseFont, size: baseHalfPt - 1 })] }));
      for (const line of instrLines) children.push(new Paragraph({ indent: { left: 240 }, spacing: { after: 20 }, children: [new TextRun({ text: line, italics: true, font: baseFont, size: baseHalfPt - 2 })] }));
      children.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' } }, spacing: { after: 120 }, children: [] }));
    }
  }

  const parser = new DOMParser();
  const bodyDoc = parser.parseFromString(`<div>${paper.bodyHtml}</div>`, 'text/html');
  const bodyRoot = bodyDoc.body.firstElementChild;
  if (bodyRoot) children.push(...buildDocxBlocksFromContainer(bodyRoot, baseFont, baseHalfPt, contentWidthTwips));

  if (includeAnswerKey && paper.answerKeyHtml.trim()) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: `ANSWER KEY / MARKING SCHEME — ${paper.metadata.subject || paper.title}`, bold: true, font: baseFont, size: baseHalfPt + 4 })] }));
    const ansDoc = parser.parseFromString(`<div>${paper.answerKeyHtml}</div>`, 'text/html');
    const ansRoot = ansDoc.body.firstElementChild;
    if (ansRoot) children.push(...buildDocxBlocksFromContainer(ansRoot, baseFont, baseHalfPt, contentWidthTwips));
  }

  const doc = new Document({
    sections: [{
      properties: { page: { size: { width: a4WidthTwips, height: a4HeightTwips }, margin: { top: marginTwips, bottom: marginTwips, left: marginTwips, right: marginTwips } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${school.footerLeft ? school.footerLeft + '   |   ' : ''}Page `, font: baseFont, size: 18, color: '64748B' }), new TextRun({ children: [PageNumber.CURRENT], font: baseFont, size: 18, color: '64748B' }), new TextRun({ text: ' of ', font: baseFont, size: 18, color: '64748B' }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: baseFont, size: 18, color: '64748B' }), new TextRun({ text: school.footerRight ? `   |   ${school.footerRight}` : '', font: baseFont, size: 18, color: '64748B' })] })] }) },
      children,
    }],
  });

  const blob = await Packer.toBlob(doc);
  const safeName = (paper.title || 'Question_Paper').replace(/[^a-zA-Z0-9_\- ]/g, '_').trim();
  saveAs(blob, `${safeName}.docx`);
}
