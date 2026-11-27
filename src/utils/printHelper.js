function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildPrintableSheetHtml(paper, school, includeAnswerKey) {
  const meta = paper.metadata;
  const headerHtml = meta.showSchoolHeader ? `
    <div class="print-school-header">
      <div class="print-header-top">
        ${school.logoDataUrl ? `<img src="${school.logoDataUrl}" class="print-logo" alt="Logo" />` : ''}
        <div class="print-school-titles">
          ${school.schoolName ? `<div class="print-school-name">${escapeHtml(school.schoolName)}</div>` : ''}
          ${school.affiliationOrMotto ? `<div class="print-school-motto">${escapeHtml(school.affiliationOrMotto)}</div>` : ''}
          ${school.address ? `<div class="print-school-addr">${escapeHtml(school.address)}</div>` : ''}
        </div>
      </div>
      ${meta.examTitle ? `<div class="print-exam-title">${escapeHtml(meta.examTitle)}</div>` : ''}
      <div class="print-meta-bar">
        <span><b>Class:</b> ${escapeHtml(meta.className || '____')}</span>
        <span><b>Subject:</b> ${escapeHtml(meta.subject || '____')}</span>
        <span><b>Time:</b> ${escapeHtml(meta.timeAllowed || '____')}</span>
        <span><b>Max. Marks:</b> ${escapeHtml(meta.maxMarks || '____')}</span>
      </div>
      ${meta.showRollNoBox ? `<div class="print-roll-bar">
        <span><b>Student Name:</b> __________________________</span>
        <span><b>Roll No.:</b> __________ ${meta.examDate ? `&nbsp;&nbsp;<b>Date:</b> ${escapeHtml(meta.examDate)}` : ''}</span>
      </div>` : ''}
      ${meta.generalInstructions.trim() ? `<div class="print-instructions"><b>General Instructions:</b><div>${escapeHtml(meta.generalInstructions).replace(/\n/g, '<br/>')}</div></div>` : ''}
    </div>` : '';

  const watermarkHtml = school.showWatermark && school.watermarkText.trim()
    ? `<div class="print-watermark">${escapeHtml(school.watermarkText)}</div>` : '';

  const answerHtml = includeAnswerKey && paper.answerKeyHtml.trim()
    ? `<div class="page-break-print"></div><div class="print-exam-title">ANSWER KEY / MARKING SCHEME</div><div class="paper-body-content">${paper.answerKeyHtml}</div>` : '';

  return `<div class="print-sheet">${watermarkHtml}${headerHtml}<div class="paper-body-content">${paper.bodyHtml}</div>${answerHtml}
    <div class="print-sheet-footer"><span>${escapeHtml(school.footerLeft || '')}</span><span>${escapeHtml(school.footerRight || '')}</span></div>
  </div>`;
}

/**
 * Opens a print/PDF window for the paper.
 * @param {Object} paper
 * @param {Object} school
 * @param {boolean} includeAnswerKey
 */
