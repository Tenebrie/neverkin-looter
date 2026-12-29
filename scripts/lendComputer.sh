#!/bin/bash
# Lends this computer to somebody who works on entailorment, for its checks, for as long as this script runs.
#   bash scripts/lendComputer.sh                 opens it, and shows what it does. Ctrl+C takes it back.
#   bash scripts/lendComputer.sh --lend half     lends half of the cores: half, all or a number
#   bash scripts/lendComputer.sh --no-graphics   keeps the graphics card for yourself: no game tests, no pictures
#   bash scripts/lendComputer.sh --remove        takes away what it made here, after showing it and asking
# It needs only what macOS or Linux comes with, and on macOS Apple's command line tools (xcode-select --install).
#
# Whoever has the key that you give it can run any program here while it is open, so give it only the key of
# somebody you trust. `npm run remote -- --add <name>` on their computer says what to type here, which fetches it:
#   bash scripts/lendComputer.sh --from <computer>:<port>
# Or give the key itself, one line that begins with ssh-ed25519, as an argument or when the first start asks:
#   bash scripts/lendComputer.sh "ssh-ed25519 AAAA... name"
# Without one it opens nothing. A key given later replaces the first. Both computers show a short code of the key,
# so that you see whether it is the right one.
#
# What it makes, once, after asking: a user `remote` without admin rights, who is hidden on the login screen, whose
# password nobody knows, and with whom all programs run. And a folder of settings, in /var/db on macOS and /var/lib
# on Linux, both called entailorment-lend. A user `remote` who has the folder and the key of our helpers already
# is taken over as it is. Where the firewall ufw is on, it asks whether to let the home network in.
#
# While it runs: an SSH server of its own on port 22522 (--port), which lets in that user with that key from the
# home network, and nothing else. The system's own Remote Login stays as it is, and never hears of the key. The
# computer stays awake. When it ends, also when its terminal is closed, the server and all its programs end too.
#
# `npm run remote` is the other side, see `remoteRun.mjs`. `remoteBox.sh` writes down the jobs that are shown here.
# For tests, `--try <folder>` makes no user and needs no password: everything stays in that folder, runs as
# yourself, and is open only to this computer.

NAME=remote
FULL_NAME="entailorment helper"
SSH_GROUP=com.apple.access_ssh
# Home networks have only addresses such as these.
HOME_NETWORKS="10.0.0.0/8 172.16.0.0/12 192.168.0.0/16"
SCRIPT=$0

PORT=22522
LEND=all
GRAPHICS=yes
KEY=
FROM=
TRY=
REMOVE=
EXPLAINED=

is_mac() { [ "$(uname -s)" = Darwin ]; }
if is_mac; then STATE=/var/db/entailorment-lend; else STATE=/var/lib/entailorment-lend; fi

say() { printf '%s\n' "$*"; }
fail() {
    printf '%s\n' "$*" >&2
    exit 1
}
# Also keeps text out of sums, which bash would run as code.
is_number() { case $1 in '' | *[!0-9]* | ?????????????*) return 1 ;; esac; }

# --- What was asked for ---

read_arguments() {
    while [ $# -gt 0 ]; do
        case $1 in
            --lend) LEND=${2:-} && shift ;;
            --port) PORT=${2:-} && shift ;;
            --try) TRY=${2:-} && shift ;;
            --from) FROM=${2:-} && shift ;;
            --no-graphics) GRAPHICS=no ;;
            --remove) REMOVE=yes ;;
            # From itself, when it starts again with admin rights.
            --explained) EXPLAINED=yes ;;
            -h | --help)
                sed -n '2,/^$/s/^# \{0,1\}//p' "$SCRIPT"
                exit 0
                ;;
            -*) fail "There is no option $1. See --help." ;;
            *)
                [ -z "$KEY" ] || fail "Give the key in quotes, as one argument."
                check_key "$1"
                KEY=$1
                ;;
        esac
        shift
    done
    is_number "$PORT" && [ "$PORT" -ge 1024 ] && [ "$PORT" -le 65535 ] || fail "--port takes a number from 1024 to 65535."
    count_cores
    if [ -n "$TRY" ]; then
        [ -d "$TRY" ] && [ "$(id -u)" != 0 ] || fail "--try takes a folder that exists, and not as root."
        TRY=$(cd "$TRY" && pwd -P)
        STATE=$TRY/settings
        NAME=$(id -un)
    fi
}

