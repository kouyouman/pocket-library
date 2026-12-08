import type { SourceAdapter } from './types';
import { extractHtml, passthrough } from './shared';
import { fragment, xml } from '../lib/xml';
export const narou: SourceAdapter = {
  id: 'narou', name: '小説家になろう', matches: u => /(^|\.)syosetu\.com$/.test(u.hostname),
  policyUrl: 'https://syosetu.com/helpcenter/helppage/helppageid/183',
  guidance: {
    ja: '作品ページで保存したPDFを「ファイル」から選ぶと、縦書き・横書きのEPUBに変換できます。TXT・HTMLにも対応しています。URLからの本文取得は行いません。',
    en: 'Choose a PDF saved from the work page to create a vertical or horizontal EPUB. TXT and HTML are also supported. Full text is not fetched from URLs.',
  },
  extract: (s, f) => {
    if (f !== 'html') return passthrough(s);
    const root = fragment(s);
    const body = root.querySelector('.p-novel__text--body, #novel_honbun, .p-novel__text:not(.p-novel__text--preface):not(.p-novel__text--afterword)');
    const extracted = extractHtml(s, ['article', 'main'], '.novel_title, .p-novel__series-title', '.novel_writername, .p-novel__author');
    const chapterTitle = root.querySelector('.p-novel__title, .novel_subtitle')?.textContent?.trim() || extracted.title;
    if (!body) return { ...extracted, chapterTitle };
    const preface = root.querySelector('.p-novel__text--preface, #novel_p');
    const afterword = root.querySelector('.p-novel__text--afterword, #novel_a');
    const prefaceHtml = preface && (preface.textContent?.trim() || preface.querySelector('img')) ? preface.innerHTML : '';
    const afterwordHtml = afterword && (afterword.textContent?.trim() || afterword.querySelector('img')) ? afterword.innerHTML : '';
    return {
      ...extracted,
      chapterTitle,
      content: [
        prefaceHtml ? `<h2>前書き / Preface</h2>${prefaceHtml}` : '',
        prefaceHtml ? `<h2>${xml(chapterTitle || '本文 / Text')}</h2>` : '',
        body.innerHTML,
        afterwordHtml ? `<h2>後書き / Afterword</h2>${afterwordHtml}` : '',
      ].join(''),
    };
  },
};
