export async function makeCover(title: string, author: string): Promise<Uint8Array<ArrayBuffer>> {
  const canvas = document.createElement('canvas');
  canvas.width = 528; canvas.height = 792;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('cover-unavailable');
  await document.fonts?.ready;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 528, 792);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(28, 28, 472, 736);
  ctx.fillStyle = '#000'; ctx.font = '16px sans-serif'; ctx.fillText('POCKET LIBRARY', 52, 78);
  ctx.fillRect(52, 112, 424, 3);
  const chars = Array.from(title);
  let size = 42;
  let lines: string[] = [];
  while (size >= 18) {
    ctx.font = `600 ${size}px serif`;
    lines = []; let line = '';
    for (const c of chars) {
      if (c === '\n' || (line && ctx.measureText(line + c).width > 410)) { lines.push(line); line = c === '\n' ? '' : c; }
      else line += c;
    }
    if (line) lines.push(line);
    if (lines.length * size * 1.65 <= 430) break;
    size -= 2;
  }
  const maxLines = Math.floor(430 / (size * 1.65));
  if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…'; }
  ctx.font = `600 ${size}px serif`;
  lines.forEach((line, i) => ctx.fillText(line, 52, 200 + i * size * 1.65));
  ctx.font = '22px serif';
  let byline = author;
  while (ctx.measureText(byline).width > 410 && byline.length) byline = byline.slice(0, -1);
  ctx.fillText(byline, 52, 674);
  ctx.font = '14px sans-serif'; ctx.fillText('A LITTLE SPACE FOR BIG STORIES', 52, 726);
  // Threshold antialiased glyphs, yielding a truly black-and-white cover.
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = pixels.data[i] < 160 ? 0 : 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
  }
  ctx.putImageData(pixels, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('cover-unavailable')), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}
