import { fragment } from '../lib/xml';
import type { Extracted } from './types';
export function extractHtml(content: string, selectors: string[], titleSelector?: string, authorSelector?: string): Extracted {
  const root = fragment(content);
  const body = selectors.map(s => root.querySelector(s)).find(Boolean);
  return {
    content: body?.innerHTML || root.querySelector('body')?.innerHTML || content,
    title: root.querySelector(titleSelector || 'h1')?.textContent?.trim() || root.querySelector('title')?.textContent?.trim(),
    author: authorSelector ? root.querySelector(authorSelector)?.textContent?.trim() : root.querySelector('meta[name="author"]')?.getAttribute('content') || undefined,
  };
}
export const passthrough = (content: string): Extracted => ({ content });
