#!/bin/bash
# The other side of `remoteRun.mjs`, which copies this to every helper as `<our folder>/boxes/<checkout>.sh` and runs it.
#   ask                                          says what the computer has and what it does
#   job <id> <big|small> <seconds> <graphics|none> <who runs it> <title> <command...>   does one job, as below
# A computer that is lent with `lendComputer.sh` says in the environment what it lends, and shows the files in `jobs`.
# Runs with macOS's bash 3.2 too.
#
# A job talks to its caller in lines that begin with a control character and the job's id. It says `ready` once it has
# its turn, then the caller copies the code and answers `go`. After the command it says `ended <code> <seconds>`, and the
# caller answers once it has what it wants from here. A big job waits for its turn at most so many seconds, and
# then says `busy`. `closing` means that this computer takes no new jobs, and `takenBack` that it ended this one.
# The turn is a lock on a file, so it ends with this script, however that ends.

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
CHECKOUT=$ROOT/checkouts/$(basename "${BASH_SOURCE[0]}" .sh)
LENT=${ENTAILORMENT_CORES:-$(getconf _NPROCESSORS_ONLN)}
GRAPHICS=${ENTAILORMENT_GRAPHICS:-yes}
# For computers that have none in our folder yet.
NODE=v24.22.1

if [ "$(uname -s)" = Darwin ]; then SYSTEM=mac; else SYSTEM=linux; fi

# How much memory is free, in MB. The owner may have something large open, such as a model.
get_free_memory() {
    if [ -n "$ENTAILORMENT_FREE_MEMORY" ]; then
        echo "$ENTAILORMENT_FREE_MEMORY"
    elif [ $SYSTEM = mac ]; then
        echo $(($(sysctl -n hw.memsize) / 1048576 * $(sysctl -n kern.memorystatus_level) / 100))
    else
        awk '/^MemAvailable:/ { print int($2 / 1024) }' /proc/meminfo
    fi
}

# How many cores a big job may use: what is lent, or fewer if there is little memory. A check on 10 cores
# and game tests in 3 browsers take up to 8 GB, and 2 GB stay free. Fails if it is too little to begin.
count_cores() {
    CORES=$((($(get_free_memory) - 2000) / 800))
    [ "$CORES" -le "$LENT" ] || CORES=$LENT
    local enough=yes
    [ "$CORES" -ge 2 ] || [ "$CORES" -ge "$LENT" ] || enough=
    [ "$CORES" -ge 1 ] || CORES=1
    # As many as were fastest on 16 cores, and in proportion. Each has a browser and a game server.
    GAME_TEST_WORKERS=$((CORES * 3 / 8))
    [ "$GAME_TEST_WORKERS" -ge 1 ] || GAME_TEST_WORKERS=1
    [ -n "$enough" ]
}

# Without a script that lends the computer, it is always open.
get_state() { if [ -n "$ENTAILORMENT_LEND" ]; then cat "$ENTAILORMENT_LEND/state"; else echo open; fi; }

# Takes the lock of an open file, and waits for it at most so many seconds.
lock() { if [ $SYSTEM = mac ]; then lockf -s -t "$2" "$1"; else flock -w "$2" "$1"; fi; }

is_turn_free() { (exec 9>>"$ROOT/turn" && lock 9 0); }

answer_ask() {
    local file state size since pid what turn=taken
    if count_cores && is_turn_free; then turn=free; fi
    echo "system $SYSTEM"
    echo "root $ROOT"
    echo "cores $CORES"
    echo "gameTestWorkers $GAME_TEST_WORKERS"
    echo "graphics $GRAPHICS"
    echo "state $(get_state)"
    echo "turn $turn"
    for file in "$ROOT"/jobs/[0-9]*-[0-9]*; do
        [ -f "$file" ] || continue
        IFS=$'\t' read -r state size since pid what <"$file"
        kill -0 "$pid" 2>/dev/null && echo "job $state $(($(date +%s) - since)) $what"
    done
}

