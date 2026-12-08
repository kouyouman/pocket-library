import type { Chapter } from '../types';

/** Refresh a source episode in place, including all its split parts. */
export function mergeChapters(existing: Chapter[], incoming: Chapter[]): Chapter[] {
  const byUrl = new Map<string, Chapter[]>();
  for (const chapter of incoming) {
    if (chapter.sourceUrl) byUrl.set(chapter.sourceUrl, [...(byUrl.get(chapter.sourceUrl) || []), chapter]);
  }
  const inserted = new Set<string>();
  const result: Chapter[] = [];
  for (const chapter of existing) {
    const replacement = chapter.sourceUrl ? byUrl.get(chapter.sourceUrl) : undefined;
    if (!replacement) result.push(chapter);
    else if (!inserted.has(chapter.sourceUrl!)) { result.push(...replacement); inserted.add(chapter.sourceUrl!); }
  }
  for (const chapter of incoming) {
    if (!chapter.sourceUrl) result.push(chapter);
    else if (!inserted.has(chapter.sourceUrl)) { result.push(...byUrl.get(chapter.sourceUrl)!); inserted.add(chapter.sourceUrl); }
  }
  return result;
}
