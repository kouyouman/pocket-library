# Pocket Library

XTEINK X3 / CrossPoint Reader 向けの、端末内で完結するEPUB3変換アプリ。React・Vite・TypeScript・JSZipを使用します。日本語 / English UI、スマートフォン・PC、PWAに対応します。

## 起動

Node.js **22.12以上**を用意し、このディレクトリで実行します。

```sh
npm install
npm run dev
```

表示された `http://localhost:5173` を開きます。同じWi-Fiのスマートフォンからは、表示されるNetwork URLを開けます。開発サーバーはLANに公開されるため、信頼できるネットワークで利用してください。PWA・共有機能は **HTTPSかlocalhost** が必要です。iPhoneでの常用にはGitHub PagesのHTTPSを利用してください。

初回の `npm install` で生成される `package-lock.json` をリポジトリへコミットし、以降は `npm ci` を使ってください。依存パッケージの取得にはネットワーク接続が必要です。

## 使い方

1. TXT・HTML・Markdownを選ぶか、本文を直接貼り付けます。複数ファイルに対応します。必要に応じて取り込み元・文字コードを選んでください。
2. 作品名・著者名を編集し、章のチェックと上下ボタンで収録する章・順番を調整します。「章を追加」で直接執筆もできます。
3. 縦書き / 横書き、本文の言語、画像除外を選びます。
4. 「EPUBを生成」後、「EPUBをダウンロード」で保存します。iPhoneでは「共有 / ファイルに保存」も使えます。生成と保存を分け、Safariのユーザー操作制限に対応しています。
5. 保存した `.epub` をX3のSDカードへコピーし、CrossPoint Readerで開きます。

本棚はIndexedDBに自動保存されます。ブラウザ・端末間の同期はありません。サイトデータ削除、プライベートブラウズ、OSによるストレージ整理で消える場合があります。必要な本はEPUBとしても保存してください。本文をサーバーへ送信する処理はありません。

## 最初の対応サイト：カクヨム・小説家になろう

取り込み画面のボタンからサイトを選び、利用許可のある本文を貼り付けるか、適法に保存したHTML / TXTを選びます。対応サイトのHTMLでは本文領域を抽出し、ルビを保持します。カクヨムは作品名とエピソード名を分け、なろうは前書き・本文・後書きを選択できる章にします。保存HTMLの構造が異なる場合は「ローカル」として取り込み、不要な部分を編集してください。

**この「対応」は保存ファイル・本文入力の変換です。URLから本文や全話を自動ダウンロードする機能ではありません。** なろうは公式API以外の本文・目次の機械取得を禁止しています。カクヨムも本文取得を許可する公開APIを確認できていないため、自動取得を行いません。

## MVPの対応範囲

| 項目 | 内容 |
| --- | --- |
| 入力 | TXT / HTML / XHTML / Markdown、貼り付け、章の直接編集 |
| 文字コード | UTF-8・Shift_JIS・UTF-16 BOM自動判定、HTMLのcharset検出、手動指定。出力は常にUTF-8 |
| ルビ | HTMLのruby / rt / rp、青空文庫の `漢字《かんじ》`・`｜宇宙《そら》` |
| 章 | H1 / H2の自動章分割、章選択・並べ替え・削除、長編の自動分割 |
| 出力 | EPUB3、NAV目次・NCX目次、縦書きCSSとRTL綴じ方向、横書きとLTR綴じ方向 |
| 表紙 | 528 × 792の白黒PNGを自動生成。表紙のキャンバス寸法であり、実機の画素数を保証するものではありません |
| 画像 | 初期設定は除外。残す場合は埋め込みdata URIのPNG / JPEGのみ。外部URLや相対パス画像は取得しません |
| 保存 | IndexedDBで複数冊保存、EPUBダウンロード・対応端末ではWeb Share |
| PWA | アプリ本体をビルド時にプリキャッシュ。初回オンライン利用後はオフライン変換可 |
| URL | ソースを判別し利用条件・取り込み方法を案内、出典URLをEPUBメタデータに記録。本文取得は未実装 |

各ソースは `src/adapters/` の独立したアダプターです。MVPはローカルファイル / 本文入力を優先し、**ネットワークから本文・目次を取得する処理は含みません**。カクヨム・なろうのアダプターも、利用者が適法に用意した入力を処理するパーサーです。取得可能な範囲は「渡されたファイル・本文内」のみで、連載全話を自動巡回する機能はありません。