count_cores() {
    CORES=$(getconf _NPROCESSORS_ONLN)
    case $LEND in
        all) LENT=$CORES ;;
        half) LENT=$((CORES / 2)) ;;
        *)
            is_number "$LEND" || fail "--lend takes half, all or a number of cores."
            LENT=$((10#$LEND))
            ;;
    esac
    [ "$LENT" -ge 1 ] || LENT=1
    [ "$LENT" -le "$CORES" ] || LENT=$CORES
}

# One public key and nothing else: no options before it, no second line, and a name that is safe to show.
check_key() {
    local pattern='^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI[A-Za-z0-9+/]{43}( [A-Za-z0-9@._ -]{1,60})?$'
    [[ $1 =~ $pattern ]] || fail "That is not one public key of the kind ssh-ed25519. Nothing was changed."
}

# The key of a computer that offers it, which learns in return how to reach this one.
fetch_key() {
    local pattern='^[A-Za-z0-9.-]+:[0-9]+$'
    [[ $FROM =~ $pattern ]] || fail "--from takes a computer and a port, such as name.local:5598."
    KEY=$(curl -fsS --max-time 10 "http://$FROM/$(get_address)/$PORT") || fail "Nobody offers a key there. Nothing was changed."
    check_key "$KEY"
}

get_address() { say "$(if is_mac; then scutil --get LocalHostName; else uname -n; fi).local"; }

# Easier to compare than the key. Long enough that nobody can make another key with the same.
get_code() {
    printf '%s' "$(say "$1" | cut -d' ' -f2)" | openssl dgst -sha256 | sed -E 's/^.*= *//; s/^(....)(....)(....).*/\1 \2 \3/'
}

show_key() {
    local whose
    whose=$(say "$1" | cut -d' ' -f3-)
    say "The name on the key: ${whose:-none}"
    say "Its code:            $(get_code "$1")"
}

ask() {
    local answer=
    printf '%s [y/N] ' "$1"
    read -r answer
    case $answer in y | Y | yes) return 0 ;; esac
    say
    return 1
}

# --- The user, its folder and the settings ---

# The number of the lent user. Whatever ends all programs of a user goes by this, so never by nothing or by a
# user of the system.
get_uid() {
    local uid
    uid=$(id -u "$NAME" 2>/dev/null)
    is_number "$uid" && [ "$uid" -ge 500 ] && say "$uid"
}
has_user() { id "$NAME" >/dev/null 2>&1; }
has_group() { if is_mac; then dscl . -read "/Groups/$1" >/dev/null 2>&1; else getent group "$1" >/dev/null; fi; }
get_full_name() { if is_mac; then id -F "$NAME"; else getent passwd "$NAME" | cut -d: -f5; fi; }
get_home() {
    if [ -n "$TRY" ]; then
        say "$TRY/home"
    elif is_mac; then
        say "/Users/$NAME"
    elif has_user; then
        getent passwd "$NAME" | cut -d: -f6
    else
        say "/home/$NAME"
    fi
}

# The settings folder says which user is ours, and only root can write there.
is_ours() {
    [ -f "$STATE/user" ] && has_user || return 1
    case $(cat "$STATE/user") in
        making) [ "$(get_full_name)" = "$FULL_NAME" ] ;;
        "$(id -u "$NAME")") return 0 ;;
        *) return 1 ;;
    esac
}

make_user() {
    if has_user && ! is_ours; then
        take_over_user
    elif ! has_user || [ "$(cat "$STATE/user")" = making ]; then
        if [ ! -f "$STATE/user" ]; then
            ! has_group "$NAME" || fail "There is a group called $NAME already. Nothing was changed."
            [ ! -e "$HOME_THERE" ] || fail "There is a folder $HOME_THERE already. Nothing was changed."
        fi
        write_state user making
        if is_mac; then make_mac_user; else make_linux_user; fi
        wait_for_user || fail "Making the user $NAME failed. --remove takes away what is there of it."
        [ ! -L "$HOME_THERE" ] && mkdir -p "$HOME_THERE" && chown -R "$(id -u "$NAME"):$(id -g "$NAME")" "$HOME_THERE" && chmod 700 "$HOME_THERE" ||
            fail "Making the folder $HOME_THERE failed. --remove takes away what is there of it."
        write_state user "$(id -u "$NAME")"
    fi
    case " $(id -Gn "$NAME") " in
        *" admin "* | *" wheel "* | *" sudo "*) fail "The user $NAME has admin rights, which it must not have for this. Nothing was opened." ;;
    esac
}

