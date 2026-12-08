#!/bin/zsh
cd -- "${0:A:h}" || exit 1
# Finder launches with a minimal PATH.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  print 'Node.js 24以上をインストールしてから再度開いてください。'
  read -r '?Enterで閉じます: '
  exit 1
fi
node --experimental-strip-types scripts/local-reader.mjs --open
if [[ $? -ne 0 ]]; then
  read -r '?Enterで閉じます: '
fi
