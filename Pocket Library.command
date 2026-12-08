#!/bin/zsh
cd -- "${0:A:h}" || exit 1
# Finder launches with a minimal PATH.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  print 'Node.js 24以上をインストールしてから再度開いてください。'
  read -r '?Enterで閉じます: '
  exit 1
fi
if ! node -e 'if(require("pdfjs-dist/package.json").version!==require("./package.json").dependencies["pdfjs-dist"])process.exit(1);require.resolve("pdfjs-dist/legacy/build/pdf.mjs")' >/dev/null 2>&1; then
  print 'PDF読み込みに必要なライブラリを準備しています（初回のみ）…'
  if ! npm install --omit=dev --ignore-scripts --no-audit --no-fund; then
    print 'PDF機能の準備に失敗しました。カクヨムの取得画面は起動します。'
  fi
fi
node --experimental-strip-types scripts/local-reader.mjs --open
if [[ $? -ne 0 ]]; then
  read -r '?Enterで閉じます: '
fi