# macOS may remember for a moment that there was no such user.
wait_for_user() {
    local round
    for round in 1 2 3 4 5 6 7 8 9 10; do
        get_uid >/dev/null && return
        ! is_mac || dscacheutil -flushcache
        sleep 0.5
    done
    return 1
}

write_state() {
    mkdir -p "$STATE" && chmod 755 "$STATE" && say "$2" >"$STATE/$1" || fail "Can't write to $STATE."
}

# Before this script, helpers were made by hand. Such a user has our folder, and lets in our key, or several.
# Without a key given now, those stay the keys.
take_over_user() {
    local line file=$HOME_THERE/.ssh/authorized_keys known=
    [ -d "$ROOT/checkouts" ] && [ -f "$file" ] || fail "There is a user called $NAME already, which isn't a helper of entailorment. Nothing was changed."
    while read -r line; do
        (check_key "$line") 2>/dev/null || continue
        [ -z "$KEY" ] || [ "$(get_code "$line")" = "$(get_code "$KEY")" ] || continue
        known+=${known:+$'\n'}$line
    done <"$file"
    [ -n "$known" ] || fail "There is a user called $NAME already, which doesn't know this key. Nothing was changed."
    KEY=$known
    say
    say "The user $NAME is a helper of entailorment already, with the folder $ROOT and:"
    while read -r line; do show_key "$line"; done <<<"$KEY"
    say "This takes it over as it is, and changes and deletes nothing in its folder."
    ask "Go on?" || fail "Nothing was changed."
    write_state takenOver yes
    write_state user "$(id -u "$NAME")"
}

# A group of its own, as everybody in `staff`, the usual one, can look into the home folders of others.
make_mac_user() {
    local gid
    has_group "$NAME" || dseditgroup -o create -r "$FULL_NAME" "$NAME" || fail "Making the group $NAME failed."
    gid=$(dscl . -read "/Groups/$NAME" PrimaryGroupID | awk '{ print $2 }')
    is_number "$gid" || fail "Making the group $NAME failed."
    has_user || sysadminctl -addUser "$NAME" -fullName "$FULL_NAME" -GID "$gid" -shell /bin/bash \
        -home "$HOME_THERE" -password "$(openssl rand -base64 30)" 2>&1 | sed 's/^.*sysadminctl[^ ]* /  /'
    wait_for_user || return
    dscl . -create "/Users/$NAME" PrimaryGroupID "$gid"
    dscl . -create "/Users/$NAME" IsHidden 1
}

make_linux_user() {
    local group
    # A password that nothing matches. A locked user couldn't come in with a key either.
    has_user || useradd --create-home --user-group --shell /bin/bash --comment "$FULL_NAME" --password '*' "$NAME"
    has_user || return
    for group in video render; do ! has_group "$group" || usermod -aG "$group" "$NAME"; done
}

# Where Remote Login lets in only some users, macOS asks the same list about our server.
join_ssh_group() {
    is_mac && has_group "$SSH_GROUP" || return 0
    dseditgroup -o checkmember -m "$NAME" "$SSH_GROUP" >/dev/null 2>&1 && return 0
    dseditgroup -o edit -a "$NAME" -t user "$SSH_GROUP" && write_state joinedSshGroup yes
}

change_firewall() {
    local network
    for network in $HOME_NETWORKS; do
        ufw $1 allow proto tcp from "$network" to any port "$2" >/dev/null || return 1
    done
}

open_firewall() {
    ! is_mac && command -v ufw >/dev/null && LC_ALL=C ufw status | grep -q '^Status: active' || return 0
    [ "$(cat "$STATE/firewall" 2>/dev/null)" != "$PORT" ] || return 0
    ask "The firewall ufw is on. Let the home network reach port $PORT? --remove undoes it." || return 0
    close_firewall
    # Written down first, so that what is half done is undone too.
    write_state firewall "$PORT"
    change_firewall "" "$PORT" || fail "ufw didn't take the rule."
}

