import { test, expect } from '@playwright/test';
import JSZip from 'jszip';
import { readFile } from 'node:fs/promises';

test('paste → reorder/select → save → generate → download', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: '本文入力', exact: true }).click();
  await page.getByLabel('形式', { exact: true }).selectOption('markdown');
  await page.getByLabel('本文', { exact: true }).fill('# 第一章\n\n漢字《かんじ》🚀\n\n# 第二章\n\n次のページ');
  await page.getByRole('button', { name: '章として取り込む' }).click();
  await page.getByLabel('作品名', { exact: true }).fill('手のひらの宇宙');
  await page.getByLabel('著者名', { exact: true }).fill('koyoman');
  await page.getByRole('button', { name: '下へ: 第一章', exact: true }).click();
  await page.getByRole('checkbox', { name: '出力に含める: 第一章', exact: true }).uncheck();
  await expect(page.getByRole('status').filter({ hasText: '端末に保存済み' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('作品名', { exact: true })).toHaveValue('手のひらの宇宙');
  await expect(page.getByRole('checkbox', { name: '出力に含める: 第一章', exact: true })).not.toBeChecked();
  await page.getByRole('button', { name: 'EPUBを生成 →', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'EPUBができました' })).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'EPUBをダウンロード ↓', exact: true }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('手のひらの宇宙.epub');
  const zip = await JSZip.loadAsync(await readFile((await download.path())!));
  const nav = await zip.file('EPUB/nav.xhtml')!.async('string');
  expect(nav).toContain('第二章'); expect(nav).not.toContain('第一章');
  expect((await zip.file('EPUB/images/cover.png')!.async('uint8array')).slice(0, 4)).toEqual(new Uint8Array([137, 80, 78, 71]));
  await page.getByLabel('作品名', { exact: true }).fill('変更後');
  await expect(page.getByRole('heading', { name: 'EPUBができました' })).not.toBeVisible();
});

test('imports files, switches language, opens shelf and fits a phone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'ファイル', exact: true }).click();
  await expect(page.getByRole('button', { name: 'ファイルを選択', exact: false })).toBeEnabled();
  await page.locator('#file-input').setInputFiles([
    { name: '日本語.txt', mimeType: 'text/plain', buffer: Buffer.from('日本語🚀\n\n漢字《かんじ》') },
    { name: 'second.md', mimeType: 'text/markdown', buffer: Buffer.from('# 次の章\n\n本文') },
  ]);
  await expect(page.getByRole('button', { name: '日本語', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '本棚', exact: true }).click();
  await expect(page.getByRole('heading', { name: '日本語', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await expect(page.getByRole('heading', { name: 'Library', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('URL guidance never retrieves remote novel bodies', async ({ page }) => {
  const external: string[] = [];
  page.on('request', request => { if (/syosetu|kakuyomu|gutenberg|aozora/.test(request.url())) external.push(request.url()); });
  await page.goto('/');
  await page.getByRole('tab', { name: 'URL', exact: true }).click();
  await page.getByLabel('カクヨムの作品URL').fill('https://ncode.syosetu.com/n1234a/');
  await page.getByRole('button', { name: '対応方法を確認・出典を保存' }).click();
  await expect(page.getByText('公式API以外による本文・目次の機械的な取得は禁止されています。', { exact: false })).toBeVisible();
  expect(external).toEqual([]);
});

test('cached PWA loads offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('tab', { name: '本文入力', exact: true })).toBeVisible();
  await expect(page.getByText('オフライン', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'サンプルを試す' }).click();
  await page.getByRole('button', { name: 'EPUBを生成 →', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'EPUBができました' })).toBeVisible();
});

test('Kakuyomu URL → selected episode → vertical EPUB with ruby', async ({ page }) => {
  const work = 'https://kakuyomu.jp/works/1177354054880000000';
  const first = work + '/episodes/1177354054880000001';
  const second = work + '/episodes/1177354054880000002';
  const requested: string[] = [];
  await page.route('https://pocket-api.example/page', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST,OPTIONS', 'access-control-allow-headers': 'content-type' };
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers }); return; }
    const { url } = route.request().postDataJSON() as { url: string }; requested.push(url);
    const html = url === work
      ? `<h1>テスト作品</h1><span class="partialGiftWidgetActivityName">テスト作者</span><ol id="toc"><li><a href="${first}">第一話</a></li><li><a href="${second}">第二話</a></li></ol>`
      : '<h1 class="widget-episodeTitle">第二話</h1><div class="widget-episodeBody"><p>第12話、<ruby>宇宙<rt>そら</rt></ruby>へ。</p></div>';
    await route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify({ url, html }) });
  });
  await page.goto('/');
  await page.getByLabel('取得APIのURL', { exact: true }).fill('https://pocket-api.example');
  await page.getByRole('button', { name: '接続先を保存', exact: true }).click();
  await page.getByLabel('カクヨムの作品URL', { exact: true }).fill(work);
  await page.getByRole('button', { name: '作品・話一覧を取得', exact: false }).click();
  await page.getByRole('checkbox', { name: '第一話', exact: true }).uncheck();
  await page.getByRole('button', { name: '選んだ話を本棚に取り込む', exact: false }).click();
  await expect(page.getByLabel('作品名', { exact: true })).toHaveValue('テスト作品');
  await expect(page.getByLabel('組み方向', { exact: true })).toHaveValue('vertical');
  await page.getByRole('button', { name: 'EPUBを生成 →', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'EPUBができました' })).toBeVisible();
  const promise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'EPUBをダウンロード ↓', exact: true }).first().click();
  const download = await promise;
  const zip = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(await zip.file('EPUB/styles.css')!.async('string')).toContain('writing-mode: vertical-rl');
  const body = await zip.file('EPUB/text/chapter-1-1.xhtml')!.async('string');
  expect(body).toContain('<rt>そら</rt>'); expect(body).toContain('class="tcy"'); expect(body).toContain(second);
  expect(await zip.file('EPUB/nav.xhtml')!.async('string')).not.toContain('第一話');
  expect(requested).toEqual([work, second]);
});
