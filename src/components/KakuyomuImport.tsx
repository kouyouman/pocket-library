import { useEffect, useRef, useState } from 'react';
import type { Locale } from '../types';
import type { KakuyomuWork } from '../adapters/kakuyomu-parser';
import { apiBase } from '../lib/kakuyomu-url';
import { KakuyomuRequestError, importKakuyomuEpisodes, loadKakuyomuWork, type ImportProgress, type ImportedKakuyomuBook } from '../lib/kakuyomu-client';
import { episodeCache } from '../lib/storage';

const localReader = location.hostname === '127.0.0.1' && location.port === '8787';

const words = {
  ja: {
    url: 'カクヨムの作品URL', load: '作品・話一覧を取得', loading: '話一覧を取得中…',
    connection: '取得機能の接続設定', api: '取得APIのURL', save: '接続先を保存', setup: '取得機能の接続先を設定すると、URLから取り込めます。',
    all: 'すべて選択', none: '選択を解除', episodes: '話', chosen: '話を選択',
    import: '選んだ話を本棚に取り込む', importing: '本文を取得中…', cancel: '中止', cancelled: '中止しました。取得済みの話は再開時に再利用します。',
    refresh: '取得済みの話も再取得する', cache: '取得済みの本文は7日間、この端末に保存します。本文画像は取り込みません。', cached: '保存済み',
    vertical: '縦書き・ルビ対応のEPUBにできます。本文はこの端末でEPUB化します。',
    connectionSaved: '接続先を保存しました。',
  },
  en: {
    url: 'Kakuyomu work URL', load: 'Load work & episodes', loading: 'Loading episodes…',
    connection: 'Retrieval connection', api: 'Retrieval API URL', save: 'Save connection', setup: 'Set a retrieval connection to import from a URL.',
    all: 'Select all', none: 'Deselect all', episodes: 'episodes', chosen: 'selected',
    import: 'Import selected episodes', importing: 'Fetching text…', cancel: 'Cancel', cancelled: 'Cancelled. Cached episodes will be reused when you resume.',
    refresh: 'Fetch cached episodes again', cache: 'Text is cached on this device for 7 days. Body images are excluded.', cached: 'cached',
    vertical: 'Create a vertical EPUB with ruby text. EPUB conversion runs on your device.',
    connectionSaved: 'Connection saved.',
  },
};

