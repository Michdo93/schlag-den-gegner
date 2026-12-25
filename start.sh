#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Node.js 20 oder neuer fehlt: https://nodejs.org"; exit 1; }
[ -d node_modules ] || npm install || exit 1
(sleep 2; xdg-open http://localhost:3000/regie || open http://localhost:3000/regie) >/dev/null 2>&1 &
exec npm start