# --- One job ---

tell() { printf '\036%s %s\n' "$ID" "$1"; }

# Writes down what the job does, and a remark about it if there is one, for the dashboard and for `npm run remote -- --status`.
note() {
    STATE=$1
    [ "$STATE" = running ] || [ -n "$2" ] || SINCE=$(date +%s)
    printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$STATE" "$SIZE" "$SINCE" $$ "$CALLER" "$TITLE$2" >"$NOTE.new"
    mv -f "$NOTE.new" "$NOTE"
}

# Ends the job's note, with how it went if it had begun.
close_note() {
    [ -z "$1" ] || printf '%s\t%s\t%s\t%s\t%s\n' "$(date +%s)" $(($(date +%s) - SINCE)) "$1" "$CALLER" "$TITLE" >>"$ROOT/jobs/ended"
    rm -f -- "$NOTE" "$NOTE.new"
}

leave() {
    tell "$1"
    close_note
    exit 0
}

# When the caller is gone, or the computer is taken back.
stop() {
    trap '' HUP INT TERM
    end_command
    case $STATE in
        waiting | copying) close_note ;;
        ended) close_note "$CODE" ;;
        *) close_note stopped ;;
    esac
    [ "$STATE" = ended ] || [ "$(get_state)" != closed ] || tell takenBack
    exit 1
}

# The command with everything that it started. Browsers and servers have process groups of their own.
end_command() {
    local round pid rest
    [ -n "$COMMAND" ] || return
    kill -TERM -- "-$COMMAND" 2>/dev/null
    for round in 1 2 3 4 5 6 7 8; do
        kill -0 -- "-$COMMAND" 2>/dev/null || break
        sleep 0.25
    done
    kill -KILL -- "-$COMMAND" 2>/dev/null
    # On Linux they are in a box of their own, which ends as a whole.
    [ $SYSTEM = mac ] || return
    ps -Eww -U "$(id -u)" -o pid=,command= | while read -r pid rest; do
        case $rest in *"ENTAILORMENT_JOB=$ID "*) kill -KILL "$pid" 2>/dev/null ;; esac
    done
}

# Becomes a program in a box: it can read the computer, but only change our folder. So this needs a subshell.
become() {
    cd "$CHECKOUT" || return 1
    set -- env PATH="$ROOT/node/bin:$PATH" BROWSER=chromium ENTAILORMENT_JOB="$ID" \
        ENTAILORMENT_CORES="$CORES" GAME_TEST_WORKERS="$GAME_TEST_WORKERS" \
        npm_config_cache="$ROOT/npmCache" PLAYWRIGHT_BROWSERS_PATH="$ROOT/browsers" \
        XDG_CACHE_HOME="$ROOT/cache" XDG_CONFIG_HOME="$ROOT/config" "$@"
    if [ $SYSTEM = mac ]; then
        mkdir -p "$ROOT/home"
        # Home folders of others can't be read either. macOS keeps each user's own temporary files in /private/var/folders.
        export TMPDIR=$ROOT/tmp HOME=$ROOT/home
        exec sandbox-exec -D "ROOT=$ROOT" -p '(version 1)
            (allow default)
            (deny file-write* (subpath "/"))
            (deny file-read-data (subpath "/Users") (subpath "/Volumes"))
            (allow file-read-data file-write* (subpath (param "ROOT")))
            (allow file-write* (subpath "/dev") (subpath "/private/var/folders"))' "$@"
    elif command -v bwrap >/dev/null; then
        local devices="--dev-bind /dev /dev"
        [ "$GRAPHICS" = yes ] || devices="--dev /dev"
        exec bwrap --ro-bind / / $devices --proc /proc --bind "$ROOT" "$ROOT" --bind "$ROOT/tmp" /tmp \
            --unshare-pid --die-with-parent --chdir "$CHECKOUT" "$@"
    else
        TMPDIR=$ROOT/tmp exec "$@"
    fi
}

