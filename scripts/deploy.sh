#!/usr/bin/env bash
set -euo pipefail

REMOTE_USER="${FIFTYTWO_DEPLOY_USER:-onelifeleft}"
REMOTE_HOST="${FIFTYTWO_DEPLOY_HOST:-iad1-shared-e1-26.dreamhost.com}"
REMOTE_PATH="${FIFTYTWO_DEPLOY_PATH:-/home/onelifeleft/onelifeleft.comejversion/52}"
SSH_KEY="${FIFTYTWO_DEPLOY_KEY:-$HOME/.ssh/id_ed25519}"

SSH_TARGET="${REMOTE_USER}@${REMOTE_HOST}"
SSH_COMMAND="ssh -i ${SSH_KEY}"

# The beta has its own static bundle, save keys, share links and PWA scope.
# Never run the production sync (which includes --delete) for a beta deploy.
if [[ "${1:-}" == "--beta" ]]; then
  STAGE="$(mktemp -d "${TMPDIR:-/tmp}/pips-beta.XXXXXXXX")"
  trap 'rm -rf -- "$STAGE"' EXIT
  node tools/build-beta.cjs "$STAGE"
  BETA_FLAGS=(-rzc --delay-updates --itemize-changes)
  if [[ "${DRY_RUN:-}" == "1" ]]; then
    BETA_FLAGS+=(--dry-run)
  fi
  rsync "${BETA_FLAGS[@]}" -e "${SSH_COMMAND} -o BatchMode=yes -o StrictHostKeyChecking=yes" \
    "$STAGE/" "${SSH_TARGET}:${REMOTE_PATH%/}/beta/"
  exit 0
elif [[ $# -ne 0 ]]; then
  echo "Usage: $0 [--beta]" >&2
  exit 2
fi

RSYNC_FLAGS=(-az --delete)

if [[ "${DRY_RUN:-}" == "1" ]]; then
  RSYNC_FLAGS+=(--dry-run --itemize-changes)
fi

echo "Preparing ${SSH_TARGET}:${REMOTE_PATH}..."
ssh -i "${SSH_KEY}" "${SSH_TARGET}" "mkdir -p '${REMOTE_PATH}'"

echo "Deploying 52! to ${SSH_TARGET}:${REMOTE_PATH}..."
rsync "${RSYNC_FLAGS[@]}" \
  -e "${SSH_COMMAND}" \
  --exclude ".DS_Store" \
  --exclude ".git/" \
  --exclude "/beta/" \
  --exclude "/ios/" \
  --exclude "/android/" \
  --exclude "/artwork/" \
  --exclude "/images/artist/" \
  --exclude "/cheat-catalog_bk.csv" \
  --exclude "/.native-*/" \
  --exclude "*.apk" \
  --exclude "*.aab" \
  --exclude "*.keystore" \
  --exclude "*.jks" \
  --exclude "*.p12" \
  --exclude "/www/" \
  --exclude "/node_modules/" \
  --exclude "/package-lock.json" \
  --exclude "package.json" \
  --exclude "scripts/" \
  --exclude "tools/" \
  --exclude "*.code-workspace" \
  --exclude "*.md" \
  --exclude "*.ps1" \
  ./ "${SSH_TARGET}:${REMOTE_PATH}/"

echo "Done: https://onelifeleft.com/52/"
