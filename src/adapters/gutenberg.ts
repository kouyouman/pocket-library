import type { SourceAdapter } from './types';
import { extractHtml, passthrough } from './shared';
export const gutenberg: SourceAdapter = {
  id: 'gutenberg', name: 'Project Gutenberg', matches: u => /(^|\.)gutenberg\.org$/.test(u.hostname),
  policyUrl: 'https://www.gutenberg.org/policy/robot_access.html',
  guidance: {
    ja: '通常サイトの自動取得は行いません。公式サイトから手動保存したTXT・HTMLを取り込んでください。ライセンス表記は保持してください。米国外での権利条件にも確認が必要です。',
    en: 'No automated access to the main site. Import a TXT or HTML file saved manually from the official website. Retain its license and check copyright status in your country.',
  },
  extract: (s, f) => f === 'html' ? extractHtml(s, ['body']) : passthrough(s),
};
