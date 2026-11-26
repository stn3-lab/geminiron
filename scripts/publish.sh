#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_DIR="${1:-${HOME}/.gemini/config/plugins/local-executors}"
BUILD_UI=0

if [[ "${1:-}" == "--build-ui" ]]; then
  BUILD_UI=1
  TARGET_DIR="${2:-${HOME}/.gemini/config/plugins/local-executors}"
elif [[ "${2:-}" == "--build-ui" ]]; then
  BUILD_UI=1
fi

cd "${REPO_ROOT}"

if [[ "${BUILD_UI}" -eq 1 && -f "${REPO_ROOT}/ui/package.json" ]]; then
  echo "[publish] Building MCP App frontend..."
  npm --prefix "${REPO_ROOT}/ui" run build
fi

echo "[publish] Running unit tests..."
python3 -m unittest discover -s tests -v

echo "[publish] Syncing plugin to ${TARGET_DIR}..."
mkdir -p "${TARGET_DIR}"
rsync -a --delete \
  --exclude '.git/' \
  --exclude 'ui/node_modules/' \
  --exclude 'ui/.vite/' \
  --exclude 'ui/dist/' \
  --exclude '__pycache__/' \
  --exclude '*.pyc' \
  --exclude '.pytest_cache/' \
  --exclude '.state/' \
  --exclude '.DS_Store' \
  "${REPO_ROOT}/" "${TARGET_DIR}/"

echo "[publish] Sync complete."

if [[ -n "${ANTIGRAVITY_CSRF_TOKEN:-}" ]]; then
  curl -sf -m 3 -X POST \
    "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers" \
    -H "Content-Type: application/json" \
    -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
    -d '{"serverName": "local-executors_local_executors_bridge"}' \
    >/dev/null 2>&1 || true
fi

echo "[publish] Note: If server/*.py, server/ui/*, or mcp_config.json changed, toggle 'local-executors' off/on in the left sidebar Customizations (or restart Antigravity with Cmd+Q)."
