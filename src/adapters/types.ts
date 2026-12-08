import type { Format, Locale, SourceId } from '../types';
export interface Extracted { content: string; title?: string; chapterTitle?: string; author?: string }
export interface SourceAdapter {
  id: SourceId;
  name: string;
  matches: (url: URL) => boolean;
  policyUrl?: string;
  guidance: Record<Locale, string>;
  extract: (content: string, format: Format) => Extracted;
}
