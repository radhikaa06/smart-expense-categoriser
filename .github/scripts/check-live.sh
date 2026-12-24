#!/usr/bin/env bash
# Checks the live website, backend + database, and ML service.
# Exits with 1 if any of them is down, so the GitHub Actions job fails.
# No keys are needed: these addresses are public.

APP_URL="${APP_URL:-https://smart-expense-app-seven.vercel.app}"
ML_URL="${ML_URL:-https://smart-expense-ml-rose.vercel.app}"
# Seconds between tries. A sleeping database or function needs a moment.
WAIT="${WAIT:-10}"

failed=0

# check <name> <address> <text that must be in the answer>
check() {
  local name="$1" url="$2" expected="$3" answer
  for try in 1 2 3; do
    # --fail: an error status such as 503 counts as a failure.
    if answer=$(curl --silent --fail --max-time 30 "$url") && [[ "$answer" == *"$expected"* ]]; then
      echo "OK    $name"
      return
    fi
    [ "$try" -lt 3 ] && sleep "$WAIT"
  done
  echo "DOWN  $name ($url)"
  failed=1
}

check "Website" "$APP_URL/" '<div id="root">'
# Through the website address, so the /api forwarding is checked as well.
check "Backend and database" "$APP_URL/api/health" '"database":"connected"'
check "ML service" "$ML_URL/health" '"status":"ok"'

exit "$failed"
