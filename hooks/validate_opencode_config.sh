#!/usr/bin/env bash
# Pre-commit hook: validate staged opencode.json / opencode.jsonc files
# against VALIDATION.md.
#
# Behavior:
#   - Finds staged opencode.json or opencode.jsonc files in the index.
#   - Runs validate.py on each (against the staged
#     content, not the working-tree copy).
#   - Blocks the commit if any file has findings or fails to parse.
#
# Wire-up options (pick one):
#
#   1. Direct symlink:
#        ln -s <repo>/hooks/validate_opencode_config.sh \
#              .git/hooks/pre-commit
#
#   2. pre-commit framework (.pre-commit-config.yaml):
#        - repo: local
#          hooks:
#            - id: opencode-validate
#              name: Validate opencode.json(c)
#              entry: <repo>/hooks/validate_opencode_config.sh
#              language: system
#              files: '(^|/)opencode\.jsonc?$'
#              pass_filenames: false
#
# Override the repo path with $SHIM_DIR if cloned elsewhere.

set -euo pipefail

SHIM_DIR="${SHIM_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
VALIDATOR="$SHIM_DIR/validate.py"

if ! command -v python3 >/dev/null 2>&1; then
  echo "validate_opencode_config: python3 not found in PATH" >&2
  exit 1
fi

if [[ ! -f "$VALIDATOR" ]]; then
  echo "validate_opencode_config: validator not found at $VALIDATOR" >&2
  echo "  Set SHIM_DIR if your clone lives elsewhere." >&2
  exit 1
fi

staged="$(git diff --cached --name-only --diff-filter=ACMR 2>/dev/null \
            | grep -E '(^|/)opencode\.jsonc?$' || true)"

if [[ -z "$staged" ]]; then
  exit 0
fi

# Validate the staged blob (what will actually be committed), not the
# working-tree copy — they can drift. Each blob is written to a temp file
# whose extension matches the original so the validator picks the right
# parser branch.
tmpdir="$(mktemp -d)"
# shellcheck disable=SC2064
trap "rm -rf '$tmpdir'" EXIT

failed=0
while IFS= read -r f; do
  ext=".${f##*.}"
  staged_copy="$tmpdir/$(echo "$f" | tr '/' '_')$ext"
  if ! git show ":$f" > "$staged_copy" 2>/dev/null; then
    echo "validate_opencode_config: could not read staged $f" >&2
    failed=1
    continue
  fi
  if ! python3 "$VALIDATOR" "$staged_copy" --quiet; then
    echo "  ↑ in staged version of $f" >&2
    failed=1
  fi
done <<< "$staged"

if [[ $failed -ne 0 ]]; then
  echo >&2
  echo "opencode config validation failed." >&2
  echo "See $SHIM_DIR/VALIDATION.md for the full rule set." >&2
  exit 1
fi

exit 0
