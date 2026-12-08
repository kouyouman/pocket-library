export interface KakuyomuUrl { url: string; workId: string; episodeId?: string }

export function parseKakuyomuUrl(value: string): KakuyomuUrl {
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error('invalid-kakuyomu-url'); }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'kakuyomu.jp' || parsed.port || parsed.username || parsed.password) throw new Error('invalid-kakuyomu-url');
  const match = /^\/works\/(\d{10,30})(?:\/episodes\/(\d{10,30}))?\/?$/.exec(parsed.pathname);
  if (!match) throw new Error('invalid-kakuyomu-url');
  return { url: `https://kakuyomu.jp/works/${match[1]}${match[2] ? `/episodes/${match[2]}` : ''}`, workId: match[1], episodeId: match[2] };
}

export function apiBase(value: string): string {
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error('invalid-api-url'); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if ((parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('invalid-api-url');
  return parsed.href.replace(/\/+$/, '');
}
