import { parseRoughTextToPaperHtml } from './paperParser.js';

const VISION_SYSTEM_PROMPT = `You are an expert school examination paper digitizer and typesetter.
The user gives you one or more photos/scans of a school teacher's rough handwritten or typed question paper (in English, Hindi, or bilingual, including math/science).

Your job:
1. Read EVERY word, number, formula, symbol, table, and mark carefully.
2. Preserve the EXACT structure using clean semantic HTML with ONLY these classes:
   - Section: <h3 class="paper-section">SECTION A <span class="section-marks">[1×5=5]</span></h3>
   - Question row: <div class="q-row"><div class="q-text"><b>Q1.</b> Question...</div><div class="q-marks">[2]</div></div>
   - Sub-question: class="q-row q-sub"
   - Fill blank: <span class="blank-line">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
   - MCQ 4 opts: <div class="mcq-grid-4"><div class="mcq-opt">(a) Opt 1</div>...</div>
   - MCQ 2 opts: <div class="mcq-grid-2"><div class="mcq-opt">(a) Opt 1</div>...</div>
   - Match table: <table class="match-table"><thead><tr><th>Column A</th><th>Column B</th></tr></thead><tbody>...</tbody></table>
   - Data table: <table class="data-table"><thead>...</thead><tbody>...</tbody></table>
   - OR divider: <div class="or-divider">OR</div>
   - Passage: <div class="passage-box"><p>...</p></div>
   - Diagram placeholder: <div class="diagram-placeholder">[Diagram: description]</div>
   - Use <sup> and <sub> for math/chemistry.

Return ONLY valid JSON (no markdown fences):
{
  "metadata": { "examTitle":"","className":"","subject":"","timeAllowed":"","maxMarks":"","generalInstructions":"" },
  "html": "...",
  "rawText": "...",
  "answerKeyHtml": ""
}`;

function extractJsonObject(text) {
  const cleaned = text.replace(/^```json\s*/i,'').replace(/^```\s*/i,'').replace(/```\s*$/i,'').trim();
  try { return JSON.parse(cleaned); } catch {
    const start = cleaned.indexOf('{'); const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error('AI response was not valid JSON. Raw: ' + cleaned.slice(0, 200));
  }
}

function splitDataUrl(dataUrl) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return { mimeType: 'image/jpeg', base64: dataUrl };
  return { mimeType: match[1], base64: match[2] };
}

async function scanWithGemini(imageDataUrls, settings, onProgress) {
  if (!settings.geminiApiKey.trim()) {
    throw new Error('Please enter your Gemini API Key in Scanner Settings, or switch to Offline OCR (Tesseract).');
  }
  onProgress?.(`Sending ${imageDataUrls.length} page(s) to Gemini Vision (${settings.geminiModel})...`);

  const parts = [{
    text: VISION_SYSTEM_PROMPT + `\n\nLanguage hint: ${settings.language}. ${settings.includeAnswerKey ? 'Also generate a concise Answer Key in answerKeyHtml.' : 'Leave answerKeyHtml empty.'} Scan all ${imageDataUrls.length} page(s) in order.`,
  }];
  for (const url of imageDataUrls) {
    const { mimeType, base64 } = splitDataUrl(url);
    parts.push({ inline_data: { mime_type: mimeType, data: base64 } });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.geminiModel || 'gemini-2.5-flash')}:generateContent?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.1, responseMimeType: 'application/json' } }),
  });
  if (!res.ok) { const e = await res.text(); throw new Error(`Gemini API Error (${res.status}): ${e.slice(0,300)}`); }
  const data = await res.json();
  const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!replyText) throw new Error('Gemini returned an empty response.');
  const parsed = extractJsonObject(replyText);
  return { html: parsed.html || '<p>No content detected.</p>', rawText: parsed.rawText || '', detectedMeta: parsed.metadata || {}, answerKeyHtml: parsed.answerKeyHtml || '' };
}

async function scanWithOpenAI(imageDataUrls, settings, onProgress) {
  const baseUrl = (settings.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  if (!settings.openaiApiKey.trim() && baseUrl.includes('openai.com')) {
    throw new Error('Please enter your OpenAI API Key in Scanner Settings, or switch to Offline OCR.');
  }
  onProgress?.(`Analyzing ${imageDataUrls.length} page(s) with Vision AI (${settings.openaiModel})...`);

  const userContent = [
    { type: 'text', text: `Extract and format this rough school question paper (${imageDataUrls.length} page(s)). Language: ${settings.language}. ${settings.includeAnswerKey ? 'Include answerKeyHtml.' : 'Leave answerKeyHtml empty.'}` },
    ...imageDataUrls.map(url => ({ type: 'image_url', image_url: { url, detail: 'high' } })),
  ];
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(settings.openaiApiKey.trim() ? { Authorization: `Bearer ${settings.openaiApiKey.trim()}` } : {}) },
    body: JSON.stringify({ model: settings.openaiModel || 'gpt-4o-mini', temperature: 0.1, messages: [{ role: 'system', content: VISION_SYSTEM_PROMPT }, { role: 'user', content: userContent }] }),
  });
  if (!res.ok) { const e = await res.text(); throw new Error(`Vision API Error (${res.status}): ${e.slice(0,300)}`); }
  const data = await res.json();
  const replyText = data?.choices?.[0]?.message?.content || '';
  const parsed = extractJsonObject(replyText);
  return { html: parsed.html || '<p>No content detected.</p>', rawText: parsed.rawText || '', detectedMeta: parsed.metadata || {}, answerKeyHtml: parsed.answerKeyHtml || '' };
}

async function scanWithTesseract(imageDataUrls, settings, onProgress) {
  onProgress?.('Loading Offline OCR engine...');
  const Tesseract = await import('tesseract.js');
  const combinedTextParts = [];
  for (let idx = 0; idx < imageDataUrls.length; idx++) {
    onProgress?.(`Scanning page ${idx + 1} of ${imageDataUrls.length} (${settings.language})...`);
    const result = await Tesseract.recognize(imageDataUrls[idx], settings.language, {
      logger: (m) => {
        if (m.status === 'recognizing text' && typeof m.progress === 'number') {
          onProgress?.(`Scanning page ${idx + 1}/${imageDataUrls.length}: ${Math.round(m.progress * 100)}%`);
        }
      },
    });
    combinedTextParts.push(result.data.text);
  }
  const rawText = combinedTextParts.join('\n\n');
  const parsed = parseRoughTextToPaperHtml(rawText);
  return { html: parsed.html, rawText, detectedMeta: parsed.detectedMeta };
}

/**
 * Scans rough paper images using the configured OCR engine.
 * @param {string[]} imageDataUrls
 * @param {Object} settings
 * @param {Function} [onProgress]
 */
export async function scanRoughPaperImages(imageDataUrls, settings, onProgress) {
  if (imageDataUrls.length === 0) throw new Error('Please upload at least one rough paper image first.');
  if (settings.engine === 'gemini') return scanWithGemini(imageDataUrls, settings, onProgress);
  if (settings.engine === 'openai') return scanWithOpenAI(imageDataUrls, settings, onProgress);
  return scanWithTesseract(imageDataUrls, settings, onProgress);
}
