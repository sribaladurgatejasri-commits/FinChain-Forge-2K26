#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/.."
DEMO_ACCESS_PASSWORD="${DEMO_ACCESS_PASSWORD:-}"
if [ ${#DEMO_ACCESS_PASSWORD} -lt 12 ]; then
  echo "Set DEMO_ACCESS_PASSWORD (at least 12 characters) in the hosting secret settings." >&2
  exit 1
fi
export RPC_URL=http://127.0.0.1:8545 AI_URL=http://127.0.0.1:8000
export FRONTEND_ORIGIN="${RENDER_EXTERNAL_URL:-http://localhost:${PORT:-10000}}"
pids=()
cleanup() { if [ "${#pids[@]}" -gt 0 ]; then kill "${pids[@]}" 2>/dev/null || true; fi; }
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
# Original prototype's local chain and JSON data must share the same lifetime.
# Never use a persistent volume with this ephemeral demo container.
if [ -e blockchain/deployment.json ] || [ -e backend/data/store.json ]; then
  echo "Stale local chain/data found. Use a fresh container; no existing records were deleted." >&2
  exit 1
fi
(cd blockchain && exec ../node_modules/.bin/hardhat node --hostname 127.0.0.1) & pids+=($!)
(cd ai-service && exec python -m uvicorn main:app --host 127.0.0.1 --port 8000) & pids+=($!)
node scripts/wait-chain.cjs
npm run deploy
PORT=5000 node backend/server.cjs & pids+=($!)
node scripts/cloud-proxy.cjs & pids+=($!)
echo "FinChain demo gateway started; checking system health."
wait -n "${pids[@]}"
echo "A required service stopped; shutting down the demo." >&2
exit 1
