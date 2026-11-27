import React, { useRef, useState } from 'react';
import {
  Camera, Check, ClipboardPaste, Crop, FilePlus2, FileText,
  ImagePlus, Loader2, RotateCcw, RotateCw, ScanLine, Settings,
  Sparkles, Trash2, ZoomIn, ZoomOut, ArrowLeft, ArrowRight,
} from 'lucide-react';
import { generateSampleRoughPaperImage, processScannedImage, readFileAsDataUrl } from '../utils/imageProcessor.js';

export function ScannerPanel({
  pages, activePageId, ocrSettings, isScanning, scanStatusText,
  onSelectPage, onAddPages, onUpdatePage, onDeletePage, onMovePage,
  onScanPages, onConvertRawText, onUpdateOcrSettings, onOpenSettings,
}) {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const imgContainerRef = useRef(null);

  const [zoom, setZoom] = useState(1);
  const [isCropping, setIsCropping] = useState(false);
  const [cropStart, setCropStart] = useState(null);
  const [draftCrop, setDraftCrop] = useState(null);
  const [showTextPasteDrawer, setShowTextPasteDrawer] = useState(false);
  const [rawPasteText, setRawPasteText] = useState('');
  const [scanMode, setScanMode] = useState('replace');

  const activePage = pages.find((p) => p.id === activePageId) || pages[0] || null;

  const createPageFromDataUrl = async (name, dataUrl) => {
    const processed = await processScannedImage(dataUrl, { rotation: 0, straightenDeg: 0, filterMode: 'original', contrast: 0, brightness: 0, cropRect: null });
    return { id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name, originalDataUrl: dataUrl, processedDataUrl: processed, rotation: 0, straightenDeg: 0, filterMode: 'original', contrast: 0, brightness: 0, cropRect: null, status: 'pending' };
  };

  const handleFilesSelected = async (files) => {
    if (!files || files.length === 0) return;
    const added = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const url = await readFileAsDataUrl(file);
      added.push(await createPageFromDataUrl(file.name, url));
    }
    if (added.length > 0) onAddPages(added);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const items = await navigator.clipboard.read();
      const added = [];
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          const file = new File([blob], `Clipboard_${added.length + 1}.png`, { type: imgType });
          const url = await readFileAsDataUrl(file);
          added.push(await createPageFromDataUrl(file.name, url));
        }
      }
      if (added.length > 0) { onAddPages(added); }
      else {
        const txt = await navigator.clipboard.readText();
        if (txt.trim()) { setRawPasteText(txt); setShowTextPasteDrawer(true); }
        else alert('No image or text found in clipboard.');
      }
    } catch { alert('Tip: Press Ctrl+V anywhere in the app to paste an image!'); }
  };

  const applyImageEdits = async (page, patch) => {
    const updated = { ...page, ...patch };
    const processed = await processScannedImage(updated.originalDataUrl, { rotation: updated.rotation, straightenDeg: updated.straightenDeg, filterMode: updated.filterMode, contrast: updated.contrast, brightness: updated.brightness, cropRect: updated.cropRect });
    onUpdatePage(page.id, { ...patch, processedDataUrl: processed });
  };

  const handleLoadSample = async (variant) => {
    const dataUrl = generateSampleRoughPaperImage(variant);
    const label = variant === 'science' ? 'Sample_Science_Rough.png' : 'Sample_Maths_Rough.png';
    const pg = await createPageFromDataUrl(label, dataUrl);
    onAddPages([pg]);
  };

  const handleCropPointerDown = (e) => {
    if (!isCropping || !imgContainerRef.current) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const rect = imgContainerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setCropStart({ x, y });
    setDraftCrop({ x, y, width: 0, height: 0 });
  };

  const handleCropPointerMove = (e) => {
    if (!isCropping || !cropStart || !imgContainerRef.current) return;
    const rect = imgContainerRef.current.getBoundingClientRect();
    const cx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const cy = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setDraftCrop({ x: Math.min(cropStart.x, cx), y: Math.min(cropStart.y, cy), width: Math.abs(cx - cropStart.x), height: Math.abs(cy - cropStart.y) });
  };

  const handleCropPointerUp = async () => {
    if (!isCropping || !cropStart) return;
    setCropStart(null);
    if (draftCrop && draftCrop.width > 0.05 && draftCrop.height > 0.05 && activePage) await applyImageEdits(activePage, { cropRect: draftCrop });
    setDraftCrop(null);
    setIsCropping(false);
  };

  const engineLabel = ocrSettings.engine === 'gemini' ? `Gemini Vision (${ocrSettings.geminiModel})` : ocrSettings.engine === 'openai' ? `Vision AI (${ocrSettings.openaiModel})` : 'Offline OCR (Tesseract)';

  return (
    <aside className="scanner-panel">
      <div className="panel-header">
        <div className="panel-title-row"><ScanLine size={18} className="text-accent" /><h2>Rough Paper Scanner</h2></div>
        <button className="btn-icon" title="Scanner & AI OCR Settings" onClick={() => onOpenSettings('ocr')}><Settings size={16} /></button>
      </div>

      <div className="upload-strip">
        <input ref={fileInputRef} type="file" accept="image/*" multiple hidden onChange={(e) => { handleFilesSelected(e.target.files); e.target.value = ''; }} />
        <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { handleFilesSelected(e.target.files); e.target.value = ''; }} />
        <button className="btn btn-primary-soft" onClick={() => fileInputRef.current?.click()}><ImagePlus size={15} /> Upload Photo(s)</button>
        <button className="btn btn-secondary" onClick={() => cameraInputRef.current?.click()}><Camera size={15} /> Camera</button>
        <button className="btn btn-secondary" onClick={handlePasteFromClipboard}><ClipboardPaste size={15} /> Paste</button>
        <button className="btn btn-secondary" onClick={() => setShowTextPasteDrawer((v) => !v)}><FileText size={15} /> Raw Text</button>
      </div>

      {showTextPasteDrawer && (
        <div className="raw-text-drawer">
          <div className="drawer-header"><span>Paste Rough Questions (WhatsApp / Notepad)</span><button className="btn-link" onClick={() => setShowTextPasteDrawer(false)}>Close</button></div>
          <textarea rows={5} value={rawPasteText} onChange={(e) => setRawPasteText(e.target.value)} placeholder={`Example:\nSection A\nQ1. Which gas is released in photosynthesis? [1]\n(a) O2 (b) CO2 (c) N2 (d) H2`} />
          <div className="drawer-actions">
            <button className="btn btn-primary btn-sm" disabled={!rawPasteText.trim()} onClick={() => { onConvertRawText(rawPasteText, scanMode); setShowTextPasteDrawer(false); }}>
              <Sparkles size={14} /> Format into Word Paper
            </button>
          </div>
        </div>
      )}

      {pages.length > 0 && (
        <div className="page-thumbs-bar">
          {pages.map((pg, idx) => (
            <div key={pg.id} className={`page-thumb ${activePage?.id === pg.id ? 'active' : ''}`} onClick={() => onSelectPage(pg.id)}>
              <img src={pg.processedDataUrl} alt={pg.name} />
              <span className="thumb-badge">P{idx + 1}</span>
              {pg.status === 'done' && <span className="thumb-done" title="Scanned"><Check size={10} /></span>}
              <div className="thumb-actions" onClick={(e) => e.stopPropagation()}>
                {idx > 0 && <button title="Move Left" onClick={() => onMovePage(pg.id, -1)}><ArrowLeft size={10} /></button>}
                {idx < pages.length - 1 && <button title="Move Right" onClick={() => onMovePage(pg.id, 1)}><ArrowRight size={10} /></button>}
                <button title="Remove Page" onClick={() => onDeletePage(pg.id)}><Trash2 size={10} /></button>
              </div>
            </div>
          ))}
          <button className="add-more-thumb" onClick={() => fileInputRef.current?.click()}><FilePlus2 size={18} /><span>Add Page</span></button>
        </div>
      )}

      <div className="scanner-stage" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); handleFilesSelected(e.dataTransfer.files); }}>
        {!activePage ? (
          <div className="empty-scanner">
            <ScanLine size={42} className="empty-icon" />
            <h3>Drop Rough Paper Photo Here</h3>
            <p>Upload a photo of your teacher's handwritten question paper, or press <b>Ctrl+V</b> to paste.</p>
            <div className="sample-row">
              <span>Try sample rough paper:</span>
              <div className="sample-btns">
                <button className="btn btn-secondary btn-sm" onClick={() => handleLoadSample('science')}>Science Rough Paper</button>
                <button className="btn btn-secondary btn-sm" onClick={() => handleLoadSample('math-hindi')}>Maths Paper</button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="prep-toolbar">
              <div className="filter-pills">
                {[['original','Original'],['magic-bw','Magic Scan'],['sharpen','Sharpen'],['brighten','Brighten']].map(([mode, label]) => (
                  <button key={mode} className={`pill-btn ${activePage.filterMode === mode ? 'active' : ''}`} onClick={() => applyImageEdits(activePage, { filterMode: mode })}>{label}</button>
                ))}
              </div>
              <div className="prep-icon-tools">
                <button className="btn-icon-sm" title="Rotate Left 90°" onClick={() => applyImageEdits(activePage, { rotation: (activePage.rotation + 270) % 360 })}><RotateCcw size={14} /></button>
                <button className="btn-icon-sm" title="Rotate Right 90°" onClick={() => applyImageEdits(activePage, { rotation: (activePage.rotation + 90) % 360 })}><RotateCw size={14} /></button>
                <button className={`btn-icon-sm ${isCropping ? 'active-tool' : ''}`} title="Drag on image to crop" onClick={() => { setIsCropping((v) => !v); setDraftCrop(null); }}><Crop size={14} /></button>
                {activePage.cropRect && <button className="btn-link text-xs" onClick={() => applyImageEdits(activePage, { cropRect: null })}>Reset Crop</button>}
                <button className="btn-icon-sm" title="Zoom Out" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.2).toFixed(2)))}><ZoomOut size={14} /></button>
                <span className="zoom-readout">{Math.round(zoom * 100)}%</span>
                <button className="btn-icon-sm" title="Zoom In" onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(2)))}><ZoomIn size={14} /></button>
              </div>
            </div>

            <div className="sliders-row">
              <label><span>Tilt: {activePage.straightenDeg}°</span><input type="range" min={-15} max={15} step={0.5} value={activePage.straightenDeg} onChange={(e) => applyImageEdits(activePage, { straightenDeg: parseFloat(e.target.value) })} /></label>
              <label><span>Contrast: {activePage.contrast}</span><input type="range" min={-30} max={80} step={5} value={activePage.contrast} onChange={(e) => applyImageEdits(activePage, { contrast: parseInt(e.target.value, 10) })} /></label>
            </div>

            {isCropping && <div className="crop-hint">Drag a rectangle over the questions to crop.</div>}

            <div className="image-viewport">
              <div ref={imgContainerRef} className={`image-wrap ${isCropping ? 'cropping' : ''}`} style={{ width: `${zoom * 100}%` }} onPointerDown={handleCropPointerDown} onPointerMove={handleCropPointerMove} onPointerUp={handleCropPointerUp} onPointerCancel={handleCropPointerUp}>
                <img src={activePage.processedDataUrl} alt={activePage.name} draggable={false} />
                {draftCrop && <div className="crop-selection-box" style={{ left: `${draftCrop.x * 100}%`, top: `${draftCrop.y * 100}%`, width: `${draftCrop.width * 100}%`, height: `${draftCrop.height * 100}%` }} />}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="scanner-footer">
        <div className="ocr-meta-row">
          <button className="engine-pill" onClick={() => onOpenSettings('ocr')}><Sparkles size={13} /><span>{engineLabel}</span></button>
          <select className="compact-select" value={ocrSettings.language} onChange={(e) => onUpdateOcrSettings({ language: e.target.value })} title="Paper Language">
            <option value="eng">English</option>
            <option value="hin">Hindi (हिंदी)</option>
            <option value="eng+hin">English + Hindi</option>
          </select>
          <select className="compact-select" value={scanMode} onChange={(e) => setScanMode(e.target.value)}>
            <option value="replace">Replace Paper</option>
            <option value="append">Append to Paper</option>
          </select>
        </div>
        <button className="btn btn-primary btn-scan-cta" disabled={pages.length === 0 || isScanning} onClick={() => onScanPages(scanMode)}>
          {isScanning ? <><Loader2 size={16} className="spin" /><span>{scanStatusText || 'Scanning...'}</span></> : <><ScanLine size={16} /><span>Scan {pages.length > 1 ? `All ${pages.length} Pages` : 'Page'} → Word Document</span></>}
        </button>
      </div>
    </aside>
  );
}
