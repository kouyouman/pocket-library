/** Adapted from hirsaeki/kakuyomu-downloader/src/lib/epub/styles.ts (MIT). */
export function japaneseStyles(): string {
  return `
body { text-orientation: mixed; -webkit-text-orientation: mixed; -epub-text-orientation: mixed;
  line-break: strict; -webkit-line-break: strict; -epub-line-break: strict;
  word-break: normal; overflow-wrap: break-word; text-align: justify; text-justify: inter-ideograph; }
ruby { ruby-align: center; -webkit-ruby-align: center; -epub-ruby-align: center;
  ruby-position: over; -webkit-ruby-position: over; -epub-ruby-position: over; }
rt { font-size: .5em; line-height: 1; text-emphasis: none; -webkit-text-emphasis: none; }
.tcy { text-combine-upright: all; -webkit-text-combine: horizontal; -epub-text-combine: horizontal;
  text-orientation: mixed; font-variant-numeric: tabular-nums; font-feature-settings: "tnum"; letter-spacing: 0; }
`;
}

// Preserve source text; only add markup for two-digit numbers and paired !/? marks.
export function tcyMarkup(escaped: string): string {
  return escaped.replace(/(?<![a-zA-Z0-9.!?])(?:[0-9]{2}|[!?]{2})(?![a-zA-Z0-9.!?])/g, '<span class="tcy">$&</span>');
}