function errorText(error: unknown, locale: Locale): string {
  const code = error instanceof Error ? error.message : '';
  const ja: Record<string, string> = {
    'api-connection-failed': '取得APIに接続できません。下の接続設定のURLと、CloudflareのALLOWED_ORIGINSを確認してください。',
    'source-unavailable': '取得APIには接続できましたが、カクヨムからページを取得できませんでした。',
    'invalid-api-response': '取得APIから想定外の応答が返りました。接続先のURLを確認してください。',
    'invalid-content-type': 'カクヨムから本文ページ以外の応答が返りました。',
    'book-too-large': '本文が大きいため、取り込む話の範囲を分けてください。',
    'local-save-failed': '現在の本を端末に保存できませんでした。EPUBを保管してから再度取り込んでください。',
    'invalid-kakuyomu-url': 'カクヨムの作品URLを入力してください。', 'invalid-api-url': '取得APIの正しいHTTPS URLを入力してください。',
    'work-title-not-found': '作品名を読み取れませんでした。', 'episodes-not-found': '話一覧を読み取れませんでした。ページの形式を確認する必要があります。',
    'episode-unavailable': '本文を取得できない話があります。公式ページで公開状況を確認してください。',
    'source-restricted': '取得先がこの方法でのアクセスを受け付けていません。', 'rate-limited': '取得回数の上限に達しました。少し待ってから再開してください。',
    'origin-not-allowed': '取得APIの接続設定を確認してください。', 'rate-limiter-unconfigured': '取得APIの設定が未完了です。',
    'request-timeout': '取得がタイムアウトしました。再度実行すると取得済みの話を再利用します。',
    'too-large': 'ページが大きすぎるため取得できませんでした。', 'no-episodes-selected': '取り込む話を選択してください。',
  };
  const en: Record<string, string> = {
    'api-connection-failed': 'Could not reach the retrieval API. Check the endpoint below and Cloudflare ALLOWED_ORIGINS.',
    'source-unavailable': 'The API was reached, but could not retrieve the page from Kakuyomu.',
    'invalid-api-response': 'Unexpected API response. Check the endpoint URL.',
    'invalid-content-type': 'Kakuyomu returned a response other than an HTML page.',
    'book-too-large': 'This selection is too large. Import a smaller range of episodes.',
    'local-save-failed': 'Could not save your current book. Keep an EPUB copy before importing another work.',
    'invalid-kakuyomu-url': 'Enter a Kakuyomu work URL.', 'invalid-api-url': 'Enter a valid HTTPS API URL.',
    'work-title-not-found': 'Could not read the work title.', 'episodes-not-found': 'Could not read the episode list. The page layout may have changed.',
    'episode-unavailable': 'An episode is unavailable. Check its publication status on the official page.',
    'source-restricted': 'The source does not accept this access method.', 'rate-limited': 'Request limit reached. Wait a moment, then resume.',
    'origin-not-allowed': 'Check the retrieval API connection settings.', 'rate-limiter-unconfigured': 'Retrieval API setup is incomplete.',
    'request-timeout': 'Request timed out. Resume to reuse cached episodes.', 'too-large': 'The page is too large to retrieve.', 'no-episodes-selected': 'Select at least one episode.',
  };
  const localAdvice = error instanceof KakuyomuRequestError && error.stage === 'robots' && error.upstreamStatus === 403 && !localReader ? (locale === 'ja' ? ' サーバー経由の確認が拒否されました。Macではフォルダ内の「Pocket Library.command」を起動して取り込めます。ローカルからの通信も拒否される場合は停止します。' : ' Server-side verification was refused. On Mac, launch Pocket Library.command in the project folder. Local requests also stop if refused.') : '';
  const detail = error instanceof KakuyomuRequestError ? ` [${code}${error.status ? ` / API HTTP ${error.status}` : ''}${error.upstreamStatus ? ` / Kakuyomu HTTP ${error.upstreamStatus}` : ''}${error.stage ? ` / ${error.stage}` : ''}${error.reason ? ` / ${error.reason}` : ''}]` : '';
  return ((locale === 'ja' ? ja : en)[code] || (locale === 'ja' ? '接続できませんでした。接続先・ネットワークと公式ページの表示を確認してください。' : 'Could not connect. Check your connection, endpoint and the official page.')) + localAdvice + detail;
}

