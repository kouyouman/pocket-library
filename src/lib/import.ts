import { adapters } from '../adapters';
import { makeChapter, type Format, type SourceId } from '../types';
import { headingSections, renderContent, splitHtml } from './content';

export type Encoding = 'auto' | 'utf-8' | 'shift_jis' | 'utf-16le' | 'utf-16be' | 'windows-1252';
export function decodeText(bytes: ArrayBuffer, encoding: Encoding = 'auto'): string {
  const data = new Uint8Array(bytes);
  if (encoding !== 'auto') return new TextDecoder(encoding, { fatal: true }).decode(data);
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le', { fatal: true }).decode(data);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be', { fatal: true }).decode(data);
  const header = new TextDecoder('ascii').decode(data.slice(0, 4096));
  const declared = /charset\s*=\s*["']?([\w-]+)/i.exec(header)?.[1]?.toLowerCase();
  if (declared && /^(shift[_-]?jis|sjis|windows-31j|euc-jp|utf-8|utf-16le|utf-16be|windows-1252|iso-8859-1)$/.test(declared)) {
    return new TextDecoder(/^(sjis|windows-31j)$/.test(declared) ? 'shift_jis' : declared, { fatal: true }).decode(data);
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(data); }
  catch { return new TextDecoder('shift_jis', { fatal: true }).decode(data); }
}
export function formatForFile(name: string): Format {
  if (/\.(html?|xhtml)$/i.test(name)) return 'html';
  if (/\.(md|markdown)$/i.test(name)) return 'markdown';
  if (/\.txt$/i.test(name)) return 'text';
  throw new Error('unsupported-file');
}
export function importContent(content: string, format: Format, name: string, source: SourceId) {
  const adapter = adapters.find(a => a.id === source)!;
  const extracted = adapter.extract(content, format);
  // Normalize now, preserving only embedded raster images. Exclusion is applied on export.
  // To retain original embedded data URIs, split sanitized HTML only after reinserting their data.
  const rendered = renderContent(extracted.content, format, false, 'import');
  let normalized = rendered.html;
  for (const image of rendered.images) normalized = normalized.replace(`../images/${image.name}`, `data:${image.mime};base64,${image.data}`);
  const sections = headingSections(normalized, extracted.chapterTitle || extracted.title || name);
  const chapters = sections.flatMap(section => {
    // Split lightweight text chapters immediately; embedded images are split at export instead.
    const chunks = normalized.includes('data:image/') ? [section.content] : splitHtml(section.content);
    return chunks.map((chunk, i) => makeChapter(`${section.title}${chunks.length > 1 ? ` (${i + 1}/${chunks.length})` : ''}`, chunk, 'html', source));
  }).filter(chapter => chapter.content.trim());
  return { chapters, title: extracted.title, author: extracted.author };
}
