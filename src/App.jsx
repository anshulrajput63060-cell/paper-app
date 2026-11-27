import React, { useEffect, useState } from 'react';
import {
  Building2,
  FileDown,
  FileText,
  FolderOpen,
  LayoutGrid,
  Printer,
  Save,
  ScanLine,
  Sparkles,
} from 'lucide-react';
import {
  createNewPaperDocument, loadActivePaperId, loadOcrSettings, loadSavedPapers,
  loadSchoolProfile, saveActivePaperId, saveOcrSettings, savePapersList, saveSchoolProfile,
} from './utils/storage.js';
import { scanRoughPaperImages } from './utils/ocrService.js';
import { parseRoughTextToPaperHtml } from './utils/paperParser.js';
import { exportPaperToDocx } from './utils/docxExporter.js';
import { printOrExportPdf } from './utils/printHelper.js';
import { processScannedImage, readFileAsDataUrl } from './utils/imageProcessor.js';
import { ScannerPanel } from './components/ScannerPanel.jsx';
import { WordEditor } from './components/WordEditor.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';

export function App() {
  const [schoolProfile, setSchoolProfile] = useState(() => loadSchoolProfile());
  const [ocrSettings, setOcrSettings] = useState(() => loadOcrSettings());

  const [savedPapers, setSavedPapers] = useState(() => {
    const existing = loadSavedPapers();
    if (existing.length > 0) return existing;
    return [createNewPaperDocument('Class 8 Science - Half Yearly')];
  });

  const [activePaperId, setActivePaperId] = useState(() => {
    const storedId = loadActivePaperId();
    const list = loadSavedPapers();
    if (storedId && list.some((p) => p.id === storedId)) return storedId;
    return list[0]?.id || '';
  });

  const activePaper = savedPapers.find((p) => p.id === activePaperId) || savedPapers[0];

  const [pages, setPages] = useState([]);
  const [activePageId, setActivePageId] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatusText, setScanStatusText] = useState('');
  const [toastMsg, setToastMsg] = useState(null);
  const [settingsTab, setSettingsTab] = useState(null);
  const [includeAnswerKeyInExport, setIncludeAnswerKeyInExport] = useState(false);
  const [mobilePane, setMobilePane] = useState('scanner');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3400);
  };

  useEffect(() => { savePapersList(savedPapers); }, [savedPapers]);
  useEffect(() => { if (activePaper) saveActivePaperId(activePaper.id); }, [activePaper]);
  useEffect(() => { saveSchoolProfile(schoolProfile); }, [schoolProfile]);
  useEffect(() => { saveOcrSettings(ocrSettings); }, [ocrSettings]);

  // Global Ctrl+V image paste into Scanner
  useEffect(() => {
    const handlePaste = async (e) => {
      const target = e.target;
      if (target && (target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const newPages = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          const orig = await readFileAsDataUrl(file);
          const proc = await processScannedImage(orig, { rotation: 0, straightenDeg: 0, filterMode: 'original', contrast: 0, brightness: 0, cropRect: null });
          newPages.push({ id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name: `Pasted_Page_${newPages.length + 1}.png`, originalDataUrl: orig, processedDataUrl: proc, rotation: 0, straightenDeg: 0, filterMode: 'original', contrast: 0, brightness: 0, cropRect: null, status: 'pending' });
        }
      }
      if (newPages.length > 0) {
        setPages((prev) => [...prev, ...newPages]);
        setActivePageId(newPages[0].id);
        setMobilePane('scanner');
        showToast(`Pasted ${newPages.length} image(s) into scanner!`);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const updateActivePaper = (patch) => {
    setSavedPapers((prev) => prev.map((p) => p.id === activePaper.id ? { ...p, ...patch, updatedAt: Date.now() } : p));
  };

  const handleAddPages = (newPages) => { setPages((prev) => [...prev, ...newPages]); setActivePageId(newPages[0].id); };
  const handleUpdatePage = (id, patch) => { setPages((prev) => prev.map((pg) => pg.id === id ? { ...pg, ...patch } : pg)); };
  const handleDeletePage = (id) => { setPages((prev) => { const next = prev.filter((p) => p.id !== id); if (activePageId === id) setActivePageId(next[0]?.id || null); return next; }); };
  const handleMovePage = (id, dir) => { setPages((prev) => { const idx = prev.findIndex((p) => p.id === id); if (idx === -1) return prev; const target = idx + dir; if (target < 0 || target >= prev.length) return prev; const copy = [...prev]; const [item] = copy.splice(idx, 1); copy.splice(target, 0, item); return copy; }); };

  const applyScanResultToPaper = (html, detectedMeta, answerKeyHtml, mode) => {
    const nextBody = mode === 'append' ? `${activePaper.bodyHtml}\n${html}` : html;
    const nextMeta = ocrSettings.autoApplySchoolHeader
      ? { ...activePaper.metadata, ...(detectedMeta.examTitle ? { examTitle: detectedMeta.examTitle } : {}), ...(detectedMeta.className ? { className: detectedMeta.className } : {}), ...(detectedMeta.subject ? { subject: detectedMeta.subject } : {}), ...(detectedMeta.timeAllowed ? { timeAllowed: detectedMeta.timeAllowed } : {}), ...(detectedMeta.maxMarks ? { maxMarks: detectedMeta.maxMarks } : {}), ...(detectedMeta.generalInstructions ? { generalInstructions: detectedMeta.generalInstructions } : {}) }
      : activePaper.metadata;
    updateActivePaper({ bodyHtml: nextBody, metadata: nextMeta, ...(answerKeyHtml ? { answerKeyHtml: mode === 'append' ? `${activePaper.answerKeyHtml}\n${answerKeyHtml}` : answerKeyHtml } : {}) });
  };

  const handleScanPages = async (mode) => {
    if (pages.length === 0) return;
    setIsScanning(true); setScanStatusText('Preparing pages...');
    setPages((prev) => prev.map((p) => ({ ...p, status: 'processing' })));
    try {
      const result = await scanRoughPaperImages(pages.map((p) => p.processedDataUrl), ocrSettings, (msg) => setScanStatusText(msg));
      applyScanResultToPaper(result.html, result.detectedMeta, result.answerKeyHtml, mode);
      setPages((prev) => prev.map((p) => ({ ...p, status: 'done', rawText: result.rawText })));
      setMobilePane('editor');
      showToast('Rough paper scanned & formatted into Word document!');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Scan failed';
      setPages((prev) => prev.map((p) => ({ ...p, status: 'error', errorMsg: message }))); alert(message);
    } finally { setIsScanning(false); setScanStatusText(''); }
  };

  const handleConvertRawText = (rawText, mode) => {
    const parsed = parseRoughTextToPaperHtml(rawText);
    applyScanResultToPaper(parsed.html, parsed.detectedMeta, undefined, mode);
    setMobilePane('editor');
    showToast('Rough text converted into formatted Word paper!');
  };

  const handleExportWord = async () => {
    try { await exportPaperToDocx(activePaper, schoolProfile, includeAnswerKeyInExport); showToast(`Exported "${activePaper.title}.docx"`); }
    catch (err) { alert('Word export failed: ' + (err instanceof Error ? err.message : String(err))); }
  };

  const handlePrintPdf = () => printOrExportPdf(activePaper, schoolProfile, includeAnswerKeyInExport);

  const handleCreateBlankPaper = () => {
    const np = createNewPaperDocument(`Question Paper ${savedPapers.length + 1}`);
    setSavedPapers((prev) => [np, ...prev]); setActivePaperId(np.id); showToast('Created new blank question paper');
  };

  const handleDuplicatePaper = (id) => {
    const source = savedPapers.find((p) => p.id === id); if (!source) return;
    const dup = { ...source, id: 'paper_' + Date.now(), title: `${source.title} (Copy)`, updatedAt: Date.now() };
    setSavedPapers((prev) => [dup, ...prev]); setActivePaperId(dup.id); showToast('Duplicated paper');
  };

  const handleDeletePaper = (id) => {
    if (savedPapers.length <= 1) return;
    setSavedPapers((prev) => { const next = prev.filter((p) => p.id !== id); if (activePaperId === id && next[0]) setActivePaperId(next[0].id); return next; });
  };

  return (
    <div className="app-shell">
      <header className="top-navbar">
        <div className="brand-block">
          <div className="brand-logo-badge">PC</div>
          <div>
            <div className="brand-name">PaperCraft School Studio</div>
            <div className="brand-sub">Rough Paper Scan → Word (.docx) &amp; PDF</div>
          </div>
        </div>

        <div className="doc-title-wrap">
          <input type="text" className="doc-title-input" value={activePaper.title} onChange={(e) => updateActivePaper({ title: e.target.value })} title="Question Paper File Name" />
          <span className="saved-indicator"><Save size={12} /> Auto-saved</span>
        </div>

        <div className="top-actions">
          <button className="btn btn-ghost" onClick={() => setSettingsTab('library')}><FolderOpen size={15} /><span>Papers ({savedPapers.length})</span></button>
          <button className="btn btn-ghost" onClick={() => setSettingsTab('school')}><Building2 size={15} /><span>School Header</span></button>
          <button className="btn btn-ghost" onClick={() => setSettingsTab('ocr')}><Sparkles size={15} /><span>OCR Mode</span></button>
          <div className="header-divider" />
          <div className="print-mode-group" title="Print / PDF Layout">
            <LayoutGrid size={14} />
            <select value={activePaper.printLayout} onChange={(e) => updateActivePaper({ printLayout: e.target.value })}>
              <option value="a4-portrait">A4 Standard (1-Up)</option>
              <option value="two-up-landscape">2-Up Half Sheet (Save Paper)</option>
            </select>
          </div>
          {activePaper.answerKeyHtml.trim() && (
            <label className="ans-toggle"><input type="checkbox" checked={includeAnswerKeyInExport} onChange={(e) => setIncludeAnswerKeyInExport(e.target.checked)} /><span>+ Ans Key</span></label>
          )}
          <button className="btn btn-word" onClick={handleExportWord}><FileDown size={15} /><span>Export Word (.docx)</span></button>
          <button className="btn btn-pdf" onClick={handlePrintPdf}><Printer size={15} /><span>Print / PDF</span></button>
        </div>
      </header>

      {/* Mobile View Switcher (visible only on tablet/mobile <= 900px) */}
      <nav className="mobile-pane-tabs" aria-label="Workspace View">
        <button
          className={`mobile-pane-tab ${mobilePane === 'scanner' ? 'active' : ''}`}
          onClick={() => setMobilePane('scanner')}
        >
          <ScanLine size={16} />
          <span>1. Scan Rough Paper {pages.length > 0 ? `(${pages.length})` : ''}</span>
        </button>
        <button
          className={`mobile-pane-tab ${mobilePane === 'editor' ? 'active' : ''}`}
          onClick={() => setMobilePane('editor')}
        >
          <FileText size={16} />
          <span>2. Word Paper Editor</span>
        </button>
      </nav>

      <main className={`split-workspace mobile-view-${mobilePane}`}>
        <ScannerPanel pages={pages} activePageId={activePageId} ocrSettings={ocrSettings} isScanning={isScanning} scanStatusText={scanStatusText} onSelectPage={setActivePageId} onAddPages={handleAddPages} onUpdatePage={handleUpdatePage} onDeletePage={handleDeletePage} onMovePage={handleMovePage} onScanPages={handleScanPages} onConvertRawText={handleConvertRawText} onUpdateOcrSettings={(patch) => setOcrSettings((prev) => ({ ...prev, ...patch }))} onOpenSettings={(tab) => setSettingsTab(tab)} />
        <WordEditor paper={activePaper} schoolProfile={schoolProfile} onChangePaper={updateActivePaper} onOpenSchoolSettings={() => setSettingsTab('school')} />
      </main>

      {settingsTab && (
        <SettingsModal initialTab={settingsTab} schoolProfile={schoolProfile} ocrSettings={ocrSettings} savedPapers={savedPapers} activePaperId={activePaper.id} onClose={() => setSettingsTab(null)} onSaveSchool={(p) => { setSchoolProfile(p); showToast('School profile updated'); }} onSaveOcr={(s) => { setOcrSettings(s); showToast('OCR settings saved'); }} onLoadPaper={(id) => { setActivePaperId(id); showToast('Loaded question paper'); }} onDuplicatePaper={handleDuplicatePaper} onDeletePaper={handleDeletePaper} onCreateBlankPaper={handleCreateBlankPaper} />
      )}

      {toastMsg && <div className="toast-banner">{toastMsg}</div>}
    </div>
  );
}

export default App;
