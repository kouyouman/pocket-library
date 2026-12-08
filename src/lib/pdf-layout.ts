import { xml } from './xml.ts';

export type PdfDirection = 'auto' | 'vertical' | 'horizontal';
export interface PdfTextItem {
  str: string; dir: string; transform: number[]; width: number; height: number;
  fontName: string; hasEOL: boolean;
}
export interface PdfPageText {
  page: number; width: number; height: number; viewport: number[];
  items: PdfTextItem[]; styles: Record<string, { vertical?: boolean }>;
}
interface Run {
  text: string; x: number; y: number; size: number; length: number; vertical: boolean; eol: boolean;
}
export interface PdfLine { text: string; html: string; x: number; y: number; size: number; start: number; end: number; indent: boolean; heading: boolean }
export interface PdfPageLayout { page: number; width: number; height: number; direction: Exclude<PdfDirection, 'auto'>; lines: PdfLine[]; rubyCount: number; unplacedSmallText: boolean }
const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)] || 0; };

export function layoutPdfPage(page: PdfPageText, requested: PdfDirection = 'auto'): PdfPageLayout {
  const v = page.viewport;
  const runs: Run[] = page.items.filter(item => item.str.trim() && item.transform.length >= 6 && item.transform.every(Number.isFinite)).map(item => {
    const t = item.transform;
    const size = Math.hypot(t[2], t[3]) || Math.hypot(t[0], t[1]) || 10;
    const vertical = !!page.styles[item.fontName]?.vertical || item.dir === 'ttb' || Math.abs(t[1]) > Math.abs(t[0]) * 1.5;
    const text = item.str.replace(/[\uFE10-\uFE19\uFE30-\uFE48]/g, character => character === '\uFE19' ? '…' : character.normalize('NFKC'));
    return { text, x: v[0] * t[4] + v[2] * t[5] + v[4], y: v[1] * t[4] + v[3] * t[5] + v[5], size,
      length: Math.abs(vertical ? item.height : item.width) || Array.from(item.str).length * size, vertical, eol: item.hasEOL };
  });
  const weight = (vertical: boolean) => runs.filter(run => run.vertical === vertical).reduce((sum, run) => sum + Array.from(run.text).length, 0);
  // Some print PDFs use horizontal fonts and position each glyph vertically.
  // Count character-sized advances on both axes instead of trusting font metadata alone.
  const dominantSizes = new Map<number, number>();
  for (const run of runs) { const key = Math.round(run.size); dominantSizes.set(key, (dominantSizes.get(key) || 0) + run.text.length); }
  const dominantSize = [...dominantSizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 10;
  const glyphs = runs.filter(run => Array.from(run.text.trim()).length <= 3 && run.size >= dominantSize * 0.85 && run.size <= dominantSize * 1.15);
  const advances = (vertical: boolean) => {
    const groups: { anchor: number; values: number[] }[] = [];
    for (const run of [...glyphs].sort((a, b) => vertical ? a.x - b.x : a.y - b.y)) {
      const across = vertical ? run.x : run.y;
      let group = groups[groups.length - 1];
      if (!group || Math.abs(group.anchor - across) > dominantSize * 0.25) { group = { anchor: across, values: [] }; groups.push(group); }
      group.values.push(vertical ? run.y : run.x);
    }
    let count = 0;
    for (const group of groups) {
      group.values.sort((a, b) => a - b);
      for (let i = 1; i < group.values.length; i++) {
        const distance = group.values[i] - group.values[i - 1];
        if (distance >= dominantSize * 0.3 && distance <= dominantSize * 1.45) count++;
      }
    }
    return count;
  };
  const verticalAdvances = advances(true); const horizontalAdvances = advances(false);
  const inferred = verticalAdvances >= 3 && verticalAdvances > horizontalAdvances * 1.4 ? 'vertical'
    : horizontalAdvances >= 3 && horizontalAdvances > verticalAdvances * 1.4 ? 'horizontal' : weight(true) > weight(false) ? 'vertical' : 'horizontal';
  const direction = requested === 'auto' ? inferred : requested;
  const vertical = direction === 'vertical';
  const sizes = new Map<number, number>();
  for (const run of runs) { const key = Math.round(run.size * 2) / 2; sizes.set(key, (sizes.get(key) || 0) + run.text.length); }
  const bodySize = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 10;
  const small = runs.filter(run => run.size < bodySize * 0.78);
  const bases = runs.filter(run => run.size >= bodySize * 0.78);
  // Attach only kana-sized readings in an unambiguous ruby position; retain all other small text.
  const attached = new Map<Run, Run[]>(); const used = new Set<Run>();
  for (const reading of small) {
    if (!/^[\u3041-\u3096\u30a1-\u30faー・\s]+$/u.test(reading.text.trim())) continue;
    const candidates = bases.filter(base => {
      if (!/[\p{Script=Han}]/u.test(base.text)) return false;
      const across = vertical ? reading.x - base.x : base.y - reading.y;
      const start = vertical ? base.y - (base.vertical ? 0 : base.size * 0.5) : base.x;
      const center = vertical ? reading.y + (reading.vertical ? reading.length * 0.5 : 0) : reading.x + reading.length * 0.5;
      return across > base.size * 0.2 && across < base.size * 1.5 && center >= start - base.size * 0.1 && center < start + base.length + base.size * 0.1;
    });
    const distance = (base: Run) => Math.abs((vertical ? reading.y + (reading.vertical ? reading.length * 0.5 : 0) : reading.x + reading.length * 0.5) - (vertical ? base.y + (base.vertical ? base.length * 0.5 : 0) : base.x + base.length * 0.5));
    candidates.sort((a, b) => distance(a) - distance(b));
    if (!candidates.length || (candidates[1] && Math.abs(distance(candidates[0]) - distance(candidates[1])) < reading.size * 0.15)) continue;
    const base = candidates[0]; attached.set(base, [...(attached.get(base) || []), reading]); used.add(reading);
  }
  let rubyCount = 0;
  const htmlFor = (base: Run) => {
    const readings = attached.get(base);
    if (!readings?.length) return xml(base.text.trim());
    // Geometry is insufficient to reliably split one long PDF run into individual ruby spans.
    // Preserve its full text and attach the reading only when it covers that complete run.
    const sorted = [...readings].sort((a, b) => vertical ? a.y - b.y : a.x - b.x);
    const first = sorted[0]; const last = sorted[sorted.length - 1];
    const offset = vertical ? first.y - base.y : first.x - base.x;
    const extent = (vertical ? last.y - first.y : last.x - first.x) + last.length;
    if (base.text.trim().length > 12 || Math.abs(offset) > base.size * 0.65 || extent < base.length * 0.3) {
      for (const reading of readings) used.delete(reading);
      return xml(base.text.trim());
    }
    rubyCount++;
    return `<ruby>${xml(base.text.trim())}<rp>（</rp><rt>${xml(sorted.map(reading => reading.text.trim()).join(''))}</rt><rp>）</rp></ruby>`;
  };
  const rendered = new Map(bases.map(base => [base, htmlFor(base)]));
  const visible = [...bases, ...small.filter(run => !used.has(run))];
  const groups: { anchor: number; runs: Run[] }[] = [];
  for (const run of [...visible].sort((a, b) => vertical ? b.x - a.x || a.y - b.y : a.y - b.y || a.x - b.x)) {
    const across = vertical ? run.x : run.y;
    const match = groups.find(group => Math.abs(group.anchor - across) <= Math.min(run.size, group.runs[0].size) * 0.3);
    if (match) match.runs.push(run); else groups.push({ anchor: across, runs: [run] });
  }
  const lines: PdfLine[] = groups.map(group => {
    const sorted = group.runs.sort((a, b) => vertical ? a.y - b.y : a.x - b.x);
    let text = ''; let html = ''; let previous: Run | undefined;
    for (const run of sorted) {
      const gap = previous ? (vertical ? run.y - previous.y : run.x - previous.x) - previous.length : 0;
      const space = previous && gap > run.size * 0.15 && /[\p{Script=Latin}\d]$/u.test(text) && /^[\p{Script=Latin}\d]/u.test(run.text.trim()) ? ' ' : '';
      text += space + run.text.trim(); html += space + (rendered.get(run) || xml(run.text.trim())); previous = run;
    }
    const start = Math.min(...sorted.map(run => vertical ? run.y : run.x));
    const end = Math.max(...sorted.map(run => (vertical ? run.y : run.x) + run.length));
    const size = median(sorted.map(run => run.size));
    const heading = text.length <= 80 && /^(?:第[\d０-９一二三四五六七八九十百千万]+[章話部節回]|プロローグ|エピローグ|序章|終章|あとがき|まえがき|前書き|後書き)/u.test(text);
    return { text, html, x: median(sorted.map(run => run.x)), y: median(sorted.map(run => run.y)), size, start, end, indent: /^[\s\u3000]/u.test(sorted[0].text), heading };
  });
  lines.sort((a, b) => vertical ? b.x - a.x : a.y - b.y);
  return { page: page.page, width: page.width, height: page.height, direction, lines, rubyCount, unplacedSmallText: small.some(run => !used.has(run)) };
}

export function removePdfMargins(pages: PdfPageLayout[]): PdfPageLayout[] {
  const edge = (page: PdfPageLayout, line: PdfLine) => page.direction === 'vertical'
    ? line.x < page.width * 0.07 || line.x > page.width * 0.93 || (line.end - line.start < line.size * 12 && (line.y < page.height * 0.07 || line.y > page.height * 0.93))
    : line.y < page.height * 0.07 || line.y > page.height * 0.93;
  const counts = new Map<string, Set<number>>();
  for (const page of pages) for (const line of page.lines) {
    if (!edge(page, line) || line.text.length > 80 || line.heading) continue;
    const key = line.text.replace(/\s/g, '');
    if (!counts.has(key)) counts.set(key, new Set()); counts.get(key)!.add(page.page);
  }
  return pages.map(page => ({ ...page, lines: page.lines.filter(line => {
    if (line.heading) return true;
    const key = line.text.replace(/\s/g, '');
    const numeric = /^(?:[-—–－]?\d{1,5}(?:[/／]\d{1,5})?[-—–－]?|\d{1,5}ページ)$/u.test(key);
    if (numeric && (edge(page, line) || line.y > page.height * 0.85 || line.y < page.height * 0.1)) return false;
    if (!edge(page, line)) return true;
    return pages.length < 2 || (counts.get(key)?.size || 0) < Math.max(2, Math.ceil(pages.length * 0.6));
  }) }));
}

export function pdfPageHtml(page: PdfPageLayout): string {
  if (!page.lines.length) return '';
  const typicalStart = median(page.lines.filter(line => !line.heading).map(line => line.start));
  const maxLength = Math.max(...page.lines.filter(line => !line.heading).map(line => line.end - line.start), 1);
  const parts: string[] = []; let paragraph = ''; let previous: PdfLine | undefined;
  const flush = () => { if (paragraph) parts.push(`<p>${paragraph}</p>`); paragraph = ''; };
  for (const line of page.lines) {
    if (line.heading) { flush(); parts.push(`<h2>${xml(line.text)}</h2>`); previous = undefined; continue; }
    const distance = previous ? Math.abs(page.direction === 'vertical' ? previous.x - line.x : line.y - previous.y) : 0;
    const newParagraph = line.indent || line.start > typicalStart + line.size * 0.65 || (previous && (previous.end - previous.start < maxLength * 0.78 || distance > line.size * 1.9));
    if (newParagraph) flush();
    // Japanese wrapped lines concatenate; Latin words retain a word boundary.
    const space = paragraph && /[\p{Script=Latin}\d]$/u.test(previous?.text || '') && /^[\p{Script=Latin}\d]/u.test(line.text) ? ' ' : '';
    paragraph += space + line.html; previous = line;
  }
  flush(); return parts.join('\n');
}
