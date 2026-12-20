#!/usr/bin/env bash
# See .github/workflows/studio-sync.yml. Runs inside a checkout of this repo's main.
set -euo pipefail

STUDIO="${STUDIO_REMOTE:-git@github.com:Gold-Estates-International-Investments/gold-estate-studio.git}"
MARK="Studio-Sync-Source:"

if [ -n "${STUDIO_REMOTE:-}" ]; then
  : # local test: no SSH needed
elif [ -z "${STUDIO_DEPLOY_KEY:-}" ]; then
  echo "::notice::STUDIO_DEPLOY_KEY not set: nothing to sync."
  exit 0
else
mkdir -p ~/.ssh
printf '%s\n' "$STUDIO_DEPLOY_KEY" > ~/.ssh/studio_key
chmod 600 ~/.ssh/studio_key
ssh-keyscan -t ed25519,rsa github.com >> ~/.ssh/known_hosts 2>/dev/null
export GIT_SSH_COMMAND="ssh -i ~/.ssh/studio_key -o IdentitiesOnly=yes"
fi

git config user.name "studio-sync"
git config user.email "studio-sync@users.noreply.github.com"

# AI Studio's history, kept only in this runner (never pushed here).
git fetch --quiet --depth=300 "$STUDIO" "+refs/heads/main:refs/studio/main"
STUDIO_TIP=$(git rev-parse refs/studio/main)

# The last commit this workflow put on the studio side (it carries the marker).
BASE=$(git log refs/studio/main --format=%H --grep="^$MARK" -n 1 || true)
if [ -z "$BASE" ]; then
  # First run: AI Studio's tip is taken as the starting point (same files as main then).
  BASE="$STUDIO_TIP"
fi

# 1. AI Studio -> main: copy its own changes since the last sync, as one commit.
if [ "$(git rev-parse "$BASE^{tree}")" != "$(git rev-parse "$STUDIO_TIP^{tree}")" ]; then
  echo "AI Studio has its own changes since $BASE: copying them to main."
  git diff --binary "$BASE" "$STUDIO_TIP" > /tmp/studio.patch
  if git apply --3way --index /tmp/studio.patch; then
    SUBJECTS=$(git log --format='- %s' "$BASE..$STUDIO_TIP" | head -20)
    git commit --quiet -m "AI Studio changes (via studio sync)" -m "$SUBJECTS"
    git push --quiet origin HEAD:main
  else
    echo "::error::AI Studio changes do not apply cleanly on main. Resolve by hand (patch in the log)."
    cat /tmp/studio.patch | head -200
    exit 1
  fi
fi

# 2. main -> AI Studio: a commit with main's files on top of AI Studio's history.
MAIN_SHA=$(git rev-parse HEAD)
MAIN_TREE=$(git rev-parse "HEAD^{tree}")
if [ "$MAIN_TREE" = "$(git rev-parse "$STUDIO_TIP^{tree}")" ] && [ "$BASE" = "$STUDIO_TIP" ] && [ -n "$(git log refs/studio/main --grep="^$MARK" -n 1 --format=%H)" ]; then
  echo "Already in sync."
  exit 0
fi
NEW=$(git commit-tree "$MAIN_TREE" -p "$STUDIO_TIP" -m "Sync from gold-estate-starter ${MAIN_SHA:0:7}: $(git log -1 --format=%s HEAD)" -m "$MARK $MAIN_SHA")
git push --quiet "$STUDIO" "$NEW:refs/heads/main"
echo "gold-estate-studio main is now $NEW (files of $MAIN_SHA)."
