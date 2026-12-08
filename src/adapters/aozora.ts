import type { SourceAdapter } from './types';
import { extractHtml, passthrough } from './shared';
export const aozora: SourceAdapter = {
  id: 'aozora', name: '青空文庫', matches: u => /(^|\.)aozora\.gr\.jp$/.test(u.hostname),
  policyUrl: 'https://www.aozora.gr.jp/guide/kijyunn.html',
  guidance: {
    ja: '図書カードで権利条件を確認し、TXTまたはHTMLを保存して取り込んでください。Shift_JIS・青空文庫ルビに対応。MVPではURLからの取得は行いません。ZIPは解凍してください。',
    en: 'Check the work’s rights on its book card, then import a saved TXT or HTML file. Shift_JIS and Aozora ruby are supported. URL fetching is not enabled in this MVP. Unzip archives first.',
  },
  extract: (s, f) => f === 'html' ? (() => {
    const result = extractHtml(s, ['.main_text'], '.title', '.author');
    // Retain the bibliographic/credit section when the source supplies one.
    const credit = extractHtml(s, ['.bibliographical_information']).content;
    if (credit !== s) result.content += '<hr/><section><h2>底本・入力・校正</h2>' + credit + '</section>';
    return result;
  })() : passthrough(s),
};