interface Props { locale: Locale; url: string; onUrlChange: (url: string) => void; onImport: (result: ImportedKakuyomuBook) => Promise<void>; disabled: boolean }
export default function KakuyomuImport({ locale, url, onUrlChange, onImport, disabled }: Props) {
  const t = words[locale];
  const [base, setBase] = useState(() => { try { return (localReader ? location.origin : '') || localStorage.getItem('pocket-kakuyomu-api') || import.meta.env.VITE_KAKUYOMU_API_URL || ''; } catch { return import.meta.env.VITE_KAKUYOMU_API_URL || ''; } });
  const [draftBase, setDraftBase] = useState(base);
  const [work, setWork] = useState<KakuyomuWork>();
  const [busy, setBusy] = useState<'toc' | 'text' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState<ImportProgress>();
  const [refresh, setRefresh] = useState(false);
  const controller = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => { controller.current?.abort(); }, []);
  useEffect(() => { controller.current?.abort(); setWork(undefined); setProgress(undefined); }, [url]);

  function saveConnection() {
    try {
      const normalized = apiBase(draftBase.trim());
      setBase(normalized); setDraftBase(normalized);
      try { localStorage.setItem('pocket-kakuyomu-api', normalized); } catch { /* Session-only connection still works. */ }
      setError(''); setNotice(t.connectionSaved);
    } catch (e) { setError(errorText(e, locale)); }
  }
  async function load() {
    setError(''); setNotice(''); setProgress(undefined); setWork(undefined);
    if (!base) { setError(t.setup); return; }
    const current = new AbortController(); controller.current = current; setBusy('toc');
    try { setWork(await loadKakuyomuWork(base, url, current.signal)); }
    catch (e) { if (!current.signal.aborted) setError(errorText(e, locale)); }
    finally { setBusy(null); }
  }
  async function importSelected() {
    if (!work) return;
    const current = new AbortController(); controller.current = current;
    setBusy('text'); setError(''); setNotice('');
    try {
      const result = await importKakuyomuEpisodes({ base, work, signal: current.signal, cache: episodeCache, refresh, onProgress: setProgress });
      if (!current.signal.aborted) await onImport(result);
    } catch (e) {
      if (current.signal.aborted) setNotice(t.cancelled);
      else setError(errorText(e, locale));
    } finally { setBusy(null); }
  }
  const selected = work?.episodes.filter(episode => episode.selected).length || 0;
  return <div className="kakuyomu-import">
    <form onSubmit={e => { e.preventDefault(); void load(); }}>
      <label>{t.url}<input type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" value={url} placeholder="https://kakuyomu.jp/works/…" disabled={!!busy || disabled} onChange={e => { onUrlChange(e.target.value); setWork(undefined); setProgress(undefined); }}/></label>
      <button className="secondary full" disabled={!!busy || disabled || !url.trim()}>{busy === 'toc' ? t.loading : `${t.load} →`}</button>
    </form>
    <p className="hint">{t.vertical}</p>
    {localReader && <p className="hint" role="status">{locale === 'ja' ? 'Macから直接取得するモードです。Cloudflareは経由しません。本棚は公開サイトとは別に、このブラウザへ保存します。' : 'Retrieving from this Mac directly. Books are stored separately from the public site.'}</p>}
    <details className="connection-settings" open={!base || !!error}><summary>{t.connection}</summary><label>{t.api}<input type="url" value={draftBase} placeholder="https://pocket-library-kakuyomu.…workers.dev" disabled={!!busy} onChange={e => setDraftBase(e.target.value)}/></label><button onClick={saveConnection} disabled={!!busy || !draftBase.trim()}>{t.save}</button>{!base && <p className="hint">{t.setup}</p>}</details>
    {work && <section className="remote-work" aria-label={locale === 'ja' ? '取得した作品' : 'Retrieved work'}>
      <h3>{work.title}</h3><p className="hint">{work.author} · {work.episodes.length} {t.episodes}</p>
      <div className="selection-actions"><button className="text-button" disabled={!!busy} onClick={() => setWork({ ...work, episodes: work.episodes.map(e => ({ ...e, selected: true })) })}>{t.all}</button><span>/</span><button className="text-button" disabled={!!busy} onClick={() => setWork({ ...work, episodes: work.episodes.map(e => ({ ...e, selected: false })) })}>{t.none}</button><span className="remote-count">{selected} {t.chosen}</span></div>
      <ol className="remote-episodes">{work.episodes.map(episode => <li key={episode.id}><label><input type="checkbox" checked={episode.selected} disabled={!!busy} onChange={event => setWork({ ...work, episodes: work.episodes.map(e => e.id === episode.id ? { ...e, selected: event.target.checked } : e) })}/><span>{episode.groupTitle && <small>{episode.groupTitle}</small>}{episode.title}</span></label></li>)}</ol>
      <label className="checkbox-label"><input type="checkbox" checked={refresh} disabled={!!busy} onChange={e => setRefresh(e.target.checked)}/>{t.refresh}</label><p className="hint">{t.cache}</p>
      <button className="secondary full" disabled={!!busy || disabled || !selected} onClick={() => void importSelected()}>{busy === 'text' ? t.importing : `${t.import} ＋`}</button>
    </section>}
    {progress && <div className="import-progress" role="status"><progress max={progress.total} value={progress.done} aria-label={t.importing}/><span>{progress.done} / {progress.total} · {progress.title}{progress.cached ? ` (${t.cached})` : ''}</span></div>}
    {busy && <button className="text-button" onClick={() => controller.current?.abort()}>{t.cancel}</button>}
    {error && <p className="inline-error" role="alert">{error}</p>}{notice && <p className="hint" role="status">{notice}</p>}
  </div>;
}
