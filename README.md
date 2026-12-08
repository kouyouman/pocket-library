# Pocket Library

XTEINK X3 / CrossPoint Reader向けのEPUB3変換アプリ。React・Vite・TypeScript・JSZipを使用します。v0.3では **カクヨムのURL取り込み** に加え、**保存したPDF → 縦書き・横書きEPUB** に対応します。

GitHub Pagesへの公開・CIテストとCloudflare Workersの公開は完了しました。実環境ではCloudflareからカクヨムのrobots.txtへのアクセスが403となるため、この経路のURL取得は利用できていません。Macから取得するローカル起動を追加しました。Mac経由のカクヨム取り込みとX3での読書は利用者の実機で成功しました。PDF機能は実際のなろうPDF269ページをMac解析APIで処理できることを確認しました。Safariの画面操作からの取り込みとPDF由来EPUBのX3表示は確認中です。検証状況は [docs/validation.md](docs/validation.md) に記録しています。

## 起動

Node.js 22.13以上（24 LTSを推奨）で、このディレクトリから実行します。

```sh
npm install
npm run dev
```

表示された `http://localhost:5173` を開きます。初回インストールにはネットワーク接続が必要です。生成される `package-lock.json` をコミットし、以降は `npm ci` を使ってください。

ローカルファイル・貼り付けによる変換には取得APIは不要です。TXT / HTML / XHTML / Markdownを取り込み、作品名・著者名・章の順番と選択を編集して「EPUBを生成」→「EPUBをダウンロード」で保存します。

## Cloudflare経由で403になる場合：Macから起動

このフォルダの **`Pocket Library.command` をFinderでダブルクリック**します。Node.js 22.13以上が必要です。Cloudflare設定は不要です。PDF用ライブラリは起動ファイルが初回に自動準備するため、初回だけインターネット接続が必要です。

Safari等で `http://127.0.0.1:8787/pocket-library/` が開きます。同じ作品URLを入力し、「作品・話一覧を取得」を押してください。取得APIは自動でこのMacへ切り替わります。終了するときは起動したターミナルでControl + Cを押します。コマンドから起動する場合：

```sh
npm run local:reader
```

画面・静的ファイルは既存のGitHub Pagesから読み込み、カクヨムへの通信はMacから直接行います。外部にサーバーを公開せず、127.0.0.1のみで待ち受けます。robots確認・Origin検証・30回/分の制限・応答サイズ制限は共通です。Macからの通信も403になる場合はその時点で停止します。

このモードはMac用です。iPhone単独の自動取得は解決していません。作成したEPUBをiPhoneやX3へ転送できます。ローカル画面と公開サイトの本棚は保存先が別で、自動同期しません。ローカル画面にはオフラインキャッシュを登録せず、起動時にはGitHub Pagesへの接続が必要です。


PDF機能を更新した直後は、既に起動しているターミナルでControl + Cを押し、`Pocket Library.command`から開き直してください。古い取得プログラムでは新しいPDF用APIが使えません。依存ライブラリの準備に失敗した場合はカクヨム用の起動は継続し、PDF読み込み画面に再準備の案内が出ます。

## カクヨムの取り込み

1. 「URL」でカクヨムの作品URLを入力します。
2. 取得APIが未設定の場合は「取得機能の接続設定」にWorkerのURLを保存します。自分がデプロイした取得先を使用してください。
3. 「作品・話一覧を取得」を押し、必要な話を選択します。
4. 「選んだ話を本棚に取り込む」を押します。取得は1件ずつ、通信前に約2.1秒の間隔を置きます。
5. 縦書き・横書き、作品名、著者名、章の順番等を確認し、EPUBを生成します。

同じ作品の話を再取り込みすると、その話を元の章位置で更新します。別作品を取り込むと、現在の本を保存して新しい本を作ります。各話の出典URLをEPUBに付けます。

本文は端末のIndexedDBに7日間・最大2,000話キャッシュします。中断・失敗した場合は、同じ話を選んで再実行すると保存済みの本文を再利用します。「取得済みの話も再取得する」で更新できます。ネットワーク要求の自動リトライは行いません。

長編はXHTML断片ごとに自動分割します。取り込み全体が40 Mi文字を超える場合は、話の範囲を分けてください。本文画像・ログインが必要な本文・有料部分の取得には対応しません。取得できた話一覧が実作品の全話を網羅するかは、実サイト検証時に確認してください。

## 保存したPDFをEPUBにする（小説家になろう等）

