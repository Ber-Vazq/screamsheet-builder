#!/usr/bin/env bash
# Usage: npm run build && bash script/run-browser.sh [suite ...]
# Every run owns its own local server, database and temporary working directory.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
test -f "$root/dist/index.cjs" || { echo "Run npm run build first."; exit 1; }
if [ "$#" -eq 0 ]; then
  set -- legacy builder phase6 phase7 phase8 phase9 upgrades studio campaign presentation offline discovery
fi
run() (
  set -e
  suite="$1"
  [[ "$suite" =~ ^[a-z0-9-]+$ ]] || exit 2
  script="$root/script/e2e-$suite.py"
  if [[ "$suite" == benchmark ]]; then script="$root/script/benchmark.py"; fi
  test -f "$script" || { echo "Unknown suite: $suite" >&2; exit 2; }
  sandbox="$(mktemp -d)"
  cd "$sandbox"
  port="$(node -e 'const s=require("node:net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
  NODE_ENV=production PORT="$port" node "$root/dist/index.cjs" > server.log 2>&1 &
  server=$!
  trap 'kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; rm -rf -- "$sandbox"' EXIT
  echo "=== $suite on localhost:$port ==="
  curl -fs --retry 6 --retry-connrefused "http://127.0.0.1:$port/" -o /dev/null || { tail -20 server.log; exit 1; }
  kill -0 "$server"
  python "$root/script/seed-legacy.py"
  sed "s/localhost:5000/localhost:$port/g" "$script" |
    PYTHONPATH="$root/script" TEST_PORT="$port" python -Bu -
  echo "DONE: $suite"
)
for name in "$@"; do run "$name"; done
