import type { Locale } from '../types';
import type { PdfDirection } from '../lib/pdf-layout';
export interface PdfSettings { direction: PdfDirection; start: string; end: string; removeMargins: boolean }
export const defaultPdfSettings: PdfSettings = { direction: 'auto', start: '1', end: '', removeMargins: true };
export default function PdfImportSettings({ locale, value, onChange, disabled }: { locale: Locale; value: PdfSettings; onChange: (value: PdfSettings) => void; disabled: boolean }) {
  const ja = locale === 'ja';
  return <details className="pdf-settings">
    <summary>{ja ? 'PDFの読み込み設定' : 'PDF import settings'}</summary>
    <p className="hint">{ja ? 'PDFの元の組み方向を指定します。EPUBの縦書き・横書きは「読み方を選ぶ」で別に設定できます。' : 'Choose the source PDF direction. EPUB output direction is set separately below.'}</p>
    <label>{ja ? 'PDFの元の組み方向' : 'Source PDF direction'}<select value={value.direction} disabled={disabled} onChange={e => onChange({ ...value, direction: e.target.value as PdfDirection })}><option value="auto">{ja ? '自動判定' : 'Auto-detect'}</option><option value="vertical">{ja ? '縦書き（右から左の列順）' : 'Vertical (right to left columns)'}</option><option value="horizontal">{ja ? '横書き（上から下の行順）' : 'Horizontal (top to bottom lines)'}</option></select></label>
    <div className="field-row"><label>{ja ? '開始ページ' : 'First page'}<input type="number" min="1" step="1" value={value.start} disabled={disabled} onChange={e => onChange({ ...value, start: e.target.value })}/></label><label>{ja ? '終了ページ（空欄で最後まで）' : 'Last page (blank = end)'}<input type="number" min="1" step="1" value={value.end} disabled={disabled} onChange={e => onChange({ ...value, end: e.target.value })}/></label></div>
    <label className="checkbox-label"><input type="checkbox" checked={value.removeMargins} disabled={disabled} onChange={e => onChange({ ...value, removeMargins: e.target.checked })}/>{ja ? '余白のページ番号・繰り返す見出しを除く' : 'Remove margin page numbers and repeated headers'}</label>
    <p className="hint">{ja ? '文字を選択できるPDFが対象です。PDF内の画像は取り込みません。スキャン画像のOCR・論文の2段組み・図表の復元にはまだ対応していません。' : 'Text-based PDFs only. Images, OCR, two-column papers, tables and figures are not supported yet.'}</p>
  </details>;
}
