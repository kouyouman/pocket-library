import { expect, it } from 'vitest';
import { makeBook, makeChapter } from '../src/types';
import { deleteBook, listBooks, saveBook } from '../src/lib/storage';
it('persists, replaces and deletes full book records in IndexedDB', async () => {
  const book = makeBook(); book.title = '保存テスト'; book.chapters = [makeChapter('章', '本文')];
  await saveBook(book);
  expect((await listBooks()).find(b => b.id === book.id)?.chapters[0].content).toBe('本文');
  book.title = '変更済み'; await saveBook(book);
  expect((await listBooks()).find(b => b.id === book.id)?.title).toBe('変更済み');
  await deleteBook(book.id);
  expect((await listBooks()).find(b => b.id === book.id)).toBeUndefined();
});
