import { useEffect, useMemo, useRef, useState } from 'react';
import { adapters, sourceForUrl } from './adapters';
import { messages } from './i18n';
import { makeBook, makeChapter, type Book, type Chapter, type Format, type Locale, type SourceId } from './types';
import { decodeText, formatForFile, importContent, type Encoding } from './lib/import';
import { deleteBook, listBooks, saveBook } from './lib/storage';
import { plainText, renderContent } from './lib/content';
import { makeCover } from './lib/cover';
import { epubFilename, generateEpub } from './lib/epub';
import { downloadBlob } from './lib/download';
import { PdfImportError, pdfError, pdfErrorDetail } from './lib/pdf-error';
import PdfImportSettings, { defaultPdfSettings } from './components/PdfImportSettings';
import SourcePicker from './components/SourcePicker';
import KakuyomuImport from './components/KakuyomuImport';
import type { ImportedKakuyomuBook } from './lib/kakuyomu-client';
import { mergeChapters } from './lib/merge-chapters';

function BookIcon() { return <svg width="27" height="29" viewBox="0 0 27 29" fill="none" aria-hidden="true"><path d="M5 2h19v23H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z" stroke="currentColor" strokeWidth="1.8"/><path d="M2 22a3 3 0 0 1 3-3h19M8 2v17M12 7h8M12 11h6" stroke="currentColor" strokeWidth="1.5"/></svg>; }

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => { try { return localStorage.getItem('pocket-locale') === 'en' ? 'en' : 'ja'; } catch { return 'ja'; } });
  const t = messages[locale];
  const [book, setBook] = useState<Book>(() => makeBook(locale));
  const [books, setBooks] = useState<Book[]>([]);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<'editor' | 'library'>('editor');
  const [tab, setTab] = useState<'files' | 'paste' | 'url'>('url');
  const [source, setSource] = useState<SourceId>('kakuyomu');
  const [pdfSettings, setPdfSettings] = useState(defaultPdfSettings);
  const [pdfProgress, setPdfProgress] = useState<{ name: string; done: number; total: number }>();
  const pdfController = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => { pdfController.current?.abort(); }, []);
  const [encoding, setEncoding] = useState<Encoding>('auto');
  const [format, setFormat] = useState<Format>('text');
  const [paste, setPaste] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [activeId, setActiveId] = useState('');
  const [previewTab, setPreviewTab] = useState<'cover' | 'body'>('cover');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [storage, setStorage] = useState<'saved' | 'saving' | 'error'>('saved');
  const [busy, setBusy] = useState<'import' | 'generate' | null>(null);
  const [prepared, setPrepared] = useState<{ blob: Blob; filename: string; signature: string }>();
  const [online, setOnline] = useState(navigator.onLine);
  const fileRef = useRef<HTMLInputElement>(null);
  const bookRef = useRef(book);
  bookRef.current = book;
  const signature = JSON.stringify(book);
  const download = prepared?.signature === signature ? prepared : undefined;
  const active = book.chapters.find(c => c.id === activeId) || book.chapters[0];
  const selected = book.chapters.filter(c => c.selected);
  const preview = useMemo(() => active ? renderContent(active.content, active.format, true).html : '', [active]);
  const charCount = useMemo(() => selected.reduce((sum, c) => sum + Array.from(plainText(renderContent(c.content, c.format, true).html)).length, 0), [book.chapters]);
  const adapter = adapters.find(a => a.id === source)!;

  useEffect(() => {
    let live = true;
    listBooks().then(items => { if (!live) return; setBooks(items); if (items[0]) { setBook(items[0]); setUrlInput(items[0].sourceUrl); try { setSource(sourceForUrl(items[0].sourceUrl).id); } catch { /* Local-only book. */ } } }).catch(() => { if (live) setStorage('error'); }).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    try { localStorage.setItem('pocket-locale', locale); } catch { /* IndexedDB status is shown independently. */ }
  }, [locale]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update); window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  useEffect(() => {
    if (!ready || view !== 'editor' || (!book.title && !book.author && !book.chapters.length && !book.sourceUrl)) return;
    setStorage('saving');
    let live = true;
    const timer = setTimeout(() => { saveBook(book).then(() => { if (live) setStorage('saved'); }).catch(() => { if (live) setStorage('error'); }); }, 400);
    return () => { live = false; clearTimeout(timer); };
  }, [book, ready, view]);
  useEffect(() => {
    if (!ready) return;
    const flush = () => { const current = bookRef.current; if (current.title || current.author || current.chapters.length || current.sourceUrl) void saveBook(current).catch(() => setStorage('error')); };
    const visibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', visibility);
    return () => { window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', visibility); };
  }, [ready]);

  function change(update: Partial<Book>) { setBook(b => ({ ...b, ...update, updatedAt: new Date().toISOString() })); setError(''); setNotice(''); }
  function updateChapter(id: string, update: Partial<Chapter>) { setBook(b => ({ ...b, chapters: b.chapters.map(c => c.id === id ? { ...c, ...update } : c), updatedAt: new Date().toISOString() })); setError(''); }
  async function flush() { if (book.title || book.author || book.chapters.length || book.sourceUrl) { try { await saveBook(book); setStorage('saved'); } catch { setStorage('error'); } } }
  async function showLibrary() { await flush(); try { setBooks(await listBooks()); } catch { setStorage('error'); } setView('library'); }
  async function newBook() { await flush(); setBook(makeBook(locale)); setSource('kakuyomu'); setTab('url'); setActiveId(''); setUrlInput(''); setPrepared(undefined); setError(''); setNotice(''); setView('editor'); }
  function openBook(item: Book) { setBook(item); setUrlInput(item.sourceUrl); try { setSource(sourceForUrl(item.sourceUrl).id); } catch { setSource('kakuyomu'); } setActiveId(''); setView('editor'); setError(''); setNotice(''); }
  async function removeBook(item: Book) {
    if (!window.confirm(t.deleteConfirm)) return;
    try {
      await deleteBook(item.id); const items = await listBooks(); setBooks(items);
      if (item.id === book.id) { setBook(makeBook(locale)); setActiveId(''); setUrlInput(''); }
    } catch { setStorage('error'); }
  }
  function append(results: ReturnType<typeof importContent>[]) {
    const chapters = results.flatMap(r => r.chapters);
    if (!chapters.length) throw new Error('empty-import');
    setBook(b => ({ ...b, title: b.title || results.find(r => r.title)?.title || '', author: b.author || results.find(r => r.author)?.author || '', chapters: [...b.chapters, ...chapters], updatedAt: new Date().toISOString() }));
    setActiveId(chapters[0].id); setPreviewTab('body'); setError(''); setNotice('');
  }
  async function importFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy('import'); setError(''); setNotice('');
    const controller = new AbortController(); pdfController.current = controller;
    let pdfPages = 0; let pdfSkipped = 0;
    try {
      const all = Array.from(files);
      if (all.some(f => f.size > 15 * 1024 * 1024) || all.reduce((n, f) => n + f.size, 0) > 40 * 1024 * 1024) throw new Error('oversized');
      const results = [];
      for (const [index, file] of all.entries()) {
        if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        let result: ReturnType<typeof importContent>;
        if (/\.pdf$/i.test(file.name)) {
          setPdfProgress({ name: file.name, done: 0, total: 0 });
          const { importPdf } = await import('./lib/pdf').catch(error => { throw pdfError(error, 'import-module'); });
          const imported = await importPdf(await file.arrayBuffer(), file.name.replace(/\.[^.]+$/, ''), source, {
            direction: pdfSettings.direction, startPage: Number(pdfSettings.start), endPage: pdfSettings.end.trim() ? Number(pdfSettings.end) : undefined,
            removeMargins: pdfSettings.removeMargins, signal: controller.signal,
            onProgress: (done, total) => setPdfProgress({ name: file.name, done, total }),
          });
          pdfPages += imported.pdf.importedPages; pdfSkipped += imported.pdf.skippedPages; result = imported;
        } else {
          const fileFormat = formatForFile(file.name);
          const content = decodeText(await file.arrayBuffer(), encoding);
          result = importContent(content, fileFormat, file.name.replace(/\.[^.]+$/, ''), source);
        }
        if (!result.title && index === 0) result.title = file.name.replace(/\.[^.]+$/, '');
        results.push(result);
      }
      if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      append(results);
      if (pdfPages) setNotice(`${pdfPages} ${t.pdfImported} ${pdfSkipped ? `${pdfSkipped} ${t.pdfSkipped} ` : ''}${t.pdfReview}`);
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      const errors: Record<string, string> = { oversized: t.oversized, 'pdf-no-text': t.pdfNoText, 'pdf-password': t.pdfPassword, 'pdf-copy-restricted': t.pdfRestricted, 'pdf-page-range': t.pdfPageRange, 'pdf-invalid': t.pdfInvalid, 'pdf-too-large': t.pdfTooLarge, 'pdf-local-restart': t.pdfLocalRestart, 'pdf-local-engine-missing': t.pdfLocalMissing, 'pdf-local-busy': t.pdfLocalBusy };
      if (controller.signal.aborted) setNotice(t.pdfCancelled);
      else setError(e instanceof PdfImportError ? `${t.pdfFailed} ${pdfErrorDetail(e)}` : errors[code] || t.importFailed);
    }
    finally { setBusy(null); setPdfProgress(undefined); pdfController.current = undefined; if (fileRef.current) fileRef.current.value = ''; }
  }
  function importPaste() {
    try { if (!paste.trim()) throw new Error('empty-import'); append([importContent(paste, format, `${t.chapters} ${book.chapters.length + 1}`, source)]); setPaste(''); }
    catch { setError(t.emptyImport); }
  }
  async function handleKakuyomuImport(result: ImportedKakuyomuBook) {
    const current = bookRef.current;
    const anotherWork = current.chapters.length > 0 && current.sourceUrl !== result.sourceUrl;
    if (anotherWork) {
      try { await saveBook(current); } catch { setStorage('error'); throw new Error('local-save-failed'); }
    }
    const base = anotherWork ? makeBook('ja') : current;
    setBook({ ...base, title: result.title, author: result.author, language: 'ja', sourceUrl: result.sourceUrl,
      chapters: mergeChapters(base.chapters, result.chapters), updatedAt: new Date().toISOString() });
    setActiveId(result.chapters[0]?.id || ''); setUrlInput(result.sourceUrl); setPreviewTab('body');
    setNotice(locale === 'ja' ? `${result.chapters.length}章を取り込みました。` : `Imported ${result.chapters.length} chapters.`);
    setError('');
  }
  function checkUrl() {
    try { const found = sourceForUrl(urlInput.trim()); setSource(found.id); change({ sourceUrl: new URL(urlInput.trim()).href }); setNotice(t.sourceSaved); }
    catch { setError(t.invalidUrl); }
  }
  function move(index: number, amount: number) { const chapters = [...book.chapters]; [chapters[index], chapters[index + amount]] = [chapters[index + amount], chapters[index]]; change({ chapters }); }
  function sample() {
    const result = importContent(t.sampleContent, 'markdown', t.sampleTitle, 'local');
    change({ title: book.title || t.sampleTitle, author: book.author || t.sampleAuthor, chapters: [...book.chapters, ...result.chapters] });
    setActiveId(result.chapters[0]?.id || ''); setPreviewTab('body');
  }
  async function generate() {
    setError(''); setNotice(''); setBusy('generate');
    try {
      if (!book.title.trim()) throw new Error('missing-title');
      if (!selected.length) throw new Error('no-chapters');
      const cover = await makeCover(book.title, book.author);
      const data = await generateEpub(book, cover);
      setPrepared({ blob: new Blob([data], { type: 'application/epub+zip' }), filename: epubFilename(book.title), signature });
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setError(code === 'missing-title' ? t.missingTitle : code === 'no-chapters' ? t.noSelection : code === 'empty-chapter' ? t.emptyChapter : t.generateFailed);
    } finally { setBusy(null); }
  }
  async function share() {
    if (!download) return;
    const file = new File([download.blob], download.filename, { type: 'application/epub+zip' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else downloadBlob(download.blob, download.filename);
    } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) downloadBlob(download.blob, download.filename); }
  }

  return <>
    <header className="header"><div className="brand"><BookIcon/><div><a href="#" onClick={e => { e.preventDefault(); setView('editor'); }}>Pocket Library<span className="version">BETA</span></a><p>{t.tagline}</p></div></div><div className="header-actions">{!online && <span className="offline">{t.offline}</span>}<button className="language-button" onClick={() => setLocale(locale === 'ja' ? 'en' : 'ja')} aria-label={locale === 'ja' ? 'Switch to English' : '日本語に切り替え'}>{locale === 'ja' ? 'EN' : '日本語'}</button></div></header>
    <nav className="main-nav" aria-label={locale === 'ja' ? 'メイン' : 'Main'}><button className={view === 'editor' ? 'active' : ''} onClick={() => setView('editor')}>{t.create}</button><button className={view === 'library' ? 'active' : ''} onClick={() => void showLibrary()}>{t.library}</button><span className={`save-status ${storage}`} role="status">{storage === 'error' ? t.storageError : storage === 'saving' ? t.saving : t.saved}</span></nav>
    <main>
      {view === 'library' ? <section className="library-view"><div className="section-heading"><div><span className="eyebrow">YOUR OWN COLLECTION</span><h1>{t.library}</h1></div><button className="primary" onClick={() => void newBook()}>＋ {t.newBook}</button></div><p className="muted library-note">{t.storageNote}</p>{!books.length ? <div className="empty-library"><BookIcon/><h2>{t.noBooks}</h2><button onClick={() => void newBook()}>{t.newBook} →</button></div> : <div className="book-grid">{books.map(item => <article className="library-book" key={item.id}><button className="mini-cover" onClick={() => openBook(item)} aria-label={`${t.open}: ${item.title || t.untitled}`}><span>POCKET LIBRARY</span><strong>{item.title || t.untitled}</strong><small>{item.author || t.unknownAuthor}</small></button><h2>{item.title || t.untitled}</h2><p>{item.chapters.length} {t.chapters} · {new Date(item.updatedAt).toLocaleDateString(locale)}</p><div><button onClick={() => openBook(item)}>{t.open} ↗</button><button className="text-button muted" onClick={() => void removeBook(item)}>{t.remove}</button></div></article>)}</div>}</section> : <>
        <div className="workspace-heading"><div><span className="eyebrow">A LITTLE SPACE FOR BIG STORIES</span><h1>{t.intro}</h1><p>{t.introSub}</p></div><button className="text-button" disabled={!ready || !!busy} onClick={() => void newBook()}>＋ {t.newBook}</button></div>
        <div className="workspace"><div className="editor-column">
          <section className="panel import-panel" aria-labelledby="import-heading"><h2 id="import-heading" className="step-title">{t.step1}</h2><SourcePicker locale={locale} source={source} onSelect={value => { setSource(value); setTab(value === 'narou' ? 'files' : 'url'); }}/><div className="tabs" role="tablist" aria-label={t.step1}>{(['files', 'paste', 'url'] as const).map(value => <button key={value} id={`tab-${value}`} role="tab" aria-selected={tab === value} aria-controls={`panel-${value}`} className={tab === value ? 'active' : ''} onClick={() => setTab(value)}>{t[value]}</button>)}</div>
            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === 'files' && <><input ref={fileRef} id="file-input" type="file" accept=".pdf,application/pdf,.txt,.html,.htm,.xhtml,.md,.markdown,text/plain,text/html,text/markdown" multiple onChange={e => void importFiles(e.target.files)} disabled={!ready || !!busy} className="visually-hidden"/><button className="file-drop" disabled={!ready || !!busy} onClick={() => fileRef.current?.click()}><span className="upload-icon" aria-hidden="true">↥</span><strong>{busy === 'import' ? t.importing : t.fileLabel}</strong><span>{t.fileHint}</span></button><p className="hint">{t.fileLimits}</p><div className="field-row"><label>{t.source}<select value={source} onChange={e => setSource(e.target.value as SourceId)}>{adapters.map(a => <option key={a.id} value={a.id}>{a.id === 'local' ? t.files : a.name}</option>)}</select></label><label>{t.encoding}<select value={encoding} onChange={e => setEncoding(e.target.value as Encoding)}><option value="auto">{t.auto}</option><option value="utf-8">UTF-8</option><option value="shift_jis">Shift_JIS</option><option value="utf-16le">UTF-16 LE</option><option value="utf-16be">UTF-16 BE</option><option value="windows-1252">Windows-1252</option></select></label></div><PdfImportSettings locale={locale} value={pdfSettings} onChange={setPdfSettings} disabled={!!busy}/>{pdfProgress && <div className="import-progress" role="status"><span>{pdfProgress.name} · {pdfProgress.done} / {pdfProgress.total || '…'} {t.pdfPages}</span><progress aria-label={t.importing} max={pdfProgress.total || 1} value={pdfProgress.done}/><button className="text-button" onClick={() => pdfController.current?.abort()}>{t.pdfCancel}</button></div>}</>}
            {tab === 'paste' && <><div className="field-row"><label>{t.format}<select value={format} onChange={e => setFormat(e.target.value as Format)}>{(['text', 'html', 'markdown'] as const).map(f => <option key={f} value={f}>{t[f]}</option>)}</select></label><label>{t.source}<select value={source} onChange={e => setSource(e.target.value as SourceId)}>{adapters.map(a => <option key={a.id} value={a.id}>{a.id === 'local' ? t.files : a.name}</option>)}</select></label></div><label className="paste-label">{t.pasteLabel}<textarea value={paste} onChange={e => setPaste(e.target.value)} placeholder={t.pastePlaceholder} rows={7}/></label><button className="secondary full" disabled={!ready || !!busy || !paste.trim()} onClick={importPaste}>{t.import} ＋</button></>}
            {tab === 'url' && source === 'kakuyomu' && <KakuyomuImport locale={locale} url={urlInput} onUrlChange={value => { setUrlInput(value); try { const found = sourceForUrl(value); if (found.id !== 'kakuyomu') setSource(found.id); } catch { /* Keep editing partial URLs. */ } }} onImport={handleKakuyomuImport} disabled={!ready || !!busy}/>}
            {tab === 'url' && source !== 'kakuyomu' && <><form onSubmit={e => { e.preventDefault(); checkUrl(); }}><label>{t.urlLabel}<input type="url" value={urlInput} onChange={e => setUrlInput(e.target.value)} placeholder="https://…" inputMode="url" autoCapitalize="none" autoCorrect="off"/></label><button className="secondary full" type="submit">{locale === 'ja' ? '対応方法を確認・出典を保存' : 'Check source & save URL'} →</button></form><p className="hint">{t.urlHint}</p></>}
            </div>
            {source !== 'local' && source !== 'kakuyomu' && <div className="source-info"><strong>{adapter.name}</strong><p>{adapter.guidance[locale]}</p>{source === 'narou' && <div className="source-methods"><button onClick={() => setTab('files')}>{locale === 'ja' ? '保存したファイルを取り込む' : 'Import a saved file'}</button><button onClick={() => setTab('paste')}>{locale === 'ja' ? '本文を貼り付ける' : 'Paste authorized text'}</button></div>}{adapter.policyUrl && <a href={adapter.policyUrl} target="_blank" rel="noreferrer">{t.sourcePolicy} ↗</a>}</div>}
            <div className="import-footer"><span>{t.sourceDisclaimer}</span>{!book.chapters.length && <button className="text-button" disabled={!ready} onClick={sample}>{t.sample} ↗</button>}</div>
          </section>
          <section className="panel" aria-labelledby="edit-heading"><h2 id="edit-heading" className="step-title">{t.step2}</h2><div className="field-row metadata"><label>{t.title}<input value={book.title} onChange={e => change({ title: e.target.value })} placeholder={t.titlePlaceholder} maxLength={300} disabled={!ready}/></label><label>{t.author}<input value={book.author} onChange={e => change({ author: e.target.value })} placeholder={t.authorPlaceholder} maxLength={300} disabled={!ready}/></label></div>
            <div className="chapter-heading"><h3>{t.chapters}<span className="count">{book.chapters.length.toString().padStart(2, '0')}</span></h3><button className="text-button" disabled={!ready || !!busy} onClick={() => { const c = makeChapter(`${t.chapters} ${book.chapters.length + 1}`); change({ chapters: [...book.chapters, c] }); setActiveId(c.id); }}>＋ {t.addChapter}</button></div>
            {!book.chapters.length ? <p className="empty-chapters">{t.emptyChapters}</p> : <><div className="selection-actions"><button className="text-button" onClick={() => change({ chapters: book.chapters.map(c => ({ ...c, selected: true })) })}>{t.selectAll}</button><span>/</span><button className="text-button" onClick={() => change({ chapters: book.chapters.map(c => ({ ...c, selected: false })) })}>{t.deselectAll}</button></div><ol className="chapter-list">{book.chapters.map((c, i) => <li key={c.id} className={active?.id === c.id ? 'current' : ''}><input type="checkbox" checked={c.selected} aria-label={`${t.select}: ${c.title}`} onChange={e => updateChapter(c.id, { selected: e.target.checked })}/><span className="chapter-number">{(i + 1).toString().padStart(2, '0')}</span><button className="chapter-name" onClick={() => { setActiveId(c.id); setPreviewTab('body'); }}>{c.title || `${t.chapters} ${i + 1}`}</button><div className="reorder"><button disabled={i === 0} aria-label={`${t.moveUp}: ${c.title}`} onClick={() => move(i, -1)}>↑</button><button disabled={i === book.chapters.length - 1} aria-label={`${t.moveDown}: ${c.title}`} onClick={() => move(i, 1)}>↓</button><button aria-label={`${t.remove}: ${c.title}`} onClick={() => change({ chapters: book.chapters.filter(ch => ch.id !== c.id) })}>×</button></div></li>)}</ol><p className="hint">{t.chapterHelp}</p></>}
            {active && <details className="chapter-editor" key={active.id} open><summary>{t.editing} · {active.title || t.chapterTitle}</summary><label>{t.chapterTitle}<input value={active.title} onChange={e => updateChapter(active.id, { title: e.target.value })} maxLength={300}/></label><label>{t.format}<select value={active.format} onChange={e => updateChapter(active.id, { format: e.target.value as Format })}>{(['text', 'html', 'markdown'] as const).map(f => <option key={f} value={f}>{t[f]}</option>)}</select></label><label>{t.chapterBody}<textarea value={active.content} onChange={e => updateChapter(active.id, { content: e.target.value })} rows={8} spellCheck={false}/></label></details>}
          </section>
          <section className="panel settings-panel" aria-labelledby="settings-heading"><h2 id="settings-heading" className="step-title">{t.step3}</h2><div className="field-row"><label>{t.writing}<select value={book.direction} onChange={e => change({ direction: e.target.value as Book['direction'] })}><option value="vertical">{t.vertical}</option><option value="horizontal">{t.horizontal}</option></select></label><label>{t.language}<select value={book.language} onChange={e => change({ language: e.target.value as Locale })}><option value="ja">日本語</option><option value="en">English</option></select></label></div><label className="checkbox-label"><input type="checkbox" checked={book.excludeImages} onChange={e => change({ excludeImages: e.target.checked })}/>{t.excludeImages}</label><p className="hint">{t.imageHelp}</p><div className="format-tags"><span>EPUB 3</span><span>{locale === 'ja' ? 'ルビ対応' : 'Ruby text'}</span><span>{locale === 'ja' ? 'モノクロ表紙' : 'B&W cover'}</span><span>DRM FREE</span></div></section>
        </div><aside className="preview-column"><div className="preview-sticky"><div className="preview-heading"><h2>{t.preview}</h2><span>XTEINK X3</span></div><div className="preview-switch"><button className={previewTab === 'cover' ? 'active' : ''} onClick={() => setPreviewTab('cover')}>{t.cover}</button><button className={previewTab === 'body' ? 'active' : ''} onClick={() => setPreviewTab('body')}>{t.body}</button></div><div className="device-preview">{previewTab === 'cover' ? <div className="cover-preview"><span>POCKET LIBRARY</span><div className="cover-rule"/><h2>{book.title || t.untitled}</h2><p>{book.author || t.unknownAuthor}</p><small>A LITTLE SPACE FOR BIG STORIES</small></div> : <div className={`body-preview ${book.direction}`}>{active ? <article><h2>{active.title}</h2><div dangerouslySetInnerHTML={{ __html: preview }}/></article> : <p>{t.previewEmpty}</p>}</div>}</div><p className="hint preview-disclaimer">{t.previewHelp}</p><div className="book-stats"><div><strong>{selected.length.toString().padStart(2, '0')}</strong><span>{t.selectedCount}</span></div><div><strong>{charCount.toLocaleString(locale)}</strong><span>{t.characters}</span></div></div><p className="local-note"><span aria-hidden="true">◉</span> {t.localNote}</p></div></aside></div>
        <section className="export-section" aria-live="polite">{download && <div className="download-card"><div><span className="eyebrow">READY TO READ</span><h2>{t.ready}</h2><p>{download.filename} · {(download.blob.size / 1024).toFixed(1)} KB</p></div><div className="download-actions"><button className="primary" onClick={() => downloadBlob(download.blob, download.filename)}>{t.download} ↓</button><button className="secondary" onClick={() => void share()}>{t.share}</button></div><p className="hint">{t.downloadHelp}</p></div>}</section>
      </>}
      {error && <p className="message error-message" role="alert"><span>{error}</span><button aria-label={locale === 'ja' ? '閉じる' : 'Dismiss'} onClick={() => setError('')}>×</button></p>}{notice && <p className="message" role="status">{notice}</p>}
      <footer><span>Pocket Library <small>v0.2</small></span><p>{t.installHint}</p><p>{t.storageNote}</p></footer>
    </main>
    {view === 'editor' && <div className="export-bar"><div><strong>{book.title || t.untitled}</strong><span>{selected.length} {t.selectedCount} · EPUB 3</span></div><button className="primary" onClick={() => download ? downloadBlob(download.blob, download.filename) : void generate()} disabled={!ready || !!busy || !book.chapters.length}>{busy === 'generate' ? t.generating : download ? `${t.download} ↓` : `${t.generate} →`}</button></div>}
  </>;
}
