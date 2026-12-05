#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEFAULT_TARGET_DIR="${HOME}/.gemini/config/plugins/geminiron"
TARGET_DIR="${GEMINIRON_PLUGIN_DIR:-${DEFAULT_TARGET_DIR}}"
PACKAGE_ID="com.stn3.geminiron"
STATE_DIR="${HOME}/.gemini/antigravity/plugin_data/geminiron"
BUILD_UI=0
SKIP_TESTS=0
TARGET_SET=0

usage() {
  echo "Usage: $0 [--build-ui] [--skip-tests] [<target_dir>]" >&2
}

while [[ "$#" -gt 0 ]]; do
  case "$1" in
    --build-ui)
      BUILD_UI=1
      ;;
    --skip-tests)
      SKIP_TESTS=1
      ;;
    --*)
      echo "[publish] Unknown option: $1" >&2
      usage
      exit 2
      ;;
    *)
      if [[ "${TARGET_SET}" -eq 1 ]]; then
        echo "[publish] Unexpected extra argument: $1" >&2
        usage
        exit 2
      fi
      TARGET_DIR="$1"
      TARGET_SET=1
      ;;
  esac
  shift
done

cd "${REPO_ROOT}"

if [[ "${SKIP_TESTS}" -eq 0 ]]; then
  echo "[publish] Typechecking and running unit tests..."
  npm run typecheck
  npm run build
  npm test
else
  echo "[publish] Building Node entrypoints (tests skipped)..."
  npm run build
fi

if [[ "${BUILD_UI}" -eq 1 || ! -f "${REPO_ROOT}/dist/ui/dashboard.html" ]]; then
  echo "[publish] Building MCP App frontend..."
  npm run build:ui
fi

echo "[publish] Syncing plugin to ${TARGET_DIR}..."
mkdir -p "${TARGET_DIR}"
rsync -a --delete \
  --exclude '.git' \
  --exclude '.gitignore' \
  --exclude '.DS_Store' \
  --exclude 'node_modules' \
  --exclude '/ui/' \
  --exclude '/src/' \
  --exclude '/tests/' \
  --exclude '/.test-dist/' \
  --exclude '/.scratch-sketch/' \
  --exclude '/scripts/' \
  --exclude '/package.json' \
  --exclude '/package-lock.json' \
  --exclude '/tsconfig.json' \
  --exclude '/server/' \
  --exclude '__pycache__/' \
  --exclude '*.pyc' \
  "${REPO_ROOT}/" "${TARGET_DIR}/"

for stale in server ui scripts tests; do
  if [[ -d "${TARGET_DIR}/${stale}" ]]; then
    rm -rf "${TARGET_DIR:?}/${stale}"
  fi
done
find "${TARGET_DIR}" -name '*.py' -type f -delete
find "${TARGET_DIR}" -name '__pycache__' -type d -prune -exec rm -rf {} +

echo "[publish] Sync complete."

# --- State directory --------------------------------------------------------
echo "[publish] Preparing state directory ${STATE_DIR}..."
mkdir -p "${STATE_DIR}"
printf '%s\n' "${PACKAGE_ID}" > "${STATE_DIR}/.package-id"

if [[ -n "${ANTIGRAVITY_CSRF_TOKEN:-}" ]]; then
  if ! curl -sf -m 3 -X POST \
    "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers" \
    -H "Content-Type: application/json" \
    -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
    -d '{"serverName": "geminiron_geminiron_bridge"}' \
    >/dev/null 2>&1; then
    echo "[publish] WARNING: RefreshMcpServers call failed; restart Antigravity or toggle the plugin." >&2
  fi
fi

echo "[publish] Note: If dist/*, hooks.json, or mcp_config.json changed, toggle 'GeminIron' ('geminiron') off/on in the left sidebar Customizations (or restart Antigravity with Cmd+Q)."
