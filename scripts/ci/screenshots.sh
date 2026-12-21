#!/bin/bash
# Launches the simulator build with demo data and captures every main screen in light and dark mode.
set -euo pipefail
UDID="$1"; APP="$2"; OUT="$3"
BUNDLE=com.egofocus.tasks
# Render the demo at ~10:00 local time regardless of when CI runs (TZ is passed to the app).
UTC_HOUR=$(date -u +%H); OFFSET=$(( (10 - 10#$UTC_HOUR + 24) % 24 )); [ $OFFSET -gt 14 ] && OFFSET=$((OFFSET-24))
if [ $OFFSET -ge 0 ]; then export SIMCTL_CHILD_TZ="Etc/GMT-$OFFSET"; else export SIMCTL_CHILD_TZ="Etc/GMT+$((-OFFSET))"; fi
echo "screenshot timezone: $SIMCTL_CHILD_TZ"
mkdir -p "$OUT"
# Mirror output into the published results (run/screenshots/) so a failure
# here is diagnosable from the ci-results branch without Actions log access.
exec > >(tee -a "$OUT/screenshots.log") 2>&1
# Screenshots are auxiliary evidence, not a CI gate: retry transient simctl
# failures, report any capture that still fails, but never let this step
# skip the release archive that follows it in the workflow.
CAPTURED=0
FAILED=0
if ! xcrun simctl install "$UDID" "$APP"; then
  sleep 5
  if ! xcrun simctl install "$UDID" "$APP"; then
    echo "WARNING: simctl install failed twice; skipping screenshots (auxiliary, not a CI gate)" >&2
    exit 0
  fi
fi
xcrun simctl status_bar "$UDID" override --time "9:41" --batteryState charged --batteryLevel 100 || true
shoot() { # appearance name extra-args...
  local appearance="$1" name="$2"; shift 2
  local attempt
  for attempt in 1 2; do
    xcrun simctl terminate "$UDID" "$BUNDLE" >/dev/null 2>&1 || true
    if xcrun simctl launch "$UDID" "$BUNDLE" -uiTesting -resetStore -demoData -egofocus_appearance "$appearance" "$@" \
       && sleep 6 \
       && xcrun simctl io "$UDID" screenshot "$OUT/${appearance}-${name}.png"; then
      echo "captured ${appearance}-${name}"
      CAPTURED=$((CAPTURED + 1))
      return 0
    fi
    echo "retrying ${appearance}-${name} (attempt ${attempt} failed)"
    sleep 3
  done
  echo "FAILED to capture ${appearance}-${name}" >&2
  FAILED=$((FAILED + 1))
  return 0
}
for appearance in light dark; do
  xcrun simctl ui "$UDID" appearance "$appearance" || true
  shoot "$appearance" 1-home -tab home
  shoot "$appearance" 2-calendar -tab calendar
  shoot "$appearance" 3-focus -tab focus
  shoot "$appearance" 4-settings -tab settings
  shoot "$appearance" 5-assistant -tab home -openAssistant
  shoot "$appearance" 6-editor -tab home -openEditor
done
xcrun simctl terminate "$UDID" "$BUNDLE" >/dev/null 2>&1 || true
echo "screenshots: ${CAPTURED} captured, ${FAILED} failed"
# Never fail the job over screenshots: on run 50807701872 this step exited 1
# in 21s with zero captures, which skipped the release archive even though
# build, unit (71) and UI (7) tests all passed. The published screenshots
# log shows what went wrong; the archive must still run.
if [ "$CAPTURED" -eq 0 ]; then
  echo "WARNING: no screenshots captured; continuing so the archive still runs" >&2
fi
exit 0