1. 元サイトの操作でPDFを保存します。なろう公式の縦書きPDFは作品ページ下部の「縦書きPDF」から利用できます（[公式ヘルプ](https://syosetu.com/helpcenter/helppage/helppageid/99/)）。このアプリはPDFをURLから自動取得しません。
2. 新しい作品なら先に「新しい本」を押し、「小説家になろう」→「ファイルを選択」でPDFを選びます。一般の文字入りPDFは「ファイル」からも取り込めます。
3. 「PDFの読み込み設定」で元の組み方向を自動判定・縦書き・横書きから選びます。開始・終了ページを指定でき、ページ番号・繰り返し見出しの除去も切り替えられます。
4. 取り込み後に作品名・著者名・本文の順番を確認します。PDFのしおり、または「第○話／第○章」等の見出しから章を分けます。長い章は既存の処理で軽量化します。
5. 「読み方を選ぶ」で出力EPUBを縦書き・横書きから選び、生成・保存します。元PDFが縦書きでも横書きEPUBにできます。

PDFはPDF.js 5.6.205で処理します。Mac起動ではブラウザから127.0.0.1の取得プログラムへPDFを渡し、このMac内で解析します。外部サーバーへは送信しません。公開サイトを直接開いた場合はブラウザ内で解析します。対応するCMap・標準フォント・Workerを同じサイトから配信し、PDF内のスクリプトは実行しません。

対象は**文字を選択できるPDF**です。画像だけのPDFのOCR、論文の2段組み、図表や元のページレイアウトの復元には未対応です。PDF内画像は取り込みません。元が1ページでも複数の段に分かれるPDFは読む順序が崩れる可能性があります。

文字位置から行・段落を推定します。なろうPDFのように横書きフォントを1文字ずつ縦に並べた形式も、実際の配置から縦書きと判定します。なろうPDFの作品コード・発行者メタデータは表紙の作品名・著者名に置き換え、独立した番号付き章見出しも検出します。短いかなルビは位置が一意に対応する場合のみ再構成し、判定できない小さな文字は捨てずに本文へ残します。ルビ・改行・段落・章分けは完全再現を保証しないため、本文プレビューを確認してください。タイトル・著者はPDFメタデータから取り込み、タイトルがなければファイル名を使用します。

1ファイル15 MB・1回40 MB、選択範囲は2,000ページまで、抽出文字量は20 Mi文字までです。進捗表示・中止が可能で、失敗・中止時は本棚へ部分追加しません。文字コピー制限付き・パスワード付きPDFは取り込みません。

## 縦書き

日本語の新しい本は縦書きが既定です。

- `writing-mode: vertical-rl` と `-epub-writing-mode`、右から左へのページ送りを出力します。
- HTMLのルビと、TXTの `漢字《かんじ》` / `｜宇宙《そら》` に対応します。
- 短い2桁数字・`!?` 等に縦中横を付けます。原文の文字やルビの読みは変更しません。
- 横書きへの切り替えも残しています。
- 528 × 792 pxの白黒PNG表紙とNAV / NCX目次を自動生成します。表紙キャンバスの寸法は実機解像度を保証する値ではありません。
- 字体を埋め込まず、CrossPoint Reader側のフォントを使用します。CSSやルビの実機描画は別途確認が必要です。

カクヨムの解析と日本語CSSは [hirsaeki/kakuyomu-downloader](https://github.com/hirsaeki/kakuyomu-downloader) から移植・改良しました。参照コミット、変更点、MITの表記は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を参照してください。元のダウンローダーにも縦書きCSSがあります。

## 公開構成

| 部分 | 公開先 | 役割 |
| --- | --- | --- |
| React画面 | GitHub Pages | 話の選択、端末内保存、EPUB生成 |
| `worker/` | Cloudflare Workers | カクヨムの公開作品・話ページの取得 |

GitHub Pagesは静的ホスティングです。取得用の実行処理はWorkerへ置きます。本文はWorkerで永続保存・公開ファイル化せず、要求したブラウザへ返します。サイト本体を配信するGitHubおよび通信を中継するCloudflareは通常の通信情報を処理します。

### 1. Cloudflare Workers

Cloudflareアカウントを作成し、次の手順で取得APIを用意します。

```sh
npx wrangler login
npm run worker:deploy
```

`worker/wrangler.jsonc` に設定を用意しています。既定の許可Originは `https://kouyouman.github.io` とローカル開発用URLです。別のGitHubアカウント・独自ドメインを使う場合は `ALLOWED_ORIGINS` を変更してください。

デプロイ後に表示される `https://pocket-library-kakuyomu.<subdomain>.workers.dev` をアプリの接続設定へ保存します。接続先URLは公開情報であり、Cloudflare APIトークンをアプリへ入力する必要はありません。

CloudflareのダッシュボードからGitHubリポジトリを接続してデプロイする場合、プロジェクトルートを使い、デプロイコマンドを `npx wrangler deploy --config worker/wrangler.jsonc` に設定します。Worker名は `pocket-library-kakuyomu` に合わせてください。

ローカル開発用Workerは別のターミナルで起動します。

```sh
npm run worker:dev
```

画面側の接続先を `http://localhost:8787` に設定します。iPhoneでの本番利用にはHTTPSの取得APIを使用してください。

### 2. GitHub Pages

**この `pocket-library` ディレクトリの内容をリポジトリのルートに置く構成**です。

1. GitHubに公開リポジトリ `pocket-library` を作り、コードを `main` へpushします。
2. Settings → Pages → Sourceを **GitHub Actions** に設定します。
3. 既定の取得先を配信する場合、Settings → Secrets and variables → Actions → **Variables** に `KAKUYOMU_API_URL` を作り、Workerの公開URLを設定します。トークンは入れません。設定しなくてもアプリ内で接続先を保存できます。
4. `.github/workflows/deploy.yml` がテスト・ビルド後にPagesへデプロイします。

ワークフローは `VITE_BASE_PATH=/<リポジトリ名>/` を自動設定します。ユーザーサイト直下・独自ドメインなら `/` に変更してください。手動ビルドの場合：

```sh
VITE_BASE_PATH=/pocket-library/ VITE_KAKUYOMU_API_URL=https://YOUR_WORKER.workers.dev npm run build
```

サブディレクトリのまま別のリポジトリへ置く場合は、Actionsの `run` ステップの `working-directory` を `pocket-library` に、artifactのpathを `pocket-library/dist` に変更します。

取得処理は対象ホスト・URLパスを限定し、robots.txt、応答サイズ、タイムアウト、レート制限を確認します。別ホストへのリダイレクトや認証情報の転送は行いません。各ソースの確認資料は [docs/source-policy.md](docs/source-policy.md) にあります。

## PWAとiPhone

```sh
npm run build
npm run preview
```

Service Workerは本番ビルドだけで登録します。アプリ本体を初回オンライン利用後にキャッシュし、以後はオフラインでも保存済みの本やローカル入力からEPUBを作れます。新しい作品の取得には接続が必要です。

iPhoneはSafariの共有メニュー →「ホーム画面に追加」。生成後に「EPUBをダウンロード」または「共有 / ファイルに保存」で保存します。生成と保存を分け、Safariの操作制限に対応しています。保存したEPUBをX3のSDカードへコピーして開きます。

本棚とキャッシュはこのブラウザ内に保存されます。サイトデータ削除、プライベートブラウズ、OSの容量整理で消える場合があります。必要な本はダウンロードして保管してください。端末間の同期はありません。

## テスト

```sh
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

- `npm run test:network`：追加パッケージ不要のNodeテスト。取得Worker、URL検証、robots、レート制限、縦中横、章の更新を確認します。
- `npm run test:pdf`：PDF.jsで実際の日本語縦書き・横書きPDFを解析し、文字順・メタデータ・章・範囲・句読点・中止・制限PDF・ルビの配置を検証します。
- `npm run test:unit`：Vitest。文字コード、ルビ、HTML無害化、章分割、EPUB構造、IndexedDB、移植したカクヨム解析、キャッシュ利用を確認します。
- `npm run test:e2e`：ChromiumとiPhoneサイズのWebKit。URL入力→話選択→縦書きEPUB保存を、合成した応答で確認します。外部の小説本文はテストに使用しません。

厳密な規格検査には [EPUBCheck](https://github.com/w3c/epubcheck) を使用してください。

```sh
java -jar /path/to/epubcheck.jar /path/to/book.epub
```

## その他の入力と制限

TXT / HTML / Markdownの貼り付け・複数ファイル、UTF-8 / Shift_JIS / UTF-16 BOM等、画像除外、章の編集・並べ替え・選択、日本語 / English UIに対応します。ローカルファイルは1件15 MB・合計40 MBまで。画像を残す場合も埋め込みPNG / JPEGのみで、外部画像は取得しません。

ZIP / EPUB入力は未実装です。PDF入力の対応範囲は上記を参照してください。青空文庫のZIPは先に解凍してください。青空文庫の外字・傍点・複雑な注記は完全変換しません。なろう・Gutenberg等は既存の保存ファイル用パーサーを残し、今回のURL取得対象には加えていません。