詳しい確認内容・公式URLは [docs/source-policy.md](docs/source-policy.md) を参照してください。取得機能を追加する場合は、公式規約・API・配信方法・CORSを改めて確認し、許可された範囲に限定してください。プロキシによる制限回避や有料 / 認証コンテンツの取得は実装していません。

## 軽量化と制約

- 書体を埋め込まず、不要なスクリプト・CSS・広告用リソース・外部リンクを除去します。HTMLのレイアウトを完全には再現しません。
- 1ファイル15 MB・1回合計40 MBまで。メモリの少ないスマートフォンでは小さく分けて取り込んでください。
- 本文は約24,000文字相当のXHTML断片ごとに分割します。これはバイト数の上限ではありません。ルビは途中で切らず保持するため、極端に長いルビや埋め込み画像はこの目安を超えることがあります。
- ZIP圧縮はDEFLATE。`mimetype` は先頭に無圧縮で格納します。DRMは付加しません。
- ZIP入力・EPUB入力・PDF・Word・外部画像収集・フォント埋め込みは対象外です。青空文庫のZIPは先に解凍してください。
- 青空文庫の注記・外字・傍点・複雑な段組みは完全変換しません。底本・入力者等の情報を保持し、変換後に確認してください。
- 一般HTMLは `article` / `main` 等を優先して取り込みます。構成次第で不要な部分が残るため、章編集で確認してください。
- プレビューは目安です。実機のフォント・ルビ描画・CSS対応・改ページはCrossPointのバージョンに依存します。X3実機の表示確認は別途必要です。
- 対象目安：iOS / iPadOS 17以降のSafari、現行Chrome / Edge / Firefox。WebKit自動テストは実機Safariの完全な代替ではありません。

## PWA

```sh
npm run build
npm run preview
```

Service Workerは本番ビルドだけで登録されます。iPhoneはSafariの共有メニューから「ホーム画面に追加」。初回にページを開き、キャッシュの準備が終わるとオフラインで動きます。キャッシュにはアプリ本体だけを保存し、取り込んだ書籍はIndexedDBに保存します。

## テスト

```sh
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

- `adapters.test.ts`：カクヨムの作品・章・著者・ルビ、なろうの新旧HTMLと前書き・後書きの分離（合成した入力例）。
- `content.test.ts`：UTF-8 / Shift_JIS / UTF-16、ルビ、HTML無害化、長文の分割・文字保持、ソース識別。
- `epub.test.ts`：ZIP先頭・無圧縮mimetype、XML整形式、container・manifest・spine・目次参照、章順・選択、UTF-8、縦書き / 横書き、表紙・画像、長編分割。
- `storage.test.ts`：IndexedDBの保存・更新・削除。
- `tests/e2e/`：ChromiumとiPhoneサイズのWebKitで取り込み→編集→保存→再読込→生成→ダウンロード、言語切り替え、URL取得をしないこと、オフライン。

厳密な規格検査には、W3Cの [EPUBCheck](https://github.com/w3c/epubcheck) に生成EPUBを渡してください。

```sh
java -jar /path/to/epubcheck.jar /path/to/book.epub
```

このリポジトリにテストが含まれていることと、各環境での実行成功は別です。この作業環境での実行結果は [docs/validation.md](docs/validation.md) に記録します。

## GitHub Pagesへのデプロイ

**この `pocket-library` ディレクトリの内容を、公開先リポジトリのルートに置く構成**です。GitHubへのアップロード・公開自体はまだ行っていません。

1. GitHubでリポジトリ（例：`pocket-library`）を作成し、このディレクトリの内容を `main` にpushします。
2. Settings → Pages → Build and deployment → Sourceを **GitHub Actions** に設定します。
3. `.github/workflows/deploy.yml` がテスト・ビルド後、Pagesへデプロイします。
4. `https://<ユーザー名>.github.io/<リポジトリ名>/` を開きます。

ワークフローはリポジトリ名から `VITE_BASE_PATH=/<リポジトリ名>/` を設定します。`<ユーザー名>.github.io` リポジトリ直下や独自ドメインで使う場合は `/` に変更してください。手動ビルドの場合：

```sh
VITE_BASE_PATH=/pocket-library/ npm run build
```

このアプリを別プロジェクトのサブディレクトリに置いたまま公開する場合は、Actionsの各 `run` ステップに `working-directory: pocket-library` を設定し、artifactのpathを `pocket-library/dist` に変更してください。SPAルーターは使わないため、追加の404リダイレクトは不要です。

GitHub Pagesのホストには通常のアクセスログが残り得ます。アプリ内の本文変換・保存には通信を使用せず、アクセス解析や外部フォントも導入していません。
