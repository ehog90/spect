#!/usr/bin/env bash
# Monorepo deployment: pull, build every image, restart only the services whose image changed.
# BuildKit cache makes the build of unchanged services instant and keeps their image ID, so which
# services change follows from the Dockerfiles' COPY steps (e.g. packages/entities → user-worker, comment-broker).
#
#   scripts/deploy.sh            # deploy what changed
#   scripts/deploy.sh --force    # restart every built service
#
# Secrets (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, ANTHROPIC_API_KEY, ...) come from .env next to compose.yaml.
set -uo pipefail

# Webhook kompatibilitás (ha nincs terminál, ne dobjon hibát az animáció)
export TERM=${TERM:-xterm}

REPO_ROOT="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
cd "$REPO_ROOT" || exit 1

if [ -f .env ]; then
    set -a
    # shellcheck disable=SC1091
    . ./.env
    set +a
fi
# Same default as the top-level `name` in compose.yaml: images are called <project>-<service>.
PROJECT="${COMPOSE_PROJECT_NAME:-spect-backend}"

FORCE_MODE=0
for arg in "$@"; do
    [[ "$arg" == "--force" || "$arg" == "-f" ]] && FORCE_MODE=1
done

# --- TELEGRAM ÉRTESÍTŐ FÜGGVÉNYEK ---
send_telegram() {
    [ -z "${TELEGRAM_BOT_TOKEN:-}" ] && return 0
    curl -s -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
        -d chat_id="${TELEGRAM_CHAT_ID}" \
        --data-urlencode text="$1" > /dev/null
}

send_telegram_file() {
    [ -z "${TELEGRAM_BOT_TOKEN:-}" ] && return 0
    curl -s -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendDocument" \
        --form-string chat_id="${TELEGRAM_CHAT_ID}" \
        -F document=@"$1" \
        --form-string caption="$2" > /dev/null
}

# Egyetlen, helyben frissülő (értesítés nélküli) üzenet: az első hívás elküldi, a többi átírja.
TG_PROGRESS_SENT=0
TG_PROGRESS_ID=""
telegram_progress() {
    [ -z "${TELEGRAM_BOT_TOKEN:-}" ] && return 0
    local API="https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}"
    if [ $TG_PROGRESS_SENT -eq 0 ]; then
        TG_PROGRESS_SENT=1
        TG_PROGRESS_ID=$(curl -s --max-time 10 -X POST "$API/sendMessage" \
            -d chat_id="${TELEGRAM_CHAT_ID}" -d disable_notification=true \
            --data-urlencode text="$1" | grep -o '"message_id":[0-9]*' | head -n 1 | cut -d: -f2)
    elif [ -n "$TG_PROGRESS_ID" ]; then
        curl -s --max-time 10 -X POST "$API/editMessageText" \
            -d chat_id="${TELEGRAM_CHAT_ID}" -d message_id="$TG_PROGRESS_ID" \
            --data-urlencode text="$1" > /dev/null
    fi
}

BUILD_LOG=$(mktemp --suffix=.log)
LOCK_DIR=$(git rev-parse --git-common-dir)
PID_FILE="$LOCK_DIR/spect-deploy.pid"
CHILD=""        # háttérfolyamat (build, zárra várás), amit megszakításkor le kell állítani
RESTARTING=0    # a service-ek újraindítása közben nem állunk le, különben leállítva maradnának

cleanup() {
    tput cnorm 2>/dev/null
    rm -f "$BUILD_LOG"
    [ "$(cat "$PID_FILE" 2>/dev/null)" == "$$" ] && rm -f "$PID_FILE"
}
abort() {
    [ -n "$TG_PROGRESS_ID" ] && telegram_progress "⏹️ Build megszakítva."
    if [ -n "$CHILD" ]; then
        kill "$CHILD" 2>/dev/null
        wait "$CHILD" 2>/dev/null
    fi
    cleanup
    printf "\n\033[K%s\n" "$1"
    exit 1
}
on_int() {
    local NOTE=""
    [ $RESTARTING -eq 1 ] && NOTE=$'\n⚠️ Az újraindítás közben történt: lehet, hogy egyes service-ek leállítva maradtak.'
    send_telegram "❌ SPECT Deployment kézzel megszakítva (Ctrl+C).${NOTE}"
    abort "❌ Folyamat megszakítva!"
}
trap on_int INT
# TERM: egy újabb deployment kérte a leállást
on_term() {
    [ $RESTARTING -eq 1 ] && return
    send_telegram "⏭️ SPECT Deployment: újabb deployment indult, ez leállt."
    abort "⏭️  Újabb deployment indult, ez leáll."
}
trap on_term TERM
trap cleanup EXIT

