export type Locale = 'ja' | 'en';
export type Format = 'text' | 'html' | 'markdown';
export type SourceId = 'local' | 'aozora' | 'gutenberg' | 'kakuyomu' | 'narou' | 'web';
export interface Chapter {
  id: string;
  title: string;
  content: string;
  format: Format;
  selected: boolean;
  source: SourceId;
  sourceUrl?: string;
}
export interface Book {
  id: string;
  title: string;
  author: string;
  language: Locale;
  direction: 'vertical' | 'horizontal';
  excludeImages: boolean;
  sourceUrl: string;
  chapters: Chapter[];
  updatedAt: string;
}
export const makeChapter = (title = '', content = '', format: Format = 'text', source: SourceId = 'local'): Chapter => ({
  id: crypto.randomUUID(), title, content, format, source, selected: true,
});
export const makeBook = (language: Locale = 'ja'): Book => ({
  id: crypto.randomUUID(), title: '', author: '', language,
  direction: language === 'ja' ? 'vertical' : 'horizontal', excludeImages: true,
  sourceUrl: '', chapters: [], updatedAt: new Date().toISOString(),
});
