#!/usr/bin/env bash
# Build a distributable GeminIron plugin tarball.
#
# Runs the full verification gate (typecheck -> build:all -> test -> build:all),
# reads the version from package.json, and packs only the files the plugin needs
# at runtime into `release/geminiron-v<version>.tar.gz`.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${REPO_ROOT}"

SKIP_TESTS=0
while [[ "$#" -gt 0 ]]; do
  case "$1" in
    --skip-tests)
      SKIP_TESTS=1
      ;;
    -h|--help)
      echo "Usage: $0 [--skip-tests]" >&2
      echo "  --skip-tests  Skip typecheck/build/test (pack the current dist/ as-is)." >&2
      exit 0
      ;;
    *)
      echo "[package-release] Unknown option: $1" >&2
      exit 2
      ;;
  esac
  shift
done

if [[ "${SKIP_TESTS}" -eq 0 ]]; then
  echo "[package-release] Verifying: typecheck -> build:all -> test -> build:all..."
  npm run typecheck
  npm run build:all
  npm test
  # `npm test` rebuilds only the backend bundle; rebuild both surfaces together
  # so the tarball always packs paired backend/UI build ids.
  npm run build:all
else
  echo "[package-release] Skipping verification; packing the existing build..."
fi

VERSION="$(node -e 'process.stdout.write(String(require("./package.json").version))')"
if [[ -z "${VERSION}" ]]; then
  echo "[package-release] Could not read the version from package.json" >&2
  exit 1
fi

RELEASE_DIR="${REPO_ROOT}/release"
ARCHIVE_NAME="geminiron-v${VERSION}.tar.gz"
ARCHIVE_PATH="${RELEASE_DIR}/${ARCHIVE_NAME}"
mkdir -p "${RELEASE_DIR}"
rm -f "${ARCHIVE_PATH}"

# Retired UI artifacts: both `ui://geminiron/*` URIs read `dashboard.html`, and
# the standalone widget pipeline is gone. Refuse to pack stale copies.
LEGACY_SIDE_PANEL="${REPO_ROOT}/dist/ui/side-panel.html"
LEGACY_WIDGET="${REPO_ROOT}/dist/ui/cockpit-widget.js"
for stale in "${LEGACY_SIDE_PANEL}" "${LEGACY_WIDGET}"; do
  if [[ -e "${stale}" ]]; then
    echo "[package-release] Found stale ${stale#"${REPO_ROOT}"/}; removing it before packing."
    rm -f "${stale}"
  fi
done

# Explicit runtime-file check: a partial `npm run build` must fail here instead
# of producing a tarball the host cannot boot.
REQUIRED_RUNTIME_FILES=(
  "dist/server.mjs"
  "dist/hook-guard.mjs"
  "dist/wait-jobs.mjs"
  "dist/ui/dashboard.html"
)
missing=0
for file in "${REQUIRED_RUNTIME_FILES[@]}"; do
  if [[ ! -s "${REPO_ROOT}/${file}" ]]; then
    echo "[package-release] Missing or empty runtime file: ${file}" >&2
    missing=1
  fi
done
if [[ "${missing}" -ne 0 ]]; then
  echo "[package-release] Build the runtime first (npm run build:all) or drop --skip-tests." >&2
  exit 1
fi
for stale in "${LEGACY_SIDE_PANEL}" "${LEGACY_WIDGET}"; do
  if [[ -e "${stale}" ]]; then
    echo "[package-release] ${stale#"${REPO_ROOT}"/} reappeared; refusing to pack." >&2
    exit 1
  fi
done

# Only runtime payload: manifests, assets, rules, user-level skills, and dist/.
# Source, UI sources, tests, scripts, and project-level `.agents/` never ship.
PAYLOAD=()
for entry in plugin.json mcp_config.json hooks.json assets rules skills dist README.md DEVELOPMENT.md; do
  if [[ ! -e "${REPO_ROOT}/${entry}" ]]; then
    echo "[package-release] Missing required payload: ${entry}" >&2
    exit 1
  fi
  PAYLOAD+=("${entry}")
done

echo "[package-release] Packing ${ARCHIVE_NAME}..."
tar -czf "${ARCHIVE_PATH}" --exclude='dist/.build-info.json' -C "${REPO_ROOT}" "${PAYLOAD[@]}"

echo "[package-release] Wrote ${ARCHIVE_PATH} ($(du -h "${ARCHIVE_PATH}" | cut -f1))."
ARCHIVE_LIST="$(tar -tzf "${ARCHIVE_PATH}")"
printf '%s\n' "${ARCHIVE_LIST}" | sed 's/^/  /'

# Every guard reads the captured listing. `grep` deliberately omits `-q` so it
# consumes the whole producer stream; under `pipefail` an early exit could
# otherwise turn a detected leak into a SIGPIPE-masked "no match".
archive_contains() {
  printf '%s\n' "${ARCHIVE_LIST}" | grep -Fx -- "$1" >/dev/null
}

# Final guard: the archive itself must not carry a retired UI artifact or the
# build-time handoff (runtime reads its compile-time constants).
for stale in 'dist/ui/side-panel.html' 'dist/ui/cockpit-widget.js' 'dist/.build-info.json'; do
  if archive_contains "${stale}"; then
    echo "[package-release] Archive unexpectedly contains ${stale}" >&2
    exit 1
  fi
done

# Tests live beside the source (`src/**/*.test.ts`) now and must never reach the
# tarball. Only runtime payload is packed above, so an entry here means a build
# artifact leaked into `dist/` or a payload path was widened incorrectly.
ARCHIVE_TEST_ENTRIES="$(printf '%s\n' "${ARCHIVE_LIST}" | grep -E '\.test\.(ts|tsx|js|jsx|mjs)$' || true)"
if [[ -n "${ARCHIVE_TEST_ENTRIES}" ]]; then
  echo "[package-release] Archive unexpectedly contains test files:" >&2
  printf '%s\n' "${ARCHIVE_TEST_ENTRIES}" | sed 's/^/  /' >&2
  exit 1
fi
