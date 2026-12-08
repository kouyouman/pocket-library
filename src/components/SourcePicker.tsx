import type { Locale, SourceId } from '../types';

interface Props { locale: Locale; source: SourceId; onSelect: (source: SourceId) => void }
export default function SourcePicker({ locale, source, onSelect }: Props) {
  return <div className="source-picker" aria-label={locale === 'ja' ? 'Web小説の取り込み元' : 'Web novel source'}>
    <p>{locale === 'ja' ? 'カクヨムから取り込む' : 'Import from Kakuyomu'}</p>
    <div>{([{ id: 'kakuyomu', name: 'カクヨム' }] as const).map(item =>
      <button key={item.id} aria-pressed={source === item.id} onClick={() => onSelect(item.id)}>
        <strong>{item.name}</strong><span>{locale === 'ja' ? 'URLから話を選んで取り込む' : 'Import selected episodes from a URL'}</span>
      </button>
    )}</div>
  </div>;
}
