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
# Whether the terminal shows more than plain letters. It says so to whoever starts this, but not always through sudo.
case ${LC_ALL:-${LC_CTYPE:-$LANG}} in *[Uu][Tt][Ff]*) SIGNS=unicode ;; *) SIGNS=plain ;; esac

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
            --signs) SIGNS=${2:-} && shift ;;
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

# What it knows of the jobs comes from files of the lent user, so nothing in them is trusted: numbers are numbers,
# and text is plain. `CALLER` says who runs a job: a name, the branch, and a star if it has changes that aren't
# committed. Without a name, the branch stands for it.
clean_job() {
    CALLER=${1//[^[:print:]]/} COMMAND=${2//[^[:print:]]/}
    case $CALLER in
        *"  "*) WHO=${CALLER%%  *} BRANCH=${CALLER#*  } ;;
        *) WHO=${CALLER%\*} BRANCH=$CALLER ;;
    esac
}

read_jobs() {
    local file state size since pid caller command
    RUNNING=() WAITING=()
    for file in "$ROOT"/jobs/[0-9]*-[0-9]*; do
        [ -f "$file" ] && [ ! -L "$file" ] || continue
        IFS=$'\t' read -r -n 1000 state size since pid caller command <"$file" 2>/dev/null
        is_number "$since" && is_number "$pid" && kill -0 "$pid" 2>/dev/null || continue
        clean_job "$caller" "$command"
        case $state in
            waiting) WAITING+=("$since"$'\t'"$CALLER"$'\t'"$COMMAND") ;;
            copying) RUNNING+=("$since"$'\t'"$CALLER"$'\t'"$COMMAND (copying)") ;;
            *) RUNNING+=("$since"$'\t'"$CALLER"$'\t'"$COMMAND") ;;
        esac
    done
}

# Reads on where it stopped the last time, so that a long evening costs no more than a short one.
read_ended() {
    local at seconds code caller command file=$ROOT/jobs/ended
    if [ -z "$READS_ENDED" ]; then
        [ -f "$file" ] && [ ! -L "$file" ] && exec 6<"$file" || return
        READS_ENDED=yes
    fi
    while IFS=$'\t' read -r at seconds code caller command <&6; do
        is_number "$at" && is_number "$seconds" && [ "$at" -ge "$STARTED" ] || continue
        clean_job "$caller" "$command"
        DONE=$((DONE + 1)) WORK=$((WORK + seconds))
        case $code in
            0) code=ok ;;
            stopped) ;;
            *) code=failed FAILED=$((FAILED + 1)) ;;
        esac
        count_for "$WHO" "$seconds"
        ENDED=("$seconds"$'\t'"$code"$'\t'"$CALLER"$'\t'"$COMMAND" "${ENDED[@]:0:99}")
    done
}

# How many jobs each name had, and for how long. This bash has no lists by name.
count_for() {
    local index
    for ((index = 0; index < ${#NAMES[@]}; index++)); do
        [ "${NAMES[index]}" != "$1" ] || break
    done
    NAMES[index]=$1
    COUNTS[index]=$((${COUNTS[index]:-0} + 1))
    WORKS[index]=$((${WORKS[index]:-0} + $2))
}

# Who knocked and wasn't let in. Only the server's log says why, and whoever knocked doesn't learn it.
read_refused() {
    local line
    while read -r line <&5; do
        case $line in
            "Failed publickey for $NAME "*) REASON="with a key that isn't the one you gave" ;;
            "Authentication tried for "*) REASON="with the right key, but not from the home network" ;;
            "Access denied for user "*) REASON="with the right key, but this system doesn't let $NAME in" ;;
            "Invalid user "* | "User "*" not allowed "*) REASON="as another user than $NAME" ;;
            *) continue ;;
        esac
        REFUSED_AT=$NOW
    done
}

