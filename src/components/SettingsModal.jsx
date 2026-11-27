import React, { useRef, useState } from 'react';
import { Building2, Copy, Download, FolderOpen, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { readFileAsDataUrl } from '../utils/imageProcessor.js';

export function SettingsModal({
  initialTab, schoolProfile, ocrSettings, savedPapers, activePaperId,
  onClose, onSaveSchool, onSaveOcr, onLoadPaper, onDuplicatePaper, onDeletePaper, onCreateBlankPaper,
}) {
  const [tab, setTab] = useState(initialTab);
  const [school, setSchool] = useState({ ...schoolProfile });
  const [ocr, setOcr] = useState({ ...ocrSettings });
  const logoInputRef = useRef(null);

  const handleLogoUpload = async (files) => {
    if (!files || !files[0]) return;
    const url = await readFileAsDataUrl(files[0]);
    setSchool((s) => ({ ...s, logoDataUrl: url }));
  };

  const handleSaveAll = () => { onSaveSchool(school); onSaveOcr(ocr); onClose(); };

  const handleExportLibraryBackup = () => {
    const blob = new Blob([JSON.stringify({ school, papers: savedPapers }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `School_Papers_Backup_${new Date().toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-tabs">
            <button className={`modal-tab ${tab === 'school' ? 'active' : ''}`} onClick={() => setTab('school')}><Building2 size={15} /> School Profile</button>
            <button className={`modal-tab ${tab === 'ocr' ? 'active' : ''}`} onClick={() => setTab('ocr')}><Sparkles size={15} /> Scanner &amp; AI OCR</button>
            <button className={`modal-tab ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}><FolderOpen size={15} /> Saved Papers ({savedPapers.length})</button>
          </div>
          <button className="btn-icon" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="modal-body">
          {tab === 'school' && (
            <div className="form-grid">
              <div className="logo-upload-row">
                <div className="logo-preview">{school.logoDataUrl ? <img src={school.logoDataUrl} alt="Logo" /> : <span>No Logo</span>}</div>
                <div className="logo-actions">
                  <input ref={logoInputRef} type="file" accept="image/*" hidden onChange={(e) => handleLogoUpload(e.target.files)} />
                  <button className="btn btn-secondary btn-sm" onClick={() => logoInputRef.current?.click()}><Upload size={14} /> Upload School Logo</button>
                  {school.logoDataUrl && <button className="btn-link text-danger" onClick={() => setSchool({ ...school, logoDataUrl: '' })}>Remove Logo</button>}
                </div>
              </div>
              <label className="field"><span>School Name</span><input type="text" value={school.schoolName} onChange={(e) => setSchool({ ...school, schoolName: e.target.value })} /></label>
              <label className="field"><span>Affiliation / Motto</span><input type="text" value={school.affiliationOrMotto} onChange={(e) => setSchool({ ...school, affiliationOrMotto: e.target.value })} /></label>
              <label className="field"><span>School Address / Session</span><input type="text" value={school.address} onChange={(e) => setSchool({ ...school, address: e.target.value })} /></label>
              <div className="two-col-fields">
                <label className="field"><span>Footer Left</span><input type="text" value={school.footerLeft} onChange={(e) => setSchool({ ...school, footerLeft: e.target.value })} /></label>
                <label className="field"><span>Footer Right</span><input type="text" value={school.footerRight} onChange={(e) => setSchool({ ...school, footerRight: e.target.value })} /></label>
              </div>
              <div className="two-col-fields">
                <label className="field checkbox-field"><input type="checkbox" checked={school.showWatermark} onChange={(e) => setSchool({ ...school, showWatermark: e.target.checked })} /><span>Show Diagonal Watermark on Print/PDF</span></label>
                <label className="field"><span>Watermark Text</span><input type="text" placeholder="e.g. ST. XAVIER SCHOOL" value={school.watermarkText} onChange={(e) => setSchool({ ...school, watermarkText: e.target.value })} /></label>
              </div>
            </div>
          )}

          {tab === 'ocr' && (
            <div className="form-grid">
              <div className="info-banner"><strong>Tip:</strong> Offline OCR (Tesseract) works free for English/Hindi printed text. For messy cursive handwriting or math tables, <b>Gemini Vision</b> gives near-100% accuracy (free key from Google AI Studio).</div>
              <label className="field"><span>OCR / Scanning Engine</span>
                <select value={ocr.engine} onChange={(e) => setOcr({ ...ocr, engine: e.target.value })}>
                  <option value="tesseract">Offline Free OCR (Tesseract.js — No API Key)</option>
                  <option value="gemini">Google Gemini Vision AI (Best for Handwriting)</option>
                  <option value="openai">OpenAI / Local Ollama Vision API</option>
                </select>
              </label>
              {ocr.engine === 'gemini' && (
                <div className="engine-box">
                  <label className="field"><span>Gemini API Key</span><input type="password" placeholder="AIza..." value={ocr.geminiApiKey} onChange={(e) => setOcr({ ...ocr, geminiApiKey: e.target.value })} /></label>
                  <label className="field"><span>Gemini Model</span>
                    <select value={ocr.geminiModel} onChange={(e) => setOcr({ ...ocr, geminiModel: e.target.value })}>
                      <option value="gemini-2.5-flash">gemini-2.5-flash (Fast &amp; Accurate)</option>
                      <option value="gemini-2.5-pro">gemini-2.5-pro (Complex Math)</option>
                      <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                    </select>
                  </label>
                </div>
              )}
              {ocr.engine === 'openai' && (
                <div className="engine-box">
                  <label className="field"><span>API Base URL</span><input type="text" value={ocr.openaiBaseUrl} onChange={(e) => setOcr({ ...ocr, openaiBaseUrl: e.target.value })} /></label>
                  <div className="two-col-fields">
                    <label className="field"><span>API Key</span><input type="password" placeholder="sk-..." value={ocr.openaiApiKey} onChange={(e) => setOcr({ ...ocr, openaiApiKey: e.target.value })} /></label>
                    <label className="field"><span>Model Name</span><input type="text" value={ocr.openaiModel} onChange={(e) => setOcr({ ...ocr, openaiModel: e.target.value })} /></label>
                  </div>
                </div>
              )}
              <div className="two-col-fields">
                <label className="field checkbox-field"><input type="checkbox" checked={ocr.autoApplySchoolHeader} onChange={(e) => setOcr({ ...ocr, autoApplySchoolHeader: e.target.checked })} /><span>Auto-fill Class/Subject/Marks from scan</span></label>
                <label className="field checkbox-field"><input type="checkbox" checked={ocr.includeAnswerKey} onChange={(e) => setOcr({ ...ocr, includeAnswerKey: e.target.checked })} /><span>Auto-generate Answer Key (AI Vision)</span></label>
              </div>
            </div>
          )}

          {tab === 'library' && (
            <div className="library-section">
              <div className="library-toolbar">
                <button className="btn btn-primary btn-sm" onClick={() => { onCreateBlankPaper(); onClose(); }}>+ New Blank Paper</button>
                <button className="btn btn-secondary btn-sm" onClick={handleExportLibraryBackup}><Download size={14} /> Backup All Papers (.json)</button>
              </div>
              <div className="paper-list">
                {savedPapers.map((p) => (
                  <div key={p.id} className={`paper-list-item ${p.id === activePaperId ? 'active' : ''}`}>
                    <div className="paper-item-info" onClick={() => { onLoadPaper(p.id); onClose(); }}>
                      <div className="paper-item-title">{p.title}</div>
                      <div className="paper-item-meta">Class {p.metadata.className || '-'} • {p.metadata.subject || 'Subject'} • Marks: {p.metadata.maxMarks || '-'} • Updated {new Date(p.updatedAt).toLocaleDateString()}</div>
                    </div>
                    <div className="paper-item-actions">
                      <button className="btn-icon-sm" title="Duplicate" onClick={() => onDuplicatePaper(p.id)}><Copy size={14} /></button>
                      {savedPapers.length > 1 && <button className="btn-icon-sm text-danger" title="Delete" onClick={() => onDeletePaper(p.id)}><Trash2 size={14} /></button>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSaveAll}>Save &amp; Apply</button>
        </div>
      </div>
    </div>
  );
}
