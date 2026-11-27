const STORAGE_KEYS = {
  SCHOOL_PROFILE: 'papercraft_school_profile_v1',
  OCR_SETTINGS: 'papercraft_ocr_settings_v1',
  PAPERS: 'papercraft_saved_papers_v1',
  ACTIVE_PAPER_ID: 'papercraft_active_paper_id_v1',
};

export const DEFAULT_SCHOOL_PROFILE = {
  schoolName: 'ST. XAVIER PUBLIC SCHOOL',
  affiliationOrMotto: 'Affiliated to CBSE • Excellence in Education',
  address: 'Main Road, Civil Lines — Academic Session 2026-27',
  logoDataUrl: '',
  defaultFont: 'Times New Roman',
  watermarkText: '',
  showWatermark: false,
  footerLeft: 'Best of Luck!',
  footerRight: 'P.T.O.',
};

export const DEFAULT_OCR_SETTINGS = {
  engine: 'tesseract',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openaiApiKey: '',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o-mini',
  language: 'eng+hin',
  autoApplySchoolHeader: true,
  includeAnswerKey: false,
};

export function createNewPaperDocument(title) {
  const id = 'paper_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  return {
    id,
    title: title || 'Untitled Question Paper',
    updatedAt: Date.now(),
    metadata: {
      showSchoolHeader: true,
      examTitle: 'HALF YEARLY EXAMINATION 2026-27',
      className: 'VIII',
      subject: 'Science',
      timeAllowed: '2 Hours',
      maxMarks: '40',
      examDate: new Date().toISOString().slice(0, 10),
      showRollNoBox: true,
      generalInstructions:
        '1. All questions are compulsory.\n2. Marks are indicated against each question.\n3. Write neat and legible answers.',
    },
    bodyHtml: `
<h3 class="paper-section">SECTION A — Multiple Choice Questions <span class="section-marks">[1 × 2 = 2]</span></h3>
<div class="q-row"><div class="q-text"><b>Q1.</b> Upload or scan your teacher's rough paper image from the left panel, or start typing directly here like Microsoft Word.</div><div class="q-marks">[1]</div></div>
<div class="mcq-grid-4"><div class="mcq-opt">(a) Option A</div><div class="mcq-opt">(b) Option B</div><div class="mcq-opt">(c) Option C</div><div class="mcq-opt">(d) Option D</div></div>
<div class="q-row"><div class="q-text"><b>Q2.</b> Water boils at <span class="blank-line">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span> °C under normal atmospheric pressure.</div><div class="q-marks">[1]</div></div>
<h3 class="paper-section">SECTION B — Short &amp; Long Answer Questions</h3>
<div class="q-row"><div class="q-text"><b>Q3.</b> Match the following items correctly:</div><div class="q-marks">[4]</div></div>
<table class="match-table"><thead><tr><th>Column A</th><th>Column B</th></tr></thead><tbody><tr><td>1. Rhizobium</td><td>(a) Curd formation</td></tr><tr><td>2. Lactobacillus</td><td>(b) Nitrogen fixation</td></tr></tbody></table>
`.trim(),
    answerKeyHtml: '',
    fontFamily: 'Times New Roman',
    fontSizePt: 11.5,
    marginPreset: 'normal',
    printLayout: 'a4-portrait',
  };
}

export function loadSchoolProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SCHOOL_PROFILE);
    if (!raw) return { ...DEFAULT_SCHOOL_PROFILE };
    return { ...DEFAULT_SCHOOL_PROFILE, ...JSON.parse(raw) };
  } catch { return { ...DEFAULT_SCHOOL_PROFILE }; }
}

export function saveSchoolProfile(profile) {
  localStorage.setItem(STORAGE_KEYS.SCHOOL_PROFILE, JSON.stringify(profile));
}

export function loadOcrSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.OCR_SETTINGS);
    if (!raw) return { ...DEFAULT_OCR_SETTINGS };
    return { ...DEFAULT_OCR_SETTINGS, ...JSON.parse(raw) };
  } catch { return { ...DEFAULT_OCR_SETTINGS }; }
}

export function saveOcrSettings(settings) {
  localStorage.setItem(STORAGE_KEYS.OCR_SETTINGS, JSON.stringify(settings));
}

export function loadSavedPapers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PAPERS);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

export function savePapersList(papers) {
  localStorage.setItem(STORAGE_KEYS.PAPERS, JSON.stringify(papers));
}

export function loadActivePaperId() {
  return localStorage.getItem(STORAGE_KEYS.ACTIVE_PAPER_ID);
}

export function saveActivePaperId(id) {
  localStorage.setItem(STORAGE_KEYS.ACTIVE_PAPER_ID, id);
}
