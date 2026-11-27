function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatBlanksAndSymbols(htmlSafeText) {
  return htmlSafeText
    .replace(/_{3,}/g, '<span class="blank-line">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>')
    .replace(/\.{5,}/g, '<span class="blank-line">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>');
}

function splitQuestionAndMarks(line) {
  const patterns = [
    /\s+(\[\s*\d+(?:\.\d+)?(?:\s*[x×*]\s*\d+(?:\.\d+)?\s*=\s*\d+(?:\.\d+)?)?\s*(?:marks?|m|अंक)?\s*\])$/i,
    /\s+(\(\s*\d+(?:\.\d+)?\s*(?:marks?|mark|m|अंक)\s*\))$/i,
    /\s+(\[\s*\d+(?:\.\d+)?\s*\])$/,
    /\s+(\(\s*\d+(?:\.\d+)?\s*\))$/,
  ];
  for (const regex of patterns) {
    const match = line.match(regex);
    if (match && match.index !== undefined) {
      return { text: line.slice(0, match.index).trimEnd(), marks: match[1].trim() };
    }
  }
  return { text: line, marks: null };
}

function extractMcqOptionsFromLine(line) {
  const optionRegex = /(?:^|\s)(\([a-dA-D1-4]\)|[a-dA-D]\)|[अ-घ]\)|\(\s*[अ-घ]\s*\))/g;
  const matches = [];
  let m;
  while ((m = optionRegex.exec(line)) !== null) {
    const startIdx = m.index + (m[0].startsWith(' ') ? 1 : 0);
    matches.push({ index: startIdx, label: m[1] });
  }
  if (matches.length < 2) return null;
  const opts = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index;
    const end = i + 1 < matches.length ? matches[i + 1].index : line.length;
    opts.push(line.slice(start, end).trim());
  }
  return opts;
}

function isSingleMcqLine(line) {
  return /^(?:\([a-dA-D]\)|[a-dA-D]\)|[अ-घ]\)|\(\s*[अ-घ]\s*\))\s+\S/.test(line.trim());
}

function isSectionHeader(line) {
  const t = line.trim();
  return (
    /^(?:section|part|group|खंड|भाग)\s*[-–:]?\s*[a-zA-Z0-9I-Vक-घ]+/i.test(t) ||
    /^(?:Q\.?\s*[I|V|X]+\b|I+\.|V\.)\s+[A-Z]/i.test(t)
  );
}

function isQuestionStart(line) {
  const t = line.trim();
  return /^(?:Q\.?\s*\d+[\.\):]?|\d+[\.\)]|प्र\.?\s*\d+[\.\):]?)\s+\S/.test(t);
}

function isSubQuestionStart(line) {
  const t = line.trim();
  return /^(?:\([ivxIVX]+\)|[ivxIVX]+\)|\([a-z]\))\s+\S/.test(t);
}

function isOrLine(line) {
  const t = line.trim();
  return /^(?:OR|Or|or|अथवा)$/i.test(t);
}

function parseMatchPair(line) {
  const m = line.trim().match(/^(.+?)\s{2,}(\([a-zA-Z0-9]+\)\s+.+)$/);
  if (m) return { left: m[1].trim(), right: m[2].trim() };
  const m2 = line.trim().match(/^(\d+[\.\)]\s+.+?)\s+(\([a-zA-Z]\)\s+.+)$/);
  if (m2) return { left: m2[1].trim(), right: m2[2].trim() };
  return null;
}

/**
 * Converts raw OCR or typed rough-paper text into structured HTML.
 * @param {string} rawText
 * @returns {{ html: string, detectedMeta: Object }}
 */