install_node() {
    local name=node-$NODE-$(uname -s | tr '[:upper:]' '[:lower:]')-$(uname -m | sed 's/x86_64/x64/; s/aarch64/arm64/')
    local from=https://nodejs.org/dist/$NODE check="sha256sum -c -"
    [ $SYSTEM = linux ] || check="shasum -a 256 -c -"
    echo "Installing Node $NODE."
    mkdir -p "$ROOT/download" && cd "$ROOT/download" &&
        curl -fsS --retry 3 -O "$from/$name.tar.gz" && curl -fsS --retry 3 -O "$from/SHASUMS256.txt" &&
        grep " $name.tar.gz\$" SHASUMS256.txt | $check >/dev/null && tar -xzf "$name.tar.gz" &&
        rm -f "$name.tar.gz" SHASUMS256.txt && mv "$name" "$ROOT/node"
}

# Packages are made for each system, so this computer has its own, installed again when they change.
prepare() {
    exec 7>>"$ROOT/installing"
    until lock 7 5; do :; done
    [ -x "$ROOT/node/bin/node" ] || (install_node) || return 1
    if ! cmp -s package-lock.json node_modules/.installedLock; then
        (become npm ci --no-fund --no-audit) && (become npx playwright install chromium) &&
            cp package-lock.json node_modules/.installedLock || return 1
    fi
    exec 7>&-
}

do_job() {
    ID=$1 SIZE=$2 LONGEST=$3 NEEDS=$4 CALLER=$5 TITLE=$6
    shift 6
    local waited=0 answer started
    NOTE=$ROOT/jobs/$(date +%s)-$$
    COMMAND=
    # What the caller answers is not for the screen.
    stty -echo 2>/dev/null
    note waiting
    trap stop HUP INT TERM
    count_cores
    [ "$NEEDS" != graphics ] || [ "$GRAPHICS" = yes ] || leave busy
    if [ "$SIZE" = big ]; then
        exec 9>>"$ROOT/turn"
        until lock 9 2; do
            waited=$((waited + 2))
            [ "$(get_state)" = open ] || leave closing
            [ "$waited" -lt "$LONGEST" ] || leave busy
        done
        until count_cores; do
            note waiting " (for free memory)"
            sleep 2
            waited=$((waited + 2))
            [ "$(get_state)" = open ] || leave closing
            [ "$waited" -lt "$LONGEST" ] || leave busy
        done
        [ "$CORES" -eq "$LENT" ] || TITLE="$TITLE (on $CORES cores, as memory is short)"
    fi
    # Written down before it looks, as the computer says that it closes before it looks for jobs.
    note copying
    [ "$(get_state)" = open ] || leave closing
    tell ready
    read -r answer
    # Without an answer, the caller is gone or found another computer.
    [ "$answer" = go ] && cd "$CHECKOUT" || { close_note; exit 1; }
    note running
    # In a process group of its own, so that all of it can be ended at once. What bash says about that is left out.
    exec 3>&2 2>/dev/null
    set -m
    prepare </dev/null 2>&3 3>&- 9>&- &
    COMMAND=$!
    wait $COMMAND
    CODE=$?
    started=$(date +%s)
    if [ $CODE = 0 ]; then
        become "$@" </dev/null 2>&3 3>&- 9>&- &
        COMMAND=$!
        wait $COMMAND
        CODE=$?
    fi
    set +m
    end_command
    COMMAND=
    [ "$(get_state)" != closed ] || stop
    exec 9>&-
    STATE=ended
    tell "ended $CODE $(($(date +%s) - started))"
    # Until then it counts as running, so that this computer doesn't close while something is copied back.
    read -r -t 120 answer
    close_note "$CODE"
}

mkdir -p "$ROOT/jobs" "$ROOT/tmp" "$CHECKOUT"
case $1 in
    ask) answer_ask ;;
    job)
        shift
        do_job "$@"
        ;;
    *)
        echo "Usage: see the top of remoteBox.sh" >&2
        exit 2
        ;;
esac
