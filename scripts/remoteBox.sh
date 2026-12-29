#!/bin/bash
# Runs a command on the other computer for `remoteRun.mjs`, in a box that can read that computer but only
# change the folder that this file was copied to. Usage: remoteBox.sh <checkout's name> <command...>
set -e
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
CHECKOUT=$ROOT/checkouts/$1
shift
mkdir -p "$ROOT/tmp"
run() {
    bwrap --ro-bind / / --dev-bind /dev /dev --proc /proc --bind "$ROOT" "$ROOT" --bind "$ROOT/tmp" /tmp \
        --unshare-pid --die-with-parent --chdir "$CHECKOUT" \
        --setenv PATH "$ROOT/node/bin:$PATH" --setenv BROWSER chromium \
        --setenv npm_config_cache "$ROOT/npmCache" --setenv PLAYWRIGHT_BROWSERS_PATH "$ROOT/browsers" \
        --setenv XDG_CACHE_HOME "$ROOT/cache" --setenv XDG_CONFIG_HOME "$ROOT/config" "$@"
}
# Packages are made for each system, so this computer has its own, installed again when they change.
if ! cmp -s "$CHECKOUT/package-lock.json" "$CHECKOUT/node_modules/.installedLock"; then
    run npm ci --no-fund --no-audit
    run npx playwright install chromium
    cp "$CHECKOUT/package-lock.json" "$CHECKOUT/node_modules/.installedLock"
fi
# Whole checks take turns, as several at once take so long that tests run out of time. The turn ends with this script.
case " $* " in
    *" check "* | *" verify "* | *" test:game "*)
        exec 9>"$ROOT/turn"
        if ! flock -n 9; then
            echo "Waiting for another check to end."
            flock -w 1500 9 || echo "Still busy, so going on beside it."
        fi
        ;;
esac
run "$@"