close_firewall() {
    local port
    port=$(cat "$STATE/firewall" 2>/dev/null)
    ! is_number "$port" || change_firewall delete "$port"
}

# Deletes a folder that belongs to this script, and nothing else.
delete_ours() {
    case $1 in
        /var/db/entailorment-lend | /var/lib/entailorment-lend | /Users/remote | /home/remote) [ -z "$TRY" ] || return 1 ;;
        "$TRY/settings" | "$TRY/home") [ -n "$TRY" ] || return 1 ;;
        *) return 1 ;;
    esac
    [ -f "$STATE/user" ] && [ -d "$1" ] && [ ! -L "$1" ] && rm -rf -- "$1"
}

remove_everything() {
    local with_user=yes
    [ -f "$STATE/user" ] || fail "There is nothing of this script here."
    # Without the user there may still be the rest of a first start that failed.
    [ -n "$TRY" ] || ! has_user || is_ours || fail "The user $NAME is not the one of this script. Nothing was changed."
    say "Of this script, there is:"
    say "  $STATE, with its settings and the key that it lets in"
    [ ! -f "$STATE/firewall" ] || say "  port $(cat "$STATE/firewall") in the firewall ufw"
    [ ! -f "$STATE/joinedSshGroup" ] || say "  the user $NAME in the list of who may use Remote Login"
    [ -n "$TRY" ] || say "  the user $NAME and its group"
    if [ -d "$HOME_THERE" ]; then
        say "  $HOME_THERE, the folder of that user, with:"
        (cd "$HOME_THERE" && du -sh .[!.]* entailorment-agent/* 2>/dev/null | sed 's/^/    /')
        say "  In all: $(du -sh "$HOME_THERE" 2>/dev/null | cut -f1)"
    fi
    if [ -f "$STATE/takenOver" ]; then
        say "The user was here before this script, and can stay without it."
        ask "Delete the user $NAME and everything in its folder too?" || with_user=
        if [ -z "$with_user" ]; then say "The user and its folder stay."; fi
    fi
    ask "Delete ${with_user:+all of }this$([ -n "$with_user" ] || say " except the user and its folder")?" || fail "Nothing was changed."
    close_firewall
    [ ! -f "$STATE/joinedSshGroup" ] || dseditgroup -o edit -d "$NAME" -t user "$SSH_GROUP"
    [ -z "$with_user" ] || remove_user
    delete_ours "$STATE" || fail "The folder $STATE couldn't be deleted."
    say "Done."
}

remove_user() {
    local uid
    if [ -z "$TRY" ] && has_user; then
        uid=$(get_uid) || fail "The user $NAME is one of the system's. Nothing was changed."
        pkill -KILL -U "$uid"
        if is_mac; then
            sysadminctl -deleteUser "$NAME" 2>&1 | sed 's/^.*sysadminctl[^ ]* /  /'
            ! has_user || dscl . -delete "/Users/$NAME"
            ! has_user || fail "macOS didn't let the user go. Allow your terminal Full Disk Access in System Settings, Privacy & Security, and start this again."
        else
            userdel "$NAME" || fail "The user $NAME couldn't be deleted."
        fi
    fi
    [ -n "$TRY" ] || ! is_mac || ! has_group "$NAME" || dseditgroup -o delete "$NAME"
    [ ! -e "$HOME_THERE" ] || delete_ours "$HOME_THERE" || fail "Not all of $HOME_THERE could be deleted. On macOS, allow your terminal Full Disk Access and start this again."
}

# --- The door ---

write_settings() {
    local pam=yes address= networks=${HOME_NETWORKS// /,} line
    if [ -n "$TRY" ]; then
        pam=no networks=127.0.0.1
        address="ListenAddress 127.0.0.1"
    fi
    [ -z "$KEY" ] || write_state key "$KEY"
    write_state authorizedKeys "$(while read -r line; do say "restrict,pty,from=\"$networks\" $line"; done <"$STATE/key")"
    [ -f "$STATE/hostKey" ] || ssh-keygen -q -t ed25519 -N '' -C '' -f "$STATE/hostKey" || fail "Making a key for the server failed."
    cat >"$STATE/sshdConfig" <<END
# Written by lendComputer.sh at every start.
Port $PORT
AddressFamily inet
$address
HostKey "$STATE/hostKey"
AuthorizedKeysFile "$STATE/authorizedKeys"
PidFile none
LogLevel VERBOSE
AllowUsers $NAME
PermitRootLogin no
AuthenticationMethods publickey
PasswordAuthentication no
KbdInteractiveAuthentication no
HostbasedAuthentication no
UsePAM $pam
StrictModes yes
MaxAuthTries 3
LoginGraceTime 15
DisableForwarding yes
PermitTunnel no
PermitUserEnvironment no
PermitUserRC no
PrintMotd no
ClientAliveInterval 10
ClientAliveCountMax 6
SetEnv "ENTAILORMENT_ROOT=$ROOT" "ENTAILORMENT_LEND=$STATE" ENTAILORMENT_CORES=$LENT ENTAILORMENT_GRAPHICS=$GRAPHICS
END
}

# Only one at a time, and not before the last one has closed. The lock ends with the script and its watcher.
take_lock() {
    exec 8>>"$STATE/lock"
    if is_mac; then lockf -s -t 10 8; else flock -w 10 8; fi || fail "It is running already, in another terminal."
}

open_door() {
    local sshd=/usr/sbin/sshd problem
    # It starts itself again for each connection, and wants its whole path for that.
    [ -x "$sshd" ] || sshd=$(command -v sshd) || fail "There is no sshd here. Install OpenSSH's server."
    problem=$("$sshd" -t -f "$STATE/sshdConfig" 2>&1)
    # Some Linux systems have this folder only while their own server runs.
    case $problem in *"separation directory: /run/sshd"*) mkdir -p /run/sshd && problem= ;; esac
    [ -z "$problem" ] || fail "The server can't start: $problem"
    write_state state open
    : >"$STATE/sshd.log"
    # Each in a process group of its own, so that Ctrl+C reaches only this script. Whoever sits here goes first,
    # so everything runs with a low priority.
    set -m
    nice -n 10 "$sshd" -D -f "$STATE/sshdConfig" -E "$STATE/sshd.log" </dev/null >/dev/null 2>&1 8>&- &
    LISTENER=$!
    disown
    # Closes the door if this script is killed. It is stopped once the script has closed it itself.
    (
        trap '' INT HUP TERM TSTP
        while kill -0 $$ 2>/dev/null; do sleep 1 8>&-; done
        close_door
    ) </dev/null >/dev/null 2>&1 &
    WATCHER=$!
    disown
    # Trying it out on Linux leaves the computer's sleep alone.
    if is_mac; then
        caffeinate -ims -w $$ </dev/null >/dev/null 2>&1 8>&- &
    elif [ -z "$TRY" ]; then
        systemd-inhibit --what=sleep:idle --who=entailorment --why="Lent for checks" \
            tail --pid=$$ -f /dev/null </dev/null >/dev/null 2>&1 8>&- &
    fi
    disown 2>/dev/null
    set +m
    sleep 0.5
    is_door_open && return
    stop_watcher
    fail "The server didn't start: $(tail -n 3 "$STATE/sshd.log")"
}

is_door_open() { kill -0 "$LISTENER" 2>/dev/null; }
stop_watcher() { kill -KILL "$WATCHER" 2>/dev/null; }

# Every process below one, as `<pid> <program>`.
list_below() {
    ps -axo pid=,ppid=,comm= | awk -v top="$1" '
        { parent[$1] = $2; name[$1] = $3 }
        END {
            below[top] = 1
            do {
                more = 0
                for (pid in parent) if (!(pid in below) && (parent[pid] in below)) { below[pid] = 1; more = 1 }
            } while (more)
            for (pid in below) if (pid != top) print pid, name[pid]
        }'
}

# What jobs left behind. On Linux everything that came in through this door is known by its settings. macOS
# doesn't show those of every program, but there the user is only for this, so all of its programs are meant.
list_leftovers() {
    local pid rest uid
    if ! is_mac; then
        grep -lsz "^ENTAILORMENT_LEND=$STATE\$" /proc/[0-9]*/environ | cut -d/ -f3
    elif [ -z "$TRY" ]; then
        uid=$(get_uid) && pgrep -U "$uid"
    else
        ps -Eww -U "$(id -u)" -o pid=,command= | while read -r pid rest; do
            case $rest in *"ENTAILORMENT_LEND=$STATE "*) say "$pid" ;; esac
        done
    fi
}

