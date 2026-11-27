import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, CheckCircle2,
  ChevronDown, ChevronUp, Eraser, FileSpreadsheet, Italic, List, ListOrdered,
  Omega, Plus, Redo2, ScissorsLineDashed, Strikethrough, Subscript, Superscript,
  Table as TableIcon, Underline, Undo2, AlertTriangle,
} from 'lucide-react';
import { calculateMarksSummary } from '../utils/paperParser.js';

const SYMBOLS = ['±','×','÷','√','π','θ','α','β','°','≤','≥','≠','≈','∆','∑','∫','→','⇌','½','⅓','¼','¾','²','³','₀','₂','₃','₹'];

export function WordEditor({ paper, schoolProfile, onChangePaper, onOpenSchoolSettings }) {
  const editorRef = useRef(null);
  const answerEditorRef = useRef(null);
  const lastBodyHtmlRef = useRef(paper.bodyHtml);
  const lastAnswerHtmlRef = useRef(paper.answerKeyHtml);

  const [activeDocTab, setActiveDocTab] = useState('paper');
  const [showMetaEditor, setShowMetaEditor] = useState(true);
  const [showSymbols, setShowSymbols] = useState(false);

  useEffect(() => {
    const el = editorRef.current;
    if (el && paper.bodyHtml !== lastBodyHtmlRef.current) { el.innerHTML = paper.bodyHtml; lastBodyHtmlRef.current = paper.bodyHtml; }
  }, [paper.bodyHtml, paper.id, activeDocTab]);

  useEffect(() => {
    const el = answerEditorRef.current;
    if (el && paper.answerKeyHtml !== lastAnswerHtmlRef.current) { el.innerHTML = paper.answerKeyHtml; lastAnswerHtmlRef.current = paper.answerKeyHtml; }
  }, [paper.answerKeyHtml, paper.id, activeDocTab]);

  useEffect(() => {
    if (editorRef.current) { editorRef.current.innerHTML = paper.bodyHtml; lastBodyHtmlRef.current = paper.bodyHtml; }
    if (answerEditorRef.current) { answerEditorRef.current.innerHTML = paper.answerKeyHtml; lastAnswerHtmlRef.current = paper.answerKeyHtml; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper.id, activeDocTab]);

  const marksSummary = useMemo(() => calculateMarksSummary(paper.bodyHtml, paper.metadata.maxMarks), [paper.bodyHtml, paper.metadata.maxMarks]);

  const syncCurrentEditorToState = () => {
    if (activeDocTab === 'paper' && editorRef.current) {
      const html = editorRef.current.innerHTML;
      lastBodyHtmlRef.current = html;
      onChangePaper({ bodyHtml: html });
    } else if (activeDocTab === 'answer' && answerEditorRef.current) {
      const html = answerEditorRef.current.innerHTML;
      lastAnswerHtmlRef.current = html;
      onChangePaper({ answerKeyHtml: html });
    }
  };

  const getActiveEl = () => activeDocTab === 'paper' ? editorRef.current : answerEditorRef.current;
  const execCmd = (cmd, value) => { const el = getActiveEl(); if (!el) return; el.focus(); document.execCommand(cmd, false, value); syncCurrentEditorToState(); };

  const insertHtmlAtCursor = (htmlSnippet) => {
    const el = getActiveEl(); if (!el) return; el.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) document.execCommand('insertHTML', false, htmlSnippet);
    else el.insertAdjacentHTML('beforeend', htmlSnippet);
    syncCurrentEditorToState();
  };

  const updateMeta = (patch) => onChangePaper({ metadata: { ...paper.metadata, ...patch } });

  const marginPx = paper.marginPreset === 'narrow' ? '10mm' : paper.marginPreset === 'moderate' ? '15mm' : '20mm';
  const marksMatch = marksSummary.expectedMax !== null && Math.abs(marksSummary.detectedTotal - marksSummary.expectedMax) < 0.01;

  return (
    <section className="word-editor-pane">
      <div className="word-ribbon">
        <div className="ribbon-row">
          <div className="ribbon-group">
            <select className="ribbon-select" value={paper.fontFamily} onChange={(e) => onChangePaper({ fontFamily: e.target.value })}>
              <option value="Times New Roman">Times New Roman</option>
              <option value="Calibri">Calibri</option>
              <option value="Georgia">Georgia</option>
              <option value="Arial">Arial</option>
              <option value="Noto Sans Devanagari">Hindi / Devanagari</option>
            </select>
            <select className="ribbon-select ribbon-select-sm" value={paper.fontSizePt} onChange={(e) => onChangePaper({ fontSizePt: parseFloat(e.target.value) })}>
              {[10,10.5,11,11.5,12,13,14].map(s => <option key={s} value={s}>{s} pt</option>)}
            </select>
            <select className="ribbon-select ribbon-select-sm" value={paper.marginPreset} onChange={(e) => onChangePaper({ marginPreset: e.target.value })}>
              <option value="normal">Margins: Normal</option>
              <option value="moderate">Margins: Moderate</option>
              <option value="narrow">Margins: Narrow</option>
            </select>
          </div>
          <div className="ribbon-divider" />
          <div className="ribbon-group">
            <button className="r-btn" title="Undo" onClick={() => execCmd('undo')}><Undo2 size={14} /></button>
            <button className="r-btn" title="Redo" onClick={() => execCmd('redo')}><Redo2 size={14} /></button>
          </div>
          <div className="ribbon-divider" />
          <div className="ribbon-group">
            <button className="r-btn" title="Bold" onClick={() => execCmd('bold')}><Bold size={14} /></button>
            <button className="r-btn" title="Italic" onClick={() => execCmd('italic')}><Italic size={14} /></button>
            <button className="r-btn" title="Underline" onClick={() => execCmd('underline')}><Underline size={14} /></button>
            <button className="r-btn" title="Strikethrough" onClick={() => execCmd('strikeThrough')}><Strikethrough size={14} /></button>
            <button className="r-btn" title="Superscript (x²)" onClick={() => execCmd('superscript')}><Superscript size={14} /></button>
            <button className="r-btn" title="Subscript (H₂O)" onClick={() => execCmd('subscript')}><Subscript size={14} /></button>
            <button className="r-btn" title="Clear Formatting" onClick={() => execCmd('removeFormat')}><Eraser size={14} /></button>
          </div>
          <div className="ribbon-divider" />
          <div className="ribbon-group">
            <button className="r-btn" title="Align Left" onClick={() => execCmd('justifyLeft')}><AlignLeft size={14} /></button>
            <button className="r-btn" title="Align Center" onClick={() => execCmd('justifyCenter')}><AlignCenter size={14} /></button>
            <button className="r-btn" title="Align Right" onClick={() => execCmd('justifyRight')}><AlignRight size={14} /></button>
            <button className="r-btn" title="Justify" onClick={() => execCmd('justifyFull')}><AlignJustify size={14} /></button>
            <button className="r-btn" title="Bullet List" onClick={() => execCmd('insertUnorderedList')}><List size={14} /></button>
            <button className="r-btn" title="Numbered List" onClick={() => execCmd('insertOrderedList')}><ListOrdered size={14} /></button>
          </div>
          <div className="ribbon-divider" />
          <div className="ribbon-group symbols-anchor">
            <button className={`r-btn r-btn-text ${showSymbols ? 'active' : ''}`} onClick={() => setShowSymbols((v) => !v)}><Omega size={14} /> <span>Symbols</span></button>
            {showSymbols && (
              <div className="symbols-popover" onMouseLeave={() => setShowSymbols(false)}>
                {SYMBOLS.map((sym) => <button key={sym} className="sym-btn" onClick={() => { insertHtmlAtCursor(sym); setShowSymbols(false); }}>{sym}</button>)}
              </div>
            )}
          </div>
        </div>

        <div className="ribbon-row ribbon-row-inserts">
          <span className="ribbon-label">Insert:</span>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<h3 class="paper-section">SECTION — New Section <span class="section-marks">[10 Marks]</span></h3><p></p>`)}><Plus size={12} /> Section</button>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<div class="q-row"><div class="q-text"><b>Q.</b> Write your question here...</div><div class="q-marks">[2]</div></div>`)}><Plus size={12} /> Question + Marks</button>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<div class="q-row"><div class="q-text"><b>Q.</b> Multiple choice question here?</div><div class="q-marks">[1]</div></div><div class="mcq-grid-4"><div class="mcq-opt">(a) Option 1</div><div class="mcq-opt">(b) Option 2</div><div class="mcq-opt">(c) Option 3</div><div class="mcq-opt">(d) Option 4</div></div>`)}><Plus size={12} /> MCQ (4 Options)</button>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<span class="blank-line">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>`)}><Plus size={12} /> Blank Line</button>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<table class="match-table"><thead><tr><th>Column A</th><th>Column B</th></tr></thead><tbody><tr><td>1. Item one</td><td>(a) Match one</td></tr><tr><td>2. Item two</td><td>(b) Match two</td></tr></tbody></table><p></p>`)}><TableIcon size={12} /> Match Table</button>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<table class="data-table"><thead><tr><th>Heading 1</th><th>Heading 2</th><th>Heading 3</th></tr></thead><tbody><tr><td>Value 1</td><td>Value 2</td><td>Value 3</td></tr></tbody></table><p></p>`)}><FileSpreadsheet size={12} /> Data Table</button>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<div class="or-divider">OR</div>`)}>OR / अथवा</button>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<div class="passage-box"><p><b>Read the passage carefully:</b></p><p>Type passage text here...</p></div><p></p>`)}>Passage Box</button>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<div class="diagram-placeholder">[ Space for Diagram / Figure ]</div><p></p>`)}>Diagram Box</button>
          <button className="insert-chip" onClick={() => insertHtmlAtCursor(`<div class="page-break" contenteditable="false">— Page Break —</div><p></p>`)}><ScissorsLineDashed size={12} /> Page Break</button>
        </div>
      </div>

      <div className="editor-subbar">
        <div className="doc-tabs">
          <button className={`doc-tab ${activeDocTab === 'paper' ? 'active' : ''}`} onClick={() => setActiveDocTab('paper')}>Question Paper (A4 Word View)</button>
          <button className={`doc-tab ${activeDocTab === 'answer' ? 'active' : ''}`} onClick={() => setActiveDocTab('answer')}>Answer Key / Marking Scheme</button>
        </div>
        <div className="marks-checker">
          <span className="marks-stat">Q: {marksSummary.questionCount}</span>
          <span className={`marks-pill ${marksSummary.expectedMax === null ? '' : marksMatch ? 'ok' : 'warn'}`} title="Auto-sums marks (excluding OR duplicates)">
            {marksMatch ? <CheckCircle2 size={13} /> : marksSummary.expectedMax !== null ? <AlertTriangle size={13} /> : null}
            <span>Total Marks: <b>{marksSummary.detectedTotal}</b>{marksSummary.expectedMax !== null ? ` / ${marksSummary.expectedMax}` : ''}</span>
          </span>
        </div>
      </div>

      <div className="a4-desk">
        <div className="a4-sheet" style={{ padding: marginPx, fontFamily: `"${paper.fontFamily}", "Noto Sans Devanagari", Georgia, serif`, fontSize: `${paper.fontSizePt}pt` }}>
          {schoolProfile.showWatermark && schoolProfile.watermarkText.trim() && <div className="sheet-watermark">{schoolProfile.watermarkText}</div>}

          {activeDocTab === 'paper' && (
            <>
              <div className="meta-toggle-bar no-select">
                <label className="meta-check"><input type="checkbox" checked={paper.metadata.showSchoolHeader} onChange={(e) => updateMeta({ showSchoolHeader: e.target.checked })} /><span>Show School &amp; Exam Header</span></label>
                <div className="meta-toggle-actions">
                  <button className="btn-link text-xs" onClick={onOpenSchoolSettings}>Edit School Name / Logo</button>
                  {paper.metadata.showSchoolHeader && (
                    <button className="btn-link text-xs" onClick={() => setShowMetaEditor((v) => !v)}>
                      {showMetaEditor ? <><span>Hide Exam Fields</span><ChevronUp size={12} /></> : <><span>Edit Exam Fields</span><ChevronDown size={12} /></>}
                    </button>
                  )}
                </div>
              </div>

              {paper.metadata.showSchoolHeader && showMetaEditor && (
                <div className="exam-meta-editor">
                  <input type="text" placeholder="Exam Title (e.g. HALF YEARLY EXAMINATION)" value={paper.metadata.examTitle} onChange={(e) => updateMeta({ examTitle: e.target.value })} />
                  <div className="meta-mini-grid">
                    <input type="text" placeholder="Class" value={paper.metadata.className} onChange={(e) => updateMeta({ className: e.target.value })} />
                    <input type="text" placeholder="Subject" value={paper.metadata.subject} onChange={(e) => updateMeta({ subject: e.target.value })} />
                    <input type="text" placeholder="Time (e.g. 2 Hours)" value={paper.metadata.timeAllowed} onChange={(e) => updateMeta({ timeAllowed: e.target.value })} />
                    <input type="text" placeholder="Max Marks" value={paper.metadata.maxMarks} onChange={(e) => updateMeta({ maxMarks: e.target.value })} />
                    <input type="date" value={paper.metadata.examDate} onChange={(e) => updateMeta({ examDate: e.target.value })} />
                    <label className="meta-check-inline"><input type="checkbox" checked={paper.metadata.showRollNoBox} onChange={(e) => updateMeta({ showRollNoBox: e.target.checked })} /><span>Roll No. Line</span></label>
                  </div>
                  <textarea rows={2} placeholder="General Instructions (one per line)..." value={paper.metadata.generalInstructions} onChange={(e) => updateMeta({ generalInstructions: e.target.value })} />
                </div>
              )}

              {paper.metadata.showSchoolHeader && (
                <div className="sheet-school-header">
                  <div className="sheet-header-top">
                    {schoolProfile.logoDataUrl && <img src={schoolProfile.logoDataUrl} alt="School Logo" className="sheet-logo" />}
                    <div>
                      <div className="sheet-school-name">{schoolProfile.schoolName}</div>
                      {schoolProfile.affiliationOrMotto && <div className="sheet-school-motto">{schoolProfile.affiliationOrMotto}</div>}
                      {schoolProfile.address && <div className="sheet-school-addr">{schoolProfile.address}</div>}
                    </div>
                  </div>
                  {paper.metadata.examTitle && <div className="sheet-exam-title">{paper.metadata.examTitle}</div>}
                  <div className="sheet-meta-bar">
                    <span><b>Class:</b> {paper.metadata.className || '____'}</span>
                    <span><b>Subject:</b> {paper.metadata.subject || '____'}</span>
                    <span><b>Time:</b> {paper.metadata.timeAllowed || '____'}</span>
                    <span><b>Max. Marks:</b> {paper.metadata.maxMarks || '____'}</span>
                  </div>
                  {paper.metadata.showRollNoBox && (
                    <div className="sheet-roll-bar">
                      <span><b>Student Name:</b> ______________________</span>
                      <span><b>Roll No.:</b> ________ {paper.metadata.examDate && <>&nbsp;<b>Date:</b> {paper.metadata.examDate}</>}</span>
                    </div>
                  )}
                  {paper.metadata.generalInstructions.trim() && (
                    <div className="sheet-instructions">
                      <b>General Instructions:</b>
                      <div>{paper.metadata.generalInstructions.split('\n').filter(Boolean).map((line, i) => <div key={i}>{line}</div>)}</div>
                    </div>
                  )}
                </div>
              )}

              <div ref={editorRef} className="word-editable-surface" contentEditable suppressContentEditableWarning onInput={syncCurrentEditorToState} onBlur={syncCurrentEditorToState} />
            </>
          )}

          {activeDocTab === 'answer' && (
            <>
              <div className="sheet-exam-title">ANSWER KEY / MARKING SCHEME — {paper.metadata.subject || paper.title}</div>
              <div ref={answerEditorRef} className="word-editable-surface" contentEditable suppressContentEditableWarning data-placeholder="Type or generate an answer key here..." onInput={syncCurrentEditorToState} onBlur={syncCurrentEditorToState} />
            </>
          )}

          <div className="sheet-footer-preview">
            <span>{schoolProfile.footerLeft}</span>
            <span>{schoolProfile.footerRight}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