export function parseRoughTextToPaperHtml(rawText) {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\t/g, '    ').trimEnd());

  const detectedMeta = {};
  const htmlParts = [];
  let i = 0;

  const headerSkipIndices = new Set();
  for (let h = 0; h < Math.min(6, lines.length); h++) {
    const line = lines[h].trim();
    if (!line) continue;
    const timeMatch = line.match(/(?:time|समय)\s*[:\-–]?\s*([0-9.]+\s*(?:hrs?|hours?|mins?|minutes?|घंटे))/i);
    if (timeMatch) detectedMeta.timeAllowed = timeMatch[1].trim();
    const marksMatch = line.match(/(?:max\.?\s*marks|m\.?\s*m\.?|पूर्णांक)\s*[:\-–]?\s*(\d+)/i);
    if (marksMatch) detectedMeta.maxMarks = marksMatch[1].trim();
    const classMatch = line.match(/(?:class|std\.?|कक्षा)\s*[:\-–]?\s*([0-9IVX]+(?:th|st|nd|rd)?(?:\s*[A-Z])?)/i);
    if (classMatch) detectedMeta.className = classMatch[1].trim();
    if (h < 3 && !isSectionHeader(line) && !isQuestionStart(line) &&
      (timeMatch || marksMatch || /rough\s*draft|unit\s*test|half\s*yearly|annual\s*exam|question\s*paper/i.test(line))) {
      headerSkipIndices.add(h);
      if (/unit\s*test|half\s*yearly|annual|pre[- ]?board|term/i.test(line)) {
        detectedMeta.examTitle = line.replace(/rough\s*draft\s*[-–:]?/i, '').trim();
      }
    }
  }

  while (i < lines.length) {
    if (headerSkipIndices.has(i)) { i++; continue; }
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed) { i++; continue; }

    if (isOrLine(trimmed)) {
      htmlParts.push('<div class="or-divider">OR</div>'); i++; continue;
    }

    if (isSectionHeader(trimmed)) {
      const { text, marks } = splitQuestionAndMarks(trimmed);
      const marksBadge = marks ? ` <span class="section-marks">${escapeHtml(marks)}</span>` : '';
      htmlParts.push(`<h3 class="paper-section">${escapeHtml(text)}${marksBadge}</h3>`);
      i++; continue;
    }

    const firstPair = parseMatchPair(rawLine);
    if (firstPair) {
      const pairs = [firstPair];
      let j = i + 1;
      while (j < lines.length) {
        const nextPair = parseMatchPair(lines[j]);
        if (!nextPair) break;
        pairs.push(nextPair); j++;
      }
      if (pairs.length >= 2) {
        const rowsHtml = pairs.map(p => `<tr><td>${escapeHtml(p.left)}</td><td>${escapeHtml(p.right)}</td></tr>`).join('');
        htmlParts.push(`<table class="match-table"><thead><tr><th>Column A</th><th>Column B</th></tr></thead><tbody>${rowsHtml}</tbody></table>`);
        i = j; continue;
      }
    }

    const multiOpts = extractMcqOptionsFromLine(trimmed);
    if (multiOpts) {
      const gridClass = multiOpts.length === 4 ? 'mcq-grid-4' : 'mcq-grid-2';
      const cells = multiOpts.map(o => `<div class="mcq-opt">${formatBlanksAndSymbols(escapeHtml(o))}</div>`).join('');
      htmlParts.push(`<div class="${gridClass}">${cells}</div>`);
      i++; continue;
    }

    if (isSingleMcqLine(trimmed)) {
      const opts = [trimmed];
      let j = i + 1;
      while (j < lines.length && isSingleMcqLine(lines[j].trim())) { opts.push(lines[j].trim()); j++; }
      const cells = opts.map(o => `<div class="mcq-opt">${formatBlanksAndSymbols(escapeHtml(o))}</div>`).join('');
      htmlParts.push(`<div class="mcq-grid-2">${cells}</div>`);
      i = j; continue;
    }

    if (isQuestionStart(trimmed) || isSubQuestionStart(trimmed)) {
      const isSub = isSubQuestionStart(trimmed) && !isQuestionStart(trimmed);
      let combined = trimmed;
      let j = i + 1;
      while (j < lines.length) {
        const next = lines[j].trim();
        if (!next || isSectionHeader(next) || isQuestionStart(next) || isSubQuestionStart(next) ||
          isOrLine(next) || isSingleMcqLine(next) || extractMcqOptionsFromLine(next) || parseMatchPair(lines[j])) break;
        if (splitQuestionAndMarks(combined).marks) break;
        combined += ' ' + next; j++;
      }
      const { text, marks } = splitQuestionAndMarks(combined);
      const formattedText = formatBlanksAndSymbols(escapeHtml(text));
      const rowClass = isSub ? 'q-row q-sub' : 'q-row';
      htmlParts.push(`<div class="${rowClass}"><div class="q-text">${formattedText}</div><div class="q-marks">${marks ? escapeHtml(marks) : ''}</div></div>`);
      i = j; continue;
    }

    const { text, marks } = splitQuestionAndMarks(trimmed);
    if (marks) {
      htmlParts.push(`<div class="q-row"><div class="q-text">${formatBlanksAndSymbols(escapeHtml(text))}</div><div class="q-marks">${escapeHtml(marks)}</div></div>`);
    } else {
      htmlParts.push(`<p>${formatBlanksAndSymbols(escapeHtml(trimmed))}</p>`);
    }
    i++;
  }

  return { html: htmlParts.join('\n') || '<p></p>', detectedMeta };
}