export function printOrExportPdf(paper, school, includeAnswerKey) {
  const isTwoUp = paper.printLayout === 'two-up-landscape';
  const marginMm = paper.marginPreset === 'narrow' ? 10 : paper.marginPreset === 'moderate' ? 15 : 20;
  const font = paper.fontFamily || school.defaultFont || 'Times New Roman';
  const fontSizePt = isTwoUp ? Math.max(8.5, (paper.fontSizePt || 11.5) - 2) : paper.fontSizePt || 11.5;
  const sheetHtml = buildPrintableSheetHtml(paper, school, includeAnswerKey);
  const contentHtml = isTwoUp
    ? `<div class="two-up-container"><div class="two-up-half">${sheetHtml}</div><div class="two-up-divider"></div><div class="two-up-half">${sheetHtml}</div></div>`
    : sheetHtml;

  const win = window.open('', '_blank', 'width=1024,height=800');
  if (!win) { window.print(); return; }

  win.document.write(`<!doctype html>
<html><head>
  <meta charset="utf-8"/>
  <title>${escapeHtml(paper.title || 'Question Paper')}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700&display=swap" rel="stylesheet"/>
  <style>
    @page { size: ${isTwoUp ? 'A4 landscape' : 'A4 portrait'}; margin: ${isTwoUp ? '8mm' : `${marginMm}mm`}; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; color: #0f172a; font-family: "${font}", "Noto Sans Devanagari", Georgia, serif; font-size: ${fontSizePt}pt; line-height: 1.45; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .two-up-container { display: flex; width: 100%; gap: 6mm; align-items: stretch; }
    .two-up-half { flex: 1; min-width: 0; }
    .two-up-divider { width: 0; border-left: 1px dashed #94a3b8; }
    .print-sheet { position: relative; width: 100%; }
    .print-watermark { position: fixed; top: 48%; left: 50%; transform: translate(-50%,-50%) rotate(-32deg); font-size: 46pt; font-weight: 700; color: rgba(15,23,42,0.06); pointer-events: none; white-space: nowrap; z-index: 0; }
    .print-school-header { border-bottom: 2px solid #1e293b; padding-bottom: 6px; margin-bottom: 10px; }
    .print-header-top { display: flex; align-items: center; justify-content: center; gap: 12px; text-align: center; }
    .print-logo { width: 48px; height: 48px; object-fit: contain; }
    .print-school-name { font-size: 1.38em; font-weight: 700; }
    .print-school-motto { font-size: 0.85em; font-style: italic; color: #334155; }
    .print-school-addr { font-size: 0.82em; color: #475569; }
    .print-exam-title { text-align: center; font-weight: 700; font-size: 1.08em; text-decoration: underline; margin: 6px 0; }
    .print-meta-bar, .print-roll-bar { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; border-top: 1px solid #334155; padding: 4px 0; font-size: 0.92em; }
    .print-instructions { border-top: 1px solid #cbd5e1; padding-top: 4px; margin-top: 3px; font-size: 0.86em; font-style: italic; }
    .paper-section { font-size: 1.04em; font-weight: 700; border-bottom: 1px solid #334155; padding-bottom: 2px; margin: 12px 0 6px; page-break-after: avoid; display: flex; justify-content: space-between; }
    .q-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin: 5px 0; page-break-inside: avoid; }
    .q-row.q-sub { padding-left: 20px; }
    .q-text { flex: 1; } .q-marks { font-weight: 700; white-space: nowrap; min-width: 34px; text-align: right; }
    .mcq-grid-4 { display: grid; grid-template-columns: repeat(4,1fr); gap: 4px 10px; padding-left: 22px; margin: 2px 0 8px; page-break-inside: avoid; }
    .mcq-grid-2 { display: grid; grid-template-columns: repeat(2,1fr); gap: 4px 14px; padding-left: 22px; margin: 2px 0 8px; page-break-inside: avoid; }
    .or-divider { text-align: center; font-weight: 700; margin: 6px 0; }
    .blank-line { display: inline-block; min-width: 72px; border-bottom: 1px solid #0f172a; }
    table.match-table, table.data-table, table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; page-break-inside: avoid; }
    th, td { border: 1px solid #475569; padding: 4px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; }
    .passage-box { border: 1px solid #64748b; background: #f8fafc; padding: 8px 10px; margin: 6px 0; border-radius: 3px; }
    .diagram-placeholder { border: 1px dashed #64748b; padding: 14px; text-align: center; font-style: italic; color: #475569; margin: 6px 0; }
    .page-break, .page-break-print { page-break-before: always; height: 0; }
    .print-sheet-footer { display: flex; justify-content: space-between; margin-top: 16px; padding-top: 6px; border-top: 1px solid #cbd5e1; font-size: 0.85em; color: #475569; }
  </style>
</head>
<body>
  ${contentHtml}
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 350); };<\/script>
</body></html>`);
  win.document.close();
}