# --- EGYSZERRE EGY DEPLOYMENT ---
# Ha már fut egy (pl. két gyors push két webhookot küld), az újabb leállítja és átveszi a helyét: a legfrissebb
# commit kerül ki. Az újraindítási fázisban lévőt nem állítja le, hanem megvárja.
# A zárat a kernel engedi el, amikor a folyamat (és a gyerekei) kilépnek, így nem marad beragadt zár.
exec 9> "$LOCK_DIR/spect-deploy.lock"
PREVIOUS_PID=$(cat "$PID_FILE" 2>/dev/null)
echo $$ > "$PID_FILE"
if ! flock -n 9; then
    echo "⏳ Fut egy korábbi deployment, leállítom és megvárom..."
    [ -n "$PREVIOUS_PID" ] && kill -TERM "$PREVIOUS_PID" 2>/dev/null
    # Háttérben + wait: így egy még újabb deployment TERM jele várakozás közben is azonnal hat.
    flock 9 &
    CHILD=$!
    wait "$CHILD"
    CHILD=""
fi
# Ha várakozás közben egy még újabb deployment érkezett, az veszi át: ez kimarad.
if [ "$(cat "$PID_FILE" 2>/dev/null)" != "$$" ]; then
    echo "⏭️  Újabb deployment vár, ez kimarad."
    exit 0
fi

# --- TAKARÍTÁS ---
# A lecserélt image-ek névtelenül (dangling) maradnak, a build cache pedig minden builddel nő. A futó konténerek
# image-ét a prune nem törli; a 7 napja nem használt cache bejegyzések (régi lockfile-ok rétegei) mennek.
prune_docker() {
    docker image prune -f > /dev/null 2>&1
    docker builder prune -f --filter until=168h > /dev/null 2>&1
}

# --- BUILD ÁLLAPOT ---
# A párhuzamos build naplója összefésült, ezért service-enként kell szétválogatni: terminálban élő tábla,
# terminál nélkül (webhook) csak a változások, Telegramon egy frissülő üzenet.
SPINNER=("⠋" "⠙" "⠹" "⠸" "⠼" "⠴" "⠦" "⠧" "⠇" "⠏")
COLS=$(tput cols 2>/dev/null || echo 80)
BUILD_SERVICES=()
declare -A STATE=() STEP=() OUTPUT=() TOOK=()

buildable_services() {
    docker compose config 2>/dev/null | awk '
        /^[^ ]/ { in_services = ($1 == "services:") }
        in_services && /^  [^ ]/ { service = $1; sub(/:$/, "", service) }
        in_services && /^    build:/ { print service }'
}

# A --progress=plain naplóból service-enként: név, állapot, futó lépés, annak utolsó kimeneti sora.
parse_build_log() {
    awk -v services="${BUILD_SERVICES[*]}" '
        /^#[0-9]+ / {
            id = $1
            rest = substr($0, length(id) + 2)
            gsub(/\033\[[0-9;?]*[A-Za-z]/, "", rest)
            gsub(/[\001-\037]/, " ", rest)
            if (rest ~ /^\[/) {
                # "[service stage 2/5] parancs"
                close_at = index(rest, "]")
                label = substr(rest, 2, close_at - 2)
                command = substr(rest, close_at + 2)
                gsub(/ --mount=[^ ]+/, "", command)
                split(label, word, " ")
                owner[id] = word[1]
                stage = substr(label, length(word[1]) + 2)
                text = (stage == "" ? "" : "[" stage "] ") command
                if (step[id] != text) output[id] = ""
                step[id] = text
                is_export[id] = (command == "exporting to image")
                finished[id] = 0
                seen[id] = NR
            } else if (rest ~ /^(DONE|CACHED|CANCELED)/) {
                finished[id] = 1
                if (is_export[id] && rest ~ /^DONE/) built[owner[id]] = 1
            } else if (rest ~ /^ERROR/) {
                finished[id] = 1
                failed[owner[id]] = step[id]
            } else if (rest != "...") {
                sub(/^[0-9]+\.[0-9]+ /, "", rest)
                output[id] = rest
                seen[id] = NR
            }
        }
        END {
            count = split(services, list, " ")
            for (i = 1; i <= count; i++) {
                service = list[i]
                current = ""
                for (id in owner)
                    if (owner[id] == service && !finished[id] && (current == "" || seen[id] > seen[current])) current = id
                state = (service in failed) ? "fail" : (service in built) ? "done" : (current != "") ? "run" : "wait"
                text = (state == "fail") ? failed[service] : step[current]
                printf "%s\037%s\037%s\037%s\n", service, state, text, output[current]
            }
        }
    ' "$BUILD_LOG"
}

fmt_time() { printf '%d:%02d' $(($1 / 60)) $(($1 % 60)); }

status_line() {
    local SERVICE=$1 MAX_STEP=$2
    case ${STATE[$SERVICE]:-wait} in
        done) echo "✅ ${SERVICE} (${TOOK[$SERVICE]})" ;;
        fail) echo "❌ ${SERVICE} (${TOOK[$SERVICE]}) ${STEP[$SERVICE]:0:$MAX_STEP}" ;;
        run) echo "🔨 ${SERVICE}: ${STEP[$SERVICE]:0:$MAX_STEP}" ;;
        cancel) echo "⏹️ ${SERVICE}" ;;
        *) echo "⏳ ${SERVICE}" ;;
    esac
}