# The load in hundredths, and the memory that is free, in GB. Every few seconds, as neither changes fast.
read_machine() {
    local load free
    [ $((NOW - READ_AT)) -ge 5 ] || return
    READ_AT=$NOW
    if is_mac; then
        read -r _ load _ < <(sysctl -n vm.loadavg)
        free=$(sysctl -n kern.memorystatus_level)
        MEMORY="$((MEMORY_SIZE * free / 100)) of $MEMORY_SIZE GB free"
    else
        read -r load _ </proc/loadavg
        free=$(awk '/^MemAvailable:/ { print int($2 / 1048576) }' /proc/meminfo)
        MEMORY="$free of $MEMORY_SIZE GB free"
    fi
    LOAD=$load
    load=${load/[.,]/}
    is_number "$load" || return
    LOADS+=($((10#$load)))
    [ ${#LOADS[@]} -le 120 ] || LOADS=("${LOADS[@]:1}")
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

# --- The dashboard ---
# A flock: whoever has a job here is a bird in the air, and whoever waits for a turn sits on the water. It is drawn
# once a second. Things move by one place at a time, and only while jobs run.

PLAIN=$'\033[0m' BOLD=$'\033[1m'

choose_colours() {
    local colours
    colours=$(tput colors 2>/dev/null)
    if is_number "$colours" && [ "$colours" -ge 256 ]; then
        TITLE=$'\033[1;38;5;80m' QUIET=$'\033[38;5;245m' WATER=$'\033[38;5;31m'
        GOOD=$'\033[38;5;108m' CALM=$'\033[38;5;179m' BAD=$'\033[38;5;174m'
        PLUMAGE=($'\033[38;5;215m' $'\033[38;5;117m' $'\033[38;5;183m' $'\033[38;5;150m' $'\033[38;5;211m'
            $'\033[38;5;222m' $'\033[38;5;116m' $'\033[38;5;252m')
    else
        TITLE=$'\033[1;36m' QUIET=$'\033[2m' WATER=$'\033[34m'
        GOOD=$'\033[32m' CALM=$'\033[33m' BAD=$'\033[31m'
        PLUMAGE=($'\033[33m' $'\033[36m' $'\033[35m' $'\033[32m' $'\033[37m')
    fi
}

# Everybody has a colour that comes from the name, so mostly the same on every computer. If somebody else has it
# already, the next that is free.
choose_plumage() {
    local index letter sum=7 count=${#PLUMAGE[@]}
    for ((index = 0; index < count; index++)); do
        [ "${WEARERS[index]}" != "$1" ] || { COLOUR=${PLUMAGE[index]} && return; }
    done
    for ((index = 0; index < ${#1}; index++)); do
        printf -v letter %d "'${1:index:1}"
        sum=$(((sum * 31 + letter) % 9973))
    done
    for ((index = 0; index < count; index++)); do
        letter=$(((sum + index) % count))
        [ -n "${WEARERS[letter]}" ] || { WEARERS[letter]=$1 && break; }
    done
    COLOUR=${PLUMAGE[letter]}
}

# A row is put together from pieces, each a colour and plain text, and counts how wide it is. Bars are characters
# that nobody types, one for each height, and become what they look like at the very end.
BARS=($'\002' $'\003' $'\004' $'\005' $'\006' $'\007' $'\010')
start_row() { ROW='' USED=0; }
put() {
    local text=${2:0:$((WIDTH - USED))}
    ROW+=$1$text${1:+$PLAIN}
    USED=$((USED + ${#text}))
}
# Goes on to a column, or stays if it is there already.
go_to() {
    local gap=$(($1 - USED))
    [ "$gap" -le 0 ] || { printf -v gap '%*s' "$gap" ''; put "" "$gap"; }
}
put_right() {
    go_to $((WIDTH - ${#2}))
    put "$1" "$2"
}
end_row() { ROWS+=("$ROW") WIDTHS+=("$USED"); }
add() {
    start_row
    put "$1" "$2"
    end_row
}

# Birds beat their wings slowly, each in its own time, and glide to and fro in a part of the sky of its own.
draw_sky() {
    local lane bird index since caller zone place lanes=$1 count=${#RUNNING[@]} label
    [ "$count" -le $((WIDTH / 6)) ] || count=$((WIDTH / 6))
    for ((lane = 0; lane < lanes; lane++)); do
        start_row
        for ((index = lane; index < count; index += lanes)); do
            IFS=$'\t' read -r since caller _ <<<"${RUNNING[index]}"
            clean_job "$caller"
            choose_plumage "$WHO"
            # With its name behind it, if there is room to glide besides.
            label=" ${WHO:0:14}"
            zone=$((WIDTH / count - 5 - ${#label}))
            [ "$zone" -ge 6 ] || zone=$((WIDTH / count - 5)) label=
            [ "$zone" -ge 1 ] || zone=1
            place=$(((NOW - since) / 2 % (2 * zone)))
            [ "$place" -lt "$zone" ] || place=$((2 * zone - place))
            go_to $((WIDTH / count * index + 1 + place))
            case $(((NOW + index) / 2 % 3)) in 0) bird='\v/' ;; 1) bird='-v-' ;; *) bird='~v~' ;; esac
            put "$COLOUR" "$bird"
            put "$QUIET" "$label"
        done
        end_row
    done
}

draw_water() {
    local wave='~  ~~   ~ ~    ~~~  ~   ' caller sleeper shift=0 index
    while [ ${#wave} -lt $((WIDTH + 24)) ]; do wave+=$wave; done
    [ ${#RUNNING[@]} -eq 0 ] || shift=$((NOW / 4 % 24))
    wave=${wave:shift}
    start_row
    if [ ${#RUNNING[@]}${#WAITING[@]} = 00 ]; then
        # Nobody needs anything, so they sleep.
        for sleeper in 6 13 19; do
            put "$WATER" "${wave:USED:$((sleeper - USED))}"
            put "$QUIET" "(-)>"
        done
    fi
    for ((index = 0; index < ${#WAITING[@]} && USED < WIDTH - 12; index++)); do
        IFS=$'\t' read -r _ caller _ <<<"${WAITING[index]}"
        clean_job "$caller"
        choose_plumage "$WHO"
        put "$WATER" "${wave:USED:4}"
        put "$COLOUR" "(o)>"
    done
    put "$WATER" "${wave:USED:$((WIDTH - USED))}"
    end_row
}

# Who has a job, on which branch, what it does, and how long it takes.
put_job() {
    local since=$1 who_width=$((WIDTH / 4)) end
    [ "$who_width" -ge 24 ] || who_width=24
    [ "$who_width" -le 40 ] || who_width=40
    who_width=$((who_width + USED))
    clean_job "$2" "$3"
    choose_plumage "$WHO"
    format_time "$since"
    if [ "$BRANCH" != "$CALLER" ]; then
        put "$COLOUR" "$WHO"
        put "" "  "
    fi
    put "$([ "$BRANCH" != "$CALLER" ] && say "$QUIET" || say "$COLOUR")" "${BRANCH:0:$((who_width - USED > 0 ? who_width - USED : 0))}"
    go_to $((who_width + 2))
    end=$((WIDTH - ${#TIME} - 2 - USED))
    [ "$end" -le 0 ] || put "$4" "${COMMAND:0:$end}"
    put_right "$QUIET" "$TIME"
}

# Adds up to so many of the jobs that run or wait.
add_jobs() {
    local sign=$1 most=$2 job since caller command shown=0
    shift 2
    for job in "$@"; do
        if [ "$shown" -eq "$most" ]; then
            add "$QUIET" "           and $(($# - shown)) more"
            return
        fi
        shown=$((shown + 1))
        IFS=$'\t' read -r since caller command <<<"$job"
        start_row
        clean_job "$caller"
        choose_plumage "$WHO"
        put "$COLOUR" "  $sign"
        go_to 11
        put_job $((NOW - since)) "$caller" "$command" ""
        end_row
    done
}

add_ended() {
    local job seconds code caller command colour rows=$1
    for job in "${ENDED[@]:0:$rows}"; do
        IFS=$'\t' read -r seconds code caller command <<<"$job"
        case $code in ok) colour=$GOOD ;; stopped) colour=$CALM ;; *) colour=$BAD ;; esac
        start_row
        put "$colour" "  $code"
        go_to 11
        put_job "$seconds" "$caller" "$command" "$QUIET"
        end_row
    done
}

# The latest loads as bars, so many rows high. The top is every core at work, or more if there was more.
add_load() {
    local high=$1 wide=$2 row load most=$((CORES * 100)) level text loads
    loads=("${LOADS[@]}")
    [ ${#loads[@]} -le "$wide" ] || loads=("${loads[@]: -wide}")
    for load in "${loads[@]}"; do [ "$load" -le "$most" ] || most=$load; done
    for ((row = high - 1; row >= 0; row--)); do
        text=
        for load in "${loads[@]}"; do
            level=$((load * high * 7 / most - row * 7))
            [ "$level" -le 7 ] || level=7
            [ "$level" -ge 1 ] || { [ "$row" -eq 0 ] && level=1; } || level=0
            if [ "$level" -eq 0 ]; then text+=' '; else text+=${BARS[level - 1]}; fi
        done
        if [ "$high" -eq 1 ]; then
            put "$WATER" "$text"
        else
            start_row
            go_to $((wide - ${#loads[@]}))
            put "$WATER" "$text"
            end_row
        fi
    done
}

# On the right, where there is room: who had jobs, and the load.
draw_side() {
    local index longest=0 bar
    ROWS=() WIDTHS=()
    add "$BOLD" "The flock"
    [ ${#NAMES[@]} -gt 0 ] || add "$QUIET" "nobody yet"
    for ((index = 0; index < ${#NAMES[@]}; index++)); do
        [ "${WORKS[index]}" -le "$longest" ] || longest=${WORKS[index]}
    done
    for ((index = 0; index < ${#NAMES[@]} && index < 8; index++)); do
        choose_plumage "${NAMES[index]}"
        format_time "${WORKS[index]}"
        start_row
        put "$COLOUR" "${NAMES[index]:0:14}"
        go_to 16
        bar=$((longest > 0 ? WORKS[index] * 8 / longest : 0))
        printf -v bar '%*s' $((bar + 1)) ''
        put "$COLOUR" "${bar// /${BARS[2]}}"
        put_right "$QUIET" "${COUNTS[index]} in $TIME"
        end_row
    done
    add "" ""
    start_row
    put "$BOLD" "Load"
    put_right "$QUIET" "$LOAD on $CORES cores"
    end_row
    add_load 4 "$WIDTH"
}

read_size() {
    local rows columns
    read -r rows columns < <(stty size 2>/dev/null)
    if ! is_number "$rows" || ! is_number "$columns" || [ "$rows" -eq 0 ] || [ "$columns" -eq 0 ]; then
        # The terminal itself knows, if it says where the cursor is after going as far as it can.
        rows=24 columns=80
        stty -icanon min 0 time 3 2>/dev/null
        printf '\033[999;999H\033[6n'
        IFS='[;' read -r -s -d R _ SEEN_ROWS SEEN_COLUMNS
        stty icanon 2>/dev/null
        is_number "$SEEN_ROWS" && is_number "$SEEN_COLUMNS" && rows=$SEEN_ROWS columns=$SEEN_COLUMNS
    fi
    HEIGHT=$rows FULL_WIDTH=$columns
    [ "$FULL_WIDTH" -ge 40 ] || FULL_WIDTH=40
}

draw() {
    local side=0 main_rows main_widths side_rows space most_running most_waiting index state colour word
    read_size
    # One column stays free, as some terminals begin a new line after the last.
    WIDTH=$((FULL_WIDTH - 2))
    ROWS=() WIDTHS=()
    format_time $((NOW - STARTED))
    if [ "$PRESSED" -eq 0 ]; then state=OPEN colour=$GOOD; else state="WRAPPING UP" colour=$CALM; fi
    start_row
    put "$TITLE" "The swarm"
    put "$QUIET" "  $ADDRESS"
    put_right "$BOLD$colour" "$state"
    end_row
    start_row
    word="$LENT of $CORES cores"
    [ "$GRAPHICS" = yes ] || word+=", no graphics card"
    put "$QUIET" "$word, $MEMORY, for $TIME"
    if [ "$WIDTH" -lt 118 ]; then
        go_to $((WIDTH - 18 - ${#LOAD}))
        put "$QUIET" "load $LOAD "
        add_load 1 $((WIDTH - USED))
    fi
    end_row
    if [ "$REFUSED_AT" -gt 0 ]; then
        format_time $((NOW - REFUSED_AT))
        start_row
        put "$CALM" "Somebody knocked $REASON."
        put_right "$QUIET" " $TIME ago"
        end_row
    fi
    if [ "$HEIGHT" -ge 20 ]; then
        draw_sky $((HEIGHT >= 30 ? 3 : 2))
        draw_water
    fi
    add "" ""

    if [ "$WIDTH" -ge 118 ]; then
        main_rows=("${ROWS[@]}")
        index=$WIDTH
        side=42 WIDTH=$side
        draw_side
        side_rows=("${ROWS[@]}")
        WIDTH=$((index - side - 4))
        ROWS=("${main_rows[@]}") WIDTHS=()
        index=${#ROWS[@]}
        while [ ${#WIDTHS[@]} -lt "$index" ]; do WIDTHS+=(0); done
    fi
    main_rows=${#ROWS[@]}
    # Under this, there are the three rows at the bottom, and the last one stays empty.
    space=$((HEIGHT - 4 - main_rows))
    most_running=$(((space - 6) / 2)) most_waiting=$((space / 6))
    [ "$most_running" -ge 2 ] || most_running=2
    [ "$most_waiting" -ge 1 ] || most_waiting=1
    start_row
    put "$BOLD" "In the air"
    [ ${#RUNNING[@]} -gt 0 ] || put "$QUIET" "  nobody, all is quiet"
    end_row
    add_jobs "~v~" "$most_running" "${RUNNING[@]}"
    [ "$HEIGHT" -lt 30 ] || add "" ""
    start_row
    put "$BOLD" "Waiting on the water"
    [ ${#WAITING[@]} -gt 0 ] || put "$QUIET" "  nobody"
    end_row
    add_jobs "(o)>" "$most_waiting" "${WAITING[@]}"
    [ "$HEIGHT" -lt 30 ] || add "" ""
    start_row
    put "$BOLD" "Back home"
    format_time "$WORK"
    if [ "$DONE" -eq 0 ]; then
        put "$QUIET" "  nobody yet"
    else
        put "$QUIET" "  $DONE $([ "$DONE" -eq 1 ] && say job || say jobs) in $TIME"
        [ "$FAILED" -eq 0 ] || put "$BAD" ", $FAILED failed"
    fi
    end_row
    space=$((HEIGHT - 4 - ${#ROWS[@]}))
    [ "$space" -le 0 ] || add_ended "$space"
    if [ "$side" -gt 0 ]; then
        for ((index = 0; index < ${#side_rows[@]} && main_rows + index < HEIGHT - 4; index++)); do
            ROW=${ROWS[main_rows + index]} USED=${WIDTHS[main_rows + index]:-0}
            WIDTH=$((FULL_WIDTH - 2 - side))
            go_to "$WIDTH"
            ROWS[main_rows + index]=$ROW${side_rows[index]}
        done
        WIDTH=$((FULL_WIDTH - 2))
    fi
    while [ ${#ROWS[@]} -lt $((HEIGHT - 4)) ]; do ROWS+=(""); done
    ROWS=("${ROWS[@]:0:$((HEIGHT - 4))}")
    add "" ""
    if [ "$PRESSED" -eq 0 ]; then
        add "$QUIET" "Ctrl+C   no new jobs, the running ones finish, then it closes"
        add "$QUIET" "twice    ends them at once and closes"
    else
        add "$CALM" "No new jobs come in. It closes when the last ${#RUNNING[@]} in the air $([ ${#RUNNING[@]} -eq 1 ] && say has || say have) landed."
        add "$QUIET" "Ctrl+C again ends them at once and closes"
    fi
    show_rows
}

# All at once, over what was there, so that nothing flickers.
show_rows() {
    local row screen=$'\033[?2026h\033[H' index signs
    for row in "${ROWS[@]}"; do screen+=" $row"$'\033[K\n'; done
    if [ "$SIGNS" = unicode ]; then signs=(▁ ▂ ▃ ▄ ▅ ▆ ▇); else signs=(_ . - = + '*' '#'); fi
    for ((index = 0; index < 7; index++)); do screen=${screen//${BARS[index]}/${signs[index]}}; done
    # A terminal that is gone can't be written to.
    printf '%s\033[J\033[?2026l' "$screen" 2>/dev/null || HUNG_UP=yes
}

say_goodbye() {
    local index who=
    format_time "$WORK"
    for ((index = 0; index < ${#NAMES[@]}; index++)); do
        choose_plumage "${NAMES[index]}"
        who+="${who:+, }$COLOUR${NAMES[index]}$PLAIN"
    done
    say
    if [ "$DONE" -gt 0 ]; then
        say "       $CALM\\v/$PLAIN     $CALM-v-$PLAIN      Thank you for the wings."
        say "   $CALM-v-$PLAIN     $CALM~v~$PLAIN          $DONE $([ "$DONE" -eq 1 ] && say job || say jobs) in $TIME, for $who."
    else
        say "       $CALM(-)>$PLAIN  $CALM(-)>$PLAIN       Thank you for the wings."
        say "                        Nobody needed them today."
    fi
    say " $WATER~  ~~   ~ ~    ~~~  ~$PLAIN  Closed. Nothing of it runs any more, and nobody can come in."
    say
}

show_dashboard() {
    PRESSED=0 HUNG_UP='' READS_ENDED='' REFUSED_AT=0 READ_AT=0 DRAWN_AT=0
    DONE=0 FAILED=0 WORK=0 ENDED=() NAMES=() COUNTS=() WORKS=() LOADS=() WEARERS=()
    if is_mac; then
        MEMORY_SIZE=$(($(sysctl -n hw.memsize) / 1073741824))
    else
        MEMORY_SIZE=$(awk '/^MemTotal:/ { print int($2 / 1048576 + 0.5) }' /proc/meminfo)
    fi
    choose_colours
    exec 5<"$STATE/sshd.log"
    trap 'PRESSED=$((PRESSED + 1))' INT
    trap 'HUNG_UP=yes' HUP TERM
    trap '' TSTP
    # Another page of the terminal, without the cursor, without typed keys, and without breaking long lines.
    stty -echo 2>/dev/null
    printf '\033[?1049h\033[?25l\033[?7l'
    while [ -z "$HUNG_UP" ] && [ "$PRESSED" -lt 2 ] && is_door_open; do
        NOW=$((STARTED + SECONDS - STARTED_SECONDS))
        # Said before looking who runs, so that no job begins unseen: a job writes itself down before it reads this.
        [ "$PRESSED" -eq 0 ] || say closing >"$STATE/state"
        read_jobs
        [ "$PRESSED" -eq 0 ] || [ ${#RUNNING[@]} -gt 0 ] || break
        read_ended
        read_refused
        read_machine
        # Hardly anything changes while nobody is here.
        if [ ${#RUNNING[@]}${#WAITING[@]} != 00 ] || [ "$NOW" -ge $((DRAWN_AT + 3)) ]; then
            draw
            DRAWN_AT=$NOW
        fi
        sleep 1
    done
    trap '' INT HUP TERM
    [ -z "$HUNG_UP" ] || exec >/dev/null 2>&1
    printf '\033[?7h\033[?25h\033[?1049l'
    is_door_open || say "The server ended by itself: $(tail -n 3 "$STATE/sshd.log")"
    [ ${#RUNNING[@]} -eq 0 ] || say "Ending what still runs."
    close_door
    read_ended
    stop_watcher
    stty echo 2>/dev/null
    say_goodbye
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
        set -- --explained --signs "$SIGNS" --lend "$LENT" --port "$PORT" ${KEY:+"$KEY"}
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
