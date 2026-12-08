# コンテンツソースと取得方針

確認日：2026-12-08。ここでは公式の一次資料を確認した結果と、このMVPの実装判断を区別します。各作品の権利や利用可能な範囲は、利用者自身でも確認してください。

| ソース | 公式資料から確認した内容 | このMVPの対応 |
| --- | --- | --- |
| 青空文庫 | 著作権の切れた作品は形式変換・ルビ注記変更等が認められる。保護期間中の作品には別の条件がある | 手動保存したTXT / HTMLを入力。Shift_JIS、ルビ、本文・書誌クレジット抽出に対応。URL取得は未実装 |
| Project Gutenberg | 通常のサイトは人間の利用を前提とし、自動アクセスには指定された例外的取得手段がある。米国外の権利状態は保証しない | 通常ページの自動取得を実装しない。手動保存したTXT / HTMLを入力し、ライセンス表記を保持 |
| 小説家になろう | 公式API以外の自動アクセスを禁止。公式ヘルプに本文・連載目次の機械取得を違反例として明記。API未提供データの機械取得も禁止 | 本文・目次とも取得しない。公式APIの書誌情報取得もMVPでは未実装。自己原稿・許諾済み入力のみ |
| カクヨム | 利用規約の知的財産権・私的利用等の条件がある。今回、本文取得を許可する公開APIは確認できなかった | 自動取得の許可があるとは判断せず、自己原稿・許諾済み入力を扱う。規約があらゆる自動取得を一律禁止すると断定するものではない |
| 一般Web | サイト・作品ごとに権利・規約・配信手段が異なる | 一括取得しない。利用可能なファイル / 本文を入力 |

## 一次資料

- [青空文庫収録ファイルの取り扱い規準](https://www.aozora.gr.jp/guide/kijyunn.html)
- [青空文庫：ダウンロードと解凍](https://www.aozora.gr.jp/guide/download.html)
- [Project Gutenberg: Robot Access](https://www.gutenberg.org/policy/robot_access.html)
- [Project Gutenberg: Terms of Use](https://www.gutenberg.org/policy/terms_of_use.html)
- [カクヨム：利用規約](https://kakuyomu.jp/legal/tos)
- [小説家になろう：利用規約](https://syosetu.com/site/rule/)
- [小説家になろう：アプリ・Webサイト開発の注意点](https://syosetu.com/helpcenter/helppage/helppageid/183)
- [なろうデベロッパー：利用ガイドライン](https://dev.syosetu.com/site/guideline/)

## 実装境界

アダプターの責務はURL識別、取り込み案内、**既に渡された文字列**の解析です。アダプターには `fetch` 機能を持たせていません。CORSプロキシ、認証・ペイウォール回避、連載巡回、非公式APIを実装していません。

一般HTML入力でも外部画像を取得しません。スクリプト・イベント属性・外部スタイル等を削除し、必要なXHTMLタグのみを再構成します。

## EPUBとデプロイの参照仕様

- [W3C EPUB 3.3](https://www.w3.org/TR/epub-33/)：OCFのmimetype、EPUB package、navigation、writing direction。
- [Vite: Deploying a Static Site](https://vite.dev/guide/static-deploy)：GitHub PagesのbaseとActions構成。