/**
 * Parses numeric mark value from strings like "[2]", "(5 Marks)", "[1x4=4]"
 * @param {string} markStr
 * @returns {number}
 */
export function parseMarkNumber(markStr) {
  const clean = markStr.trim();
  const eqMatch = clean.match(/=\s*(\d+(?:\.\d+)?)/);
  if (eqMatch) return parseFloat(eqMatch[1]);
  const numMatch = clean.match(/(\d+(?:\.\d+)?)/);
  return numMatch ? parseFloat(numMatch[1]) : 0;
}

/**
 * Counts questions and verifies total marks from paper HTML.
 * @param {string} bodyHtml
 * @param {string} expectedMaxStr
 * @returns {{ detectedTotal: number, expectedMax: number|null, questionCount: number, sectionTotals: Array }}
 */
export function calculateMarksSummary(bodyHtml, expectedMaxStr) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${bodyHtml}</div>`, 'text/html');
  const container = doc.body.firstElementChild;
  if (!container) return { detectedTotal: 0, expectedMax: parseFloat(expectedMaxStr) || null, questionCount: 0, sectionTotals: [] };

  let detectedTotal = 0;
  let questionCount = 0;
  const sectionTotals = [];
  let currentSection = null;
  let skipNextQuestionDueToOr = false;

  for (const el of Array.from(container.children)) {
    if (el.classList.contains('paper-section') || /^H[1-4]$/.test(el.tagName)) {
      currentSection = { label: (el.textContent || 'Section').trim().slice(0, 32), marks: 0 };
      sectionTotals.push(currentSection);
      skipNextQuestionDueToOr = false;
      continue;
    }
    if (el.classList.contains('or-divider')) { skipNextQuestionDueToOr = true; continue; }
    if (el.classList.contains('q-row')) {
      questionCount++;
      const markEl = el.querySelector('.q-marks');
      const markVal = markEl ? parseMarkNumber(markEl.textContent || '') : 0;
      if (skipNextQuestionDueToOr) { skipNextQuestionDueToOr = false; }
      else if (markVal > 0) { detectedTotal += markVal; if (currentSection) currentSection.marks += markVal; }
      continue;
    }
    const text = el.textContent || '';
    const { marks } = splitQuestionAndMarks(text.trim());
    if (marks) {
      questionCount++;
      const mVal = parseMarkNumber(marks);
      if (skipNextQuestionDueToOr) { skipNextQuestionDueToOr = false; }
      else { detectedTotal += mVal; if (currentSection) currentSection.marks += mVal; }
    }
  }

  const parsedExpected = parseFloat(expectedMaxStr);
  return {
    detectedTotal: Math.round(detectedTotal * 100) / 100,
    expectedMax: Number.isFinite(parsedExpected) && parsedExpected > 0 ? parsedExpected : null,
    questionCount,
    sectionTotals,
  };
}
