import type { Locale, SourceId } from '../types';

interface Props { locale: Locale; source: SourceId; onSelect: (source: SourceId) => void }
export default function SourcePicker({ locale, source, onSelect }: Props) {
  return <div className="source-picker" aria-label={locale === 'ja' ? 'Web小説の取り込み元' : 'Web novel source'}>
    <p>{locale === 'ja' ? 'Web小説から取り込む' : 'Import a web novel'}</p>
    <div>{([{ id: 'kakuyomu', name: 'カクヨム' }, { id: 'narou', name: '小説家になろう' }] as const).map(item =>
      <button key={item.id} aria-pressed={source === item.id} onClick={() => onSelect(item.id)}>
        <strong>{item.name}</strong><span>{locale === 'ja' ? '保存HTML・本文入力' : 'Saved HTML / paste text'}</span>
      </button>
    )}</div>
  </div>;
}