# $1: a build kilépési kódja, ha már véget ért.
update_status() {
    local RC=${1:-} SERVICE NEW_STATE NEW_STEP NEW_OUTPUT CHANGED
    while IFS=$'\037' read -r SERVICE NEW_STATE NEW_STEP NEW_OUTPUT; do
        if [ "$RC" == 0 ]; then
            NEW_STATE=done
        elif [ -n "$RC" ] && [ "$NEW_STATE" != fail ] && [ "$NEW_STATE" != done ]; then
            NEW_STATE=cancel
        fi
        [[ "$NEW_STATE" == done || "$NEW_STATE" == fail ]] && : "${TOOK[$SERVICE]:=$(fmt_time $((SECONDS - BUILD_START)))}"
        CHANGED="${STATE[$SERVICE]:-wait}|${STEP[$SERVICE]:-}"
        STATE[$SERVICE]=$NEW_STATE
        STEP[$SERVICE]=$NEW_STEP
        OUTPUT[$SERVICE]=$NEW_OUTPUT
        if [ ! -t 1 ] && [ "$NEW_STATE" != wait ] && [ "$CHANGED" != "${NEW_STATE}|${NEW_STEP}" ]; then
            status_line "$SERVICE" 120
        fi
    done < <(parse_build_log)
}

build_title() {
    local DONE=0 SERVICE
    for SERVICE in "${BUILD_SERVICES[@]}"; do
        [ "${STATE[$SERVICE]:-}" == done ] && DONE=$((DONE + 1))
    done
    echo "$1 $(fmt_time $((SECONDS - BUILD_START))) · ${DONE}/${#BUILD_SERVICES[@]} kész"
}

telegram_status() {
    local TEXT SERVICE
    TEXT="$(build_title "$1")"$'\n'
    for SERVICE in "${BUILD_SERVICES[@]}"; do
        TEXT+=$'\n'"$(status_line "$SERVICE" 60)"
    done
    telegram_progress "$TEXT"
}

