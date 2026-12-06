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
  echo "  --build-ui    Accepted for compatibility; the UI bundle is always rebuilt." >&2
  echo "  --skip-tests  Skip typecheck/tests (the bundles are still rebuilt)." >&2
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

# A stale duplicate from an older checkout is retired: both UI URIs now read
# `dist/ui/dashboard.html`. Clearing it before the build keeps the published
# payload free of `side-panel.html` even when `dashboard.html` already exists.
if [[ -f "${REPO_ROOT}/dist/ui/side-panel.html" ]]; then
  echo "[publish] Removing stale dist/ui/side-panel.html..."
  rm -f "${REPO_ROOT}/dist/ui/side-panel.html"
fi

# Always rebuild both bundles. Guessing freshness from `dashboard.html` alone
# used to ship a yesterday's build (and whatever duplicate sat beside it); the
# UI bundle takes well under a second, so default to `build:all`.
if [[ "${BUILD_UI}" -eq 1 ]]; then
  echo "[publish] --build-ui is now the default; rebuilding both bundles."
fi

if [[ "${SKIP_TESTS}" -eq 0 ]]; then
  echo "[publish] Typechecking, building, and running unit tests..."
  npm run typecheck
  npm run build:all
  npm test
else
  echo "[publish] Building Node entrypoints and MCP App frontend (tests skipped)..."
  npm run build:all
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
  --exclude '/.agents/' \
  --exclude '/release/' \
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

# `rsync --exclude` protects the *source* side only: anything that already
# exists in the target (from an older publish or a hand-copied install) stays
# behind. Delete those paths explicitly so a dirty target is healed, not
# inherited.
for stale in .agents release; do
  if [[ -e "${TARGET_DIR}/${stale}" ]]; then
    echo "[publish] Removing stale ${stale}/ from target..."
    rm -rf "${TARGET_DIR:?}/${stale}"
  fi
done
# The duplicate UI artifact is retired; the single dashboard bundle backs both
# `ui://geminiron/dashboard.html` and `ui://geminiron/side-panel.html`.
if [[ -e "${TARGET_DIR}/dist/ui/side-panel.html" ]]; then
  echo "[publish] Removing stale dist/ui/side-panel.html from target..."
  rm -f "${TARGET_DIR}/dist/ui/side-panel.html"
fi

find "${TARGET_DIR}" -name '*.py' -type f -delete
find "${TARGET_DIR}" -name '__pycache__' -type d -prune -exec rm -rf {} +

# Tests are co-located with the source now (`src/**/*.test.ts`), so a stray
# compile artifact would otherwise be shippable. Runtime payload never includes
# tests; scrub any that appear and fail loudly instead of publishing them.
test_artifacts="$(
  find "${TARGET_DIR}" -type f \( -name '*.test.ts' -o -name '*.test.mjs' -o -name '*.test.js' -o -name '*.test.jsx' -o -name '*.test.tsx' \) -print
)"
if [[ -n "${test_artifacts}" ]]; then
  echo "[publish] Removing test artifacts from the published payload..." >&2
  while IFS= read -r artifact; do
    [[ -z "${artifact}" ]] && continue
    echo "[publish]   ${artifact}" >&2
    rm -f "${artifact}"
  done <<< "${test_artifacts}"
fi

# Verification must not depend on a pipeline whose earlier stage may receive
# SIGPIPE (which `set -o pipefail` would turn into a false pass). Collect first,
# then test the collected list.
remaining_test_artifacts="$(
  find "${TARGET_DIR}" -type f \( -name '*.test.ts' -o -name '*.test.mjs' -o -name '*.test.js' -o -name '*.test.jsx' -o -name '*.test.tsx' \) -print
)"
if [[ -n "${remaining_test_artifacts}" ]]; then
  echo "[publish] ERROR: test files remain in ${TARGET_DIR}; refusing to ship them." >&2
  printf '%s\n' "${remaining_test_artifacts}" | sed 's/^/[publish]   /' >&2
  exit 1
fi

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
