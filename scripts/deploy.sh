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

SPINNER=("⠋" "⠙" "⠹" "⠸" "⠼" "⠴" "⠦" "⠧" "⠇" "⠏")
COLS=$(tput cols 2>/dev/null || echo 80)
MAX_TEXT_LEN=$((COLS - 35))
[ $MAX_TEXT_LEN -lt 20 ] && MAX_TEXT_LEN=20

# Spinner a log utolsó sorával, amíg a folyamat fut; a folyamat kilépési kódjával tér vissza.
spin() {
    local PID=$1 LABEL=$2 LOG=$3 IDX=0 LAST_LINE
    tput civis 2>/dev/null
    while kill -0 "$PID" 2>/dev/null; do
        LAST_LINE=$(tail -n 1 "$LOG" 2>/dev/null | tr '\r' '\n' | tail -n 1)
        printf "\r\033[K%s [%s] %s" "${SPINNER[$IDX]}" "$LABEL" "${LAST_LINE:0:$MAX_TEXT_LEN}"
        IDX=$(( (IDX + 1) % 10 ))
        sleep 0.1
    done
    tput cnorm 2>/dev/null
    wait "$PID"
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
if ! spin $CHILD "Docker Build" "$BUILD_LOG"; then
    printf "\n\033[K❌ Hiba a build folyamat során!\n"
    send_telegram_file "$BUILD_LOG" "❌ SPECT Build HIBA! A futó rendszer érintetlen maradt. Részletes build napló csatolva:"
    exit 1
fi
CHILD=""
printf "\r\033[K✅ Build sikeresen befejeződött.\n"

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