DRAWN=0
draw_status() {
    [ -t 1 ] || return 0
    local SERVICE LINE
    # A kurzor vissza a tábla tetejére; a sorok nem törhetnek, különben elcsúszik.
    [ $DRAWN -gt 0 ] && printf '\033[%dA' "$DRAWN"
    LINE=$(build_title "$1")
    printf '\r\033[K%s\n' "${LINE:0:COLS-2}"
    for SERVICE in "${BUILD_SERVICES[@]}"; do
        LINE=$(status_line "$SERVICE" 60)
        [ "${STATE[$SERVICE]:-}" == run ] && LINE+="  │ ${OUTPUT[$SERVICE]}"
        printf '\033[K%s\n' "${LINE:0:COLS-2}"
    done
    DRAWN=$((${#BUILD_SERVICES[@]} + 1))
}

# Az állapot követése, amíg a build fut; a build kilépési kódjával tér vissza.
watch_build() {
    local PID=$1 IDX=0 RC TITLE LAST_SENT=-5
    BUILD_START=$SECONDS
    mapfile -t BUILD_SERVICES < <(buildable_services)
    [ -t 1 ] && tput civis 2>/dev/null
    while kill -0 "$PID" 2>/dev/null; do
        update_status
        draw_status "${SPINNER[$IDX]} Docker build"
        # A Telegram korlátozza az üzenetek szerkesztésének gyakoriságát.
        if [ $((SECONDS - LAST_SENT)) -ge 5 ]; then
            telegram_status "🏗️ SPECT build"
            LAST_SENT=$SECONDS
        fi
        IDX=$(( (IDX + 1) % 10 ))
        sleep 0.5
    done
    wait "$PID"
    RC=$?
    TITLE="✅ SPECT build kész"
    [ $RC -ne 0 ] && TITLE="❌ SPECT build hiba"
    update_status $RC
    draw_status "$TITLE"
    telegram_status "$TITLE"
    TG_PROGRESS_ID=""
    [ -t 1 ] && tput cnorm 2>/dev/null
    return $RC
}

declare -A APP_EMOJIS=(
    ["user-worker"]="👷" ["comment-broker"]="📨" ["comment-stream"]="🌊" ["ui"]="🎨"
    ["backend"]="⚙️" ["media-converter"]="🖼️" ["entities"]="🧩"
)

# --- GIT ---
# Webhookból nincs terminál: a git/ssh ne kérjen jelszót vagy megerősítést, hanem hibázzon.
export GIT_TERMINAL_PROMPT=0
export GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new}"

OLD_HEAD=$(git rev-parse HEAD)
echo "📦 Forráskód frissítése..."
if ! git pull --ff-only --progress >> "$BUILD_LOG" 2>&1; then
    printf "❌ A git pull sikertelen!\n"
    send_telegram_file "$BUILD_LOG" "❌ SPECT Deployment: a git pull sikertelen. Napló csatolva:"
    exit 1
fi
NEW_HEAD=$(git rev-parse HEAD)

if [ "$OLD_HEAD" == "$NEW_HEAD" ] && [ $FORCE_MODE -eq 0 ]; then
    echo "✅ Nincs új kód, a deployment befejeződött."
    send_telegram "💤 SPECT Deployment: Nincs új commit. Minden naprakész."
    exit 0
fi

# Utolsó commit azokban a projektekben, amelyek változtak
CHANGES=""
if [ "$OLD_HEAD" != "$NEW_HEAD" ]; then
    for DIR in apps/* packages/*; do
        git diff --quiet "$OLD_HEAD" "$NEW_HEAD" -- "$DIR" && continue
        NAME=$(basename "$DIR")
        INFO=$(git log -1 --format='%h - %s%n👤 %an, %ar' -- "$DIR")
        CHANGES+="${APP_EMOJIS[$NAME]:-📦} ${NAME}"$'\n'"${INFO}"$'\n\n'
    done
fi
send_telegram "⏳ SPECT Deployment elindult a szerveren...

📝 ${OLD_HEAD:0:7} → ${NEW_HEAD:0:7}
${CHANGES:-$(git log -1 --format='%h - %s%n👤 %an, %ar')}"
[ $FORCE_MODE -eq 1 ] && echo "⚠️  FORCE mód aktív."

# --- BUILD ---
echo "🏗️ Image-ek buildelése (a változatlanok a cache-ből jönnek)..."
docker compose --progress=plain build >> "$BUILD_LOG" 2>&1 &
CHILD=$!
if ! watch_build $CHILD; then
    printf "\n❌ Hiba a build folyamat során! A napló vége:\n\n"
    tail -n 40 "$BUILD_LOG"
    send_telegram_file "$BUILD_LOG" "❌ SPECT Build HIBA! A futó rendszer érintetlen maradt. Részletes build napló csatolva:"
    exit 1
fi
CHILD=""
echo "✅ Build sikeresen befejeződött."

# --- MELYIK SERVICE VÁLTOZOTT ---
# Egy buildelt service akkor változott, ha a friss image-e más, mint a futó konténereié.
CHANGED_SERVICES=()
for SERVICE in $(docker compose config --services); do
    # Kész image-ből futó service-ek (mongo, redis, ...) nincsenek itt buildelve
    IMAGE_ID=$(docker image inspect -f '{{.Id}}' "${PROJECT}-${SERVICE}" 2>/dev/null) || continue
    RUNNING_IDS=$(docker compose ps -a -q "$SERVICE" 2>/dev/null | xargs -r docker inspect -f '{{.Image}}' 2>/dev/null | sort -u)
    if [ $FORCE_MODE -eq 1 ] || [ "$RUNNING_IDS" != "$IMAGE_ID" ]; then
        CHANGED_SERVICES+=("$SERVICE")
    fi
done

if [ ${#CHANGED_SERVICES[@]} -eq 0 ]; then
    docker compose up -d > /dev/null 2>&1
    prune_docker
    echo "✅ Egyik image sem változott, a deployment befejeződött."
    send_telegram "💤 SPECT Deployment: új commit érkezett, de egyik service image-e sem változott."
    exit 0
fi

RESTARTING=1
echo "🛑 Érintett service-ek leállítása: ${CHANGED_SERVICES[*]}"
for SERVICE in "${CHANGED_SERVICES[@]}"; do
    until docker compose stop "$SERVICE" > /dev/null 2>&1; do sleep 3; done
done

echo "🟢 Docker szervizek elindítása..."
docker compose up -d
prune_docker

echo "✅ Deployment sikeresen befejeződött!"
SERVICES_LIST=""
for SERVICE in "${CHANGED_SERVICES[@]}"; do
    SERVICES_LIST+="• ${SERVICE}"$'\n'
done
send_telegram "✅ SPECT Deployment SIKERES! 🚀

Frissített és újraindított szolgáltatások:
${SERVICES_LIST}"
