# コンテンツソースと取得範囲

確認・更新日：2026-12-09。各サイトの確認資料と、現在の実装範囲を記録します。

| ソース | 確認した公式資料・機能 | 現在の実装 |
| --- | --- | --- |
| カクヨム | 利用規約に私的利用、営利目的、権利表示、運営妨害等の条件がある。本文の公開APIは確認できていない。公式の作者向けバックアップあり | 今回の開発対象。既存OSSのHTML解析と縦書きCSSを移植し、公開作品のURL→話選択→EPUBの経路を実装。Workerが対象URL・robots・レート等を確認する。ライブサイトでの動作は未検証 |
| 小説家になろう | 公式APIに作品情報を提供。読者向けTXT機能は2026-03-26終了、縦書きPDFは公式ヘルプで案内。作者向けバックアップは継続 | 保存済みHTML / TXTの解析のみ。URLから本文や目次を自動取得しない。PDF入力も未実装 |
| 青空文庫 | 著作権の切れた作品は形式変換・ルビ注記変更等が認められる。保護期間中の作品には別条件あり | 手動保存したTXT / HTML、Shift_JIS、ルビ、書誌クレジットを扱う |
| Project Gutenberg | 通常サイトの自動アクセスは指定された例外的取得手段に限定。米国外の権利状態は保証しない | 保存済みTXT / HTMLの入力のみ。ライセンス表記を保持 |
| 一般Web | 作品・サイトごとに条件・配信手段が異なる | 利用できるファイル / 本文入力のみ |

カクヨムの取得機能は、ログイン不要で閲覧できる作品・話ページに対象を限定します。Workerはカクヨム以外のホスト・指定外のパスを取得せず、Cookieや認証情報を転送しません。取得結果をサーバーの書籍一覧や公開ファイルとして再配布する機能はありません。通信量・アクセス制御の実装は、サービス側の許諾そのものを示すものではありません。

取得元のHTMLは画面へ直接挿入せず、必要な本文タグとルビを再構成します。外部スクリプトや外部画像は実行・取得しません。出典URLを各話と書籍のメタデータに記録します。

## 公式の一次資料

- [カクヨム：利用規約](https://kakuyomu.jp/legal/tos)
- [カクヨム：当サービスを無断で利用する行為につきまして](https://kakuyomu.jp/info/entry/2018/04/23/175555)
- [カクヨム：自作のバックアップ](https://kakuyomu.jp/help/entry/download_works)
- [小説家になろう：アプリ・Webサイト開発の注意点](https://syosetu.com/helpcenter/helppage/helppageid/183)
- [なろう：TXTダウンロード機能廃止](https://blog.syosetu.com/article/view/article_id/5114/)
- [なろう：縦書きPDF](https://syosetu.com/helpcenter/helppage/helppageid/99/)
- [なろうデベロッパー：利用ガイドライン](https://dev.syosetu.com/site/guideline/)
- [青空文庫：収録ファイルの取り扱い規準](https://www.aozora.gr.jp/guide/kijyunn.html)
- [Gutenberg: Robot Access](https://www.gutenberg.org/policy/robot_access.html)
- [Gutenberg: Terms of Use](https://www.gutenberg.org/policy/terms_of_use.html)

## 技術資料と再利用元

- [hirsaeki/kakuyomu-downloader](https://github.com/hirsaeki/kakuyomu-downloader)：参照・移植範囲は [第三者表記](../THIRD_PARTY_NOTICES.md) に記載。
- [W3C EPUB 3.3](https://www.w3.org/TR/epub-33/)
- [Vite: GitHub Pages](https://vite.dev/guide/static-deploy)
- [Cloudflare Workers: Rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
- [Cloudflare Workers: Dashboard](https://developers.cloudflare.com/workers/get-started/dashboard/)
