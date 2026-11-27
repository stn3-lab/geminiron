#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEFAULT_TARGET_DIR="${HOME}/.gemini/config/plugins/geminiron"
TARGET_DIR="${GEMINIRON_PLUGIN_DIR:-${DEFAULT_TARGET_DIR}}"
PACKAGE_ID="com.stn3.geminiron"
STATE_DIR="${HOME}/.gemini/antigravity/plugin_data/geminiron"
LEGACY_STATE_DIR="${HOME}/.gemini/antigravity/plugin_data/local-executors"
BUILD_UI=0
TARGET_SET=0

usage() {
  echo "Usage: $0 [--build-ui] [<target_dir>]" >&2
}

while [[ "$#" -gt 0 ]]; do
  case "$1" in
    --build-ui)
      BUILD_UI=1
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

# --- State migration (copy-only, idempotent, never destructive) -------------
echo "[publish] Preparing state directory ${STATE_DIR}..."
mkdir -p "${STATE_DIR}"
printf '%s\n' "${PACKAGE_ID}" > "${STATE_DIR}/.package-id"

MIGRATION_MARKER="${STATE_DIR}/.migrated_from_local_executors"
if [[ -d "${LEGACY_STATE_DIR}" && ! -e "${MIGRATION_MARKER}" ]]; then
  echo "[publish] Migrating legacy state from ${LEGACY_STATE_DIR} (copy only; legacy files are kept)..."
  # set -e aborts on any copy failure; the marker is only stamped after every
  # copy succeeds, so a partial migration is retried on the next publish.
  for item in jobs active_context.json monitor_settings.json config.json; do
    if [[ -e "${LEGACY_STATE_DIR}/${item}" ]]; then
      rsync -a --exclude 'worktrees/' \
        "${LEGACY_STATE_DIR}/${item}" "${STATE_DIR}/"
    fi
  done
  if [[ -d "${LEGACY_STATE_DIR}/worktrees" ]]; then
    echo "[publish] Skipped legacy worktrees/ (executor worktrees are disposable; re-create with use_worktree)."
  fi
  date -u +"%Y-%m-%dT%H:%M:%SZ" > "${MIGRATION_MARKER}"
  echo "[publish] Legacy state copied; marker written to ${MIGRATION_MARKER}."
else
  echo "[publish] No migration needed (legacy dir absent or already migrated)."
fi

if [[ -n "${ANTIGRAVITY_CSRF_TOKEN:-}" ]]; then
  curl -sf -m 3 -X POST \
    "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers" \
    -H "Content-Type: application/json" \
    -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
    -d '{"serverName": "geminiron_geminiron_bridge"}' \
    >/dev/null 2>&1 || true
fi

echo "[publish] Note: If server/*.py, server/ui/*, or mcp_config.json changed, toggle 'GeminIron' ('geminiron') off/on in the left sidebar Customizations (or restart Antigravity with Cmd+Q)."