end_leftovers() {
    local round pids uid
    uid=$(get_uid) || return
    for round in 1 2 3 4 5; do
        # The services that macOS starts for every user who comes in.
        [ -n "$TRY" ] || ! is_mac || launchctl bootout "user/$uid" 2>/dev/null
        pids=$(list_leftovers)
        [ -n "$pids" ] || return 0
        kill -KILL $pids 2>/dev/null
        sleep 0.2
    done
}

# Shuts the server and ends every job, with a moment for them to end by themselves.
close_door() {
    local below jobs round
    say closed >"$STATE/state"
    # Stopped first, so that nobody comes in between the list and the end.
    kill -STOP "$LISTENER" 2>/dev/null
    below=$(list_below "$LISTENER")
    jobs=$(say "$below" | awk '$2 !~ /sshd/ { print $1 }')
    below=$(say "$below" | awk '{ print $1 }')
    [ -z "$jobs" ] || kill -TERM $jobs 2>/dev/null
    for round in 1 2 3 4 5 6 7 8 9 10 11 12; do
        [ -n "$jobs" ] && kill -0 $jobs 2>/dev/null || break
        sleep 0.25
    done
    kill -KILL "$LISTENER" $below 2>/dev/null
    end_leftovers
}

# --- What is going on ---

# Each job says who runs it: a name, the branch, and a star if it has changes that aren't committed.
# The files come from the lent user, so nothing in them is trusted: numbers are numbers, and text is plain.
clean() { CLEANED=${1//[^[:print:]]/}; }

read_jobs() {
    local file state size since pid caller command
    RUNNING=() WAITING=()
    for file in "$ROOT"/jobs/[0-9]*-[0-9]*; do
        [ -f "$file" ] && [ ! -L "$file" ] || continue
        IFS=$'\t' read -r -n 1000 state size since pid caller command <"$file" 2>/dev/null
        is_number "$since" && is_number "$pid" && kill -0 "$pid" 2>/dev/null || continue
        printf -v command '%-24.24s  %s' "$caller" "$command"
        clean "$command"
        case $state in
            waiting) WAITING+=("$since $CLEANED") ;;
            copying) RUNNING+=("$since $CLEANED (copying)") ;;
            *) RUNNING+=("$since $CLEANED") ;;
        esac
    done
}

