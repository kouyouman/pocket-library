import { aozora } from './aozora';
import { gutenberg } from './gutenberg';
import { kakuyomu } from './kakuyomu';
import { narou } from './narou';
import { local } from './local';
import { web } from './web';
export const adapters = [local, kakuyomu, narou, aozora, gutenberg, web];
export function sourceForUrl(value: string) {
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('invalid-url');
  return adapters.find(a => a.matches(url)) || web;
}
