import { expect, it } from 'vitest';
import { makeBook, makeChapter } from '../src/types';
import { deleteBook, listBooks, saveBook, episodeCache } from '../src/lib/storage';
it('persists, replaces and deletes full book records in IndexedDB', async () => {
  const book = makeBook(); book.title = '保存テスト'; book.chapters = [makeChapter('章', '本文')];
  await saveBook(book);
  expect((await listBooks()).find(b => b.id === book.id)?.chapters[0].content).toBe('本文');
  book.title = '変更済み'; await saveBook(book);
  expect((await listBooks()).find(b => b.id === book.id)?.title).toBe('変更済み');
  await deleteBook(book.id);
  expect((await listBooks()).find(b => b.id === book.id)).toBeUndefined();
});
it('keeps the episode cache separate and expires old text', async () => {
  const url = 'https://kakuyomu.jp/works/1177354054880000000/episodes/1177354054880000001';
  await episodeCache.put({ url, title: '章', content: '<p>本文</p>', savedAt: Date.now() });
  expect((await episodeCache.get(url))?.content).toBe('<p>本文</p>');
  await episodeCache.put({ url, title: '章', content: '<p>古い本文</p>', savedAt: Date.now() - 8 * 86400000 });
  expect(await episodeCache.get(url)).toBeUndefined();
  expect((await listBooks()).some(book => book.id === url)).toBe(false);
});
