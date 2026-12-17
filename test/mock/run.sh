#!/bin/bash
# run.sh <hook.js> <out> [query]
cd "$(dirname "$0")/../.."
export NOTA_TEST_STRIP=1 NOTA_OUT=$2 NOTA_TEST_DIR=${DIR:-$(mktemp -d)} NOTA_TEST_URL="http://127.0.0.1:8765/$3" NOTA_TEST_HOOK=$PWD/test/mock/$1 NOTA_TEST_FEED=http://127.0.0.1:8765/feed/
node -e "require('./test/mock/server.js')(8765).then(()=>setTimeout(()=>process.exit(),${T:-60}*1000))" & S=$!
sleep .6
timeout ${T:-60} xvfb-run -a -s "-screen 0 1400x900x24" node_modules/electron/dist/electron . --no-sandbox --disable-gpu 2>&1 | grep -vE "dbus|ERROR:|gpu|GLib|libva|^$"
kill $S 2>/dev/null; echo "--- журнал"; cat $NOTA_TEST_DIR/nota.log 2>/dev/null
