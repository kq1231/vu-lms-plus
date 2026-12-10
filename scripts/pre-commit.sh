#!/bin/sh
# Private-data guard: blocks any commit that would put personal data into fixtures/.
cd "$(git rev-parse --show-toplevel)" || exit 1
npm run --silent check:fixtures || {
  echo ""
  echo "pre-commit: check:fixtures failed. Fix the findings above, or"
  echo "  commit with --no-verify ONLY if you have verified by hand that"
  echo "  the findings are false positives."
  exit 1
}