read_ended() {
    local at seconds code caller command file=$ROOT/jobs/ended
    ENDED=() DONE=0 FAILED=0
    [ -f "$file" ] && [ ! -L "$file" ] || return
    while IFS=$'\t' read -r at seconds code caller command; do
        is_number "$at" && is_number "$seconds" && [ "$at" -ge "$STARTED" ] || continue
        DONE=$((DONE + 1))
        case $code in
            0) code=ok ;;
            stopped) ;;
            *) code=failed FAILED=$((FAILED + 1)) ;;
        esac
        printf -v command '%-7s  %-24.24s  %s' "$code" "$caller" "$command"
        clean "$command"
        ENDED=("$seconds $CLEANED" "${ENDED[@]}")
    done < <(tail -n 500 "$file")
}

# Who knocked and wasn't let in. Only the server's log says why, and whoever knocked doesn't learn it.
read_refused() {
    local count line reasons
    reasons="^(Failed publickey for $NAME |Invalid user |User .* not allowed |Authentication tried for |Access denied for user )"
    count=$(grep -cE "$reasons" "$STATE/sshd.log")
    is_number "$count" && [ "$count" -ne "$REFUSED" ] || return
    REFUSED=$count REFUSED_AT=$NOW
    line=$(grep -E "$reasons" "$STATE/sshd.log" | tail -n 1)
    case $line in
        Failed*) REASON="with a key that isn't the one you gave" ;;
        Authentication*) REASON="with the right key, but not from the home network" ;;
        Access*) REASON="with the right key, but this system doesn't let $NAME in" ;;
        *) REASON="as another user than $NAME" ;;
    esac
}

format_time() {
    if [ "$1" -lt 60 ]; then
        TIME="$1 s"
    elif [ "$1" -lt 3600 ]; then
        TIME="$(($1 / 60)) min $(($1 % 60)) s"
    else
        TIME="$(($1 / 3600)) h $(($1 % 3600 / 60)) min"
    fi
}

read_load() {
    if is_mac; then LOAD=$(sysctl -n vm.loadavg | awk '{ print $2 }'); else read -r LOAD _ </proc/loadavg; fi
}

# --- The dashboard ---

BOLD=$'\033[1m' DIM=$'\033[2m' GREEN=$'\033[32m' YELLOW=$'\033[33m' RED=$'\033[31m' PLAIN=$'\033[0m'

# Adds a line: a colour, text on the left, and text at the right edge.
add() {
    local line left=$((WIDTH - 3 - ${#3}))
    [ "$LINES_LEFT" -gt 0 ] || return
    LINES_LEFT=$((LINES_LEFT - 1))
    printf -v line ' %-*.*s %s' "$left" "$left" "$2" "$3"
    SCREEN+="$1$line$PLAIN"$'\033[K\n'
}

# Adds up to so many of the jobs, `<since> <text>` each.
add_jobs() {
    local most=$1 job shown=0
    shift
    [ $# -gt 0 ] || add "$DIM" "  nothing"
    for job in "$@"; do
        if [ "$shown" -eq "$most" ]; then
            add "$DIM" "  and $(($# - shown)) more"
            return
        fi
        shown=$((shown + 1))
        format_time $((NOW - ${job%% *}))
        add "" "  ${job#* }" "$TIME"
    done
}

draw() {
    local rows columns colour title first second job rest count=${#RUNNING[@]} failed=
    read -r rows columns < <(stty size 2>/dev/null)
    is_number "$rows" && [ "$rows" -gt 0 ] || rows=24
    is_number "$columns" && [ "$columns" -gt 0 ] || columns=80
    WIDTH=$columns
    [ "$WIDTH" -ge 40 ] || WIDTH=40
    [ "$WIDTH" -le 120 ] || WIDTH=120
    # Room for the three lines at the bottom, and none in the last row, where the terminal would scroll.
    LINES_LEFT=$((rows - 4))
    SCREEN=$'\033[H'
    if [ "$PRESSED" -eq 0 ]; then
        colour=$GREEN title=OPEN
        first="Ctrl+C: take no new jobs, let the running ones finish, then close."
        second="Ctrl+C twice: end them at once and close."
    else
        colour=$YELLOW title="WRAPPING UP"
        first="Takes no new jobs, and closes when the running ones have finished: $count left."
        second="Ctrl+C again: end them at once and close."
    fi
    read_load
    format_time $((NOW - STARTED))
    add "$BOLD$colour" "entailorment: this computer is lent" "$title"
    add "$DIM" "$LENT of $CORES cores, $([ "$GRAPHICS" = yes ] || say "no graphics card, ")load $LOAD, for $TIME" "$ADDRESS"
    if [ "$REFUSED" -gt 0 ]; then
        format_time $((NOW - REFUSED_AT))
        add "$YELLOW" "Somebody knocked $REASON." "$TIME ago"
    fi
    add
    add "$BOLD" "Running"
    add_jobs 6 "${RUNNING[@]}"
    add
    add "$BOLD" "Waiting for their turn"
    add_jobs 3 "${WAITING[@]}"
    add
    [ "$FAILED" -eq 0 ] || failed=", $FAILED of them failed"
    add "$BOLD" "Done since the start: $DONE$failed"
    [ "$DONE" -gt 0 ] || add "$DIM" "  nothing"
    for job in "${ENDED[@]}"; do
        [ "$LINES_LEFT" -gt 0 ] || break
        format_time "${job%% *}"
        rest=${job#* }
        case $rest in ok*) colour=$DIM ;; stopped*) colour=$YELLOW ;; *) colour=$RED ;; esac
        add "$colour" "  $rest" "$TIME"
    done
    LINES_LEFT=3
    add
    add "$DIM" "$first"
    add "$DIM" "$second"
    # A terminal that is gone can't be written to.
    printf '%s\033[J' "$SCREEN" 2>/dev/null || HUNG_UP=yes
}

show_dashboard() {
    PRESSED=0 HUNG_UP= REFUSED=0
    trap 'PRESSED=$((PRESSED + 1))' INT
    trap 'HUNG_UP=yes' HUP TERM
    trap '' TSTP
    # Another page of the terminal, without the cursor and without typed keys.
    stty -echo 2>/dev/null
    printf '\033[?1049h\033[?25l'
    while [ -z "$HUNG_UP" ] && [ "$PRESSED" -lt 2 ] && is_door_open; do
        NOW=$((STARTED + SECONDS - STARTED_SECONDS))
        # Said before looking who runs, so that no job begins unseen: a job writes itself down before it reads this.
        [ "$PRESSED" -eq 0 ] || say closing >"$STATE/state"
        read_jobs
        [ "$PRESSED" -eq 0 ] || [ ${#RUNNING[@]} -gt 0 ] || break
        read_ended
        read_refused
        draw
        sleep 1
    done
    trap '' INT HUP TERM
    [ -z "$HUNG_UP" ] || exec >/dev/null 2>&1
    printf '\033[?25h\033[?1049l'
    is_door_open || say "The server ended by itself: $(tail -n 3 "$STATE/sshd.log")"
    [ ${#RUNNING[@]} -eq 0 ] || say "Ending what still runs."
    close_door
    read_ended
    stop_watcher
    stty echo 2>/dev/null
    say "Closed. Nothing of it runs any more, and nobody can come in. Jobs done: $DONE."
}

# --- One after the other ---

# Before asking for the password: what will happen, and whose key it is.
explain_first_start() {
    if is_mac && ! xcode-select -p >/dev/null 2>&1; then
        fail "The checks need Apple's command line tools. Get them with: xcode-select --install"
    fi
    if [ -z "$KEY$TRY" ] && has_user; then
        say "There is a user \"$NAME\" here already. If it is a helper of entailorment, it can stay as it is, with its key."
        say "Looking at it needs admin rights, so you will be asked for your password. Then this asks before it goes on."
        return
    fi
    if [ -z "$KEY" ]; then
        say "Whose computer may use this one? Paste their public key, one line that begins with ssh-ed25519:"
        read -r KEY
        check_key "$KEY"
    fi
    say
    show_key "$KEY"
    say "The computer that it comes from shows the same code. If not, this is another key."
    say
    say "While this script runs, whoever has this key can run programs here, from your home network."
    if [ -n "$TRY" ]; then
        say "This only tries it out in $TRY, for this computer and without a new user."
    elif [ -f "$STATE/key" ]; then
        say "The key from before no longer works then."
    elif has_user; then
        say "They run as the user \"$NAME\", who is here already. If it is a helper of entailorment, it stays as it is."
    else
        say "They run as a new hidden user \"$NAME\" without admin rights. --remove takes everything away again."
    fi
    [ -n "$TRY" ] || say "You will be asked for your password, as this needs admin rights."
    ask "Go on?" || fail "Nothing was changed."
}

main() {
    read_arguments "$@"
    if [ -z "$REMOVE$EXPLAINED" ]; then
        [ -z "$FROM" ] || fetch_key
        [ -z "$KEY" ] && [ -f "$STATE/key" ] || explain_first_start
    fi
    if [ -z "$TRY" ] && [ "$(id -u)" != 0 ]; then
        [ -z "$REMOVE" ] || exec sudo /bin/bash "$SCRIPT" --remove
        set -- --explained --lend "$LENT" --port "$PORT" ${KEY:+"$KEY"}
        [ "$GRAPHICS" = yes ] || set -- "$@" --no-graphics
        exec sudo /bin/bash "$SCRIPT" "$@"
    fi
    # From here on it runs as root, so nothing depends on the settings of whoever started it.
    PATH=/usr/bin:/bin:/usr/sbin:/sbin
    export LC_ALL=C
    umask 022
    cd / || exit 1

    HOME_THERE=$(get_home)
    ROOT=$HOME_THERE/entailorment-agent
    if [ -n "$REMOVE" ]; then
        [ ! -d "$STATE" ] || take_lock
        remove_everything
        return
    fi
    if [ -z "$TRY" ]; then
        make_user
        join_ssh_group
        open_firewall
    else
        write_state user trying
        mkdir -p "$ROOT"
    fi
    take_lock
    write_settings
    ADDRESS="$(get_address), port $PORT"
    [ -z "$TRY" ] || ADDRESS="only here, port $PORT"
    STARTED=$(date +%s)
    STARTED_SECONDS=$SECONDS
    open_door
    show_dashboard
}

# Read as a whole before it starts, so that a `git pull` meanwhile changes nothing.
main "$@"
exit
