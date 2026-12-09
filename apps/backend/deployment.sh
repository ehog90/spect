#!/bin/bash

# Webhook kompatibilitás (ha nincs terminál, ne dobjon hibát az animáció)
export TERM=${TERM:-xterm}

# A git mappák a script mappájához képest egy szinttel feljebb vannak
SCRIPT_DIR="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"
GIT_ROOT="${SCRIPT_DIR}/.."
cd "$GIT_ROOT" || exit 1

# A docker-compose.yaml a spect-backend repóban van (a script mellett), nem a GIT_ROOT-ban: ha ott nincs, azt használjuk.
# A build contextek (../spect-ui stb.) a compose fájl mappájához képest oldódnak fel, így ez ugyanúgy működik.
if [ -z "$COMPOSE_FILE" ] && [ ! -f docker-compose.yml ] && [ ! -f docker-compose.yaml ] && [ ! -f compose.yaml ] && [ ! -f compose.yml ]; then
    export COMPOSE_FILE="${SCRIPT_DIR}/docker-compose.yaml"
fi

# --- TELEGRAM ÉRTESÍTŐ FÜGGVÉNYEK ---
TELEGRAM_BOT_TOKEN="***REMOVED***"
TELEGRAM_CHAT_ID="5767270310"

send_telegram() {
    local MESSAGE=$1
    curl -s -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
        -d chat_id="${TELEGRAM_CHAT_ID}" \
        --data-urlencode text="${MESSAGE}" > /dev/null
}

send_telegram_file() {
    local FILE_PATH=$1
    local CAPTION=$2
    curl -s -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendDocument" \
        -F chat_id="${TELEGRAM_CHAT_ID}" \
        -F document=@"${FILE_PATH}" \
        -F caption="${CAPTION}" > /dev/null
}

# Kapcsolók feldolgozása (--force)
FORCE_MODE=0
for arg in "$@"; do
    if [ "$arg" == "--force" ] || [ "$arg" == "-f" ]; then
        FORCE_MODE=1
    fi
done

trap 'tput cnorm 2>/dev/null; printf "\n❌ Folyamat megszakítva!\n"; rm -f "$CHANGED_FILE" "$LOG_FILE" "$DONE_FILE" "$BUILD_LOG"; exit 1' INT TERM

# A repók a GitHubon vannak (a régi Bitbucket cím 403-at ad). Alapból SSH; HTTPS-hez: GIT_BASE_URL=https://github.com/ehog90
# (token a git credential helperben, vagy GIT_BASE_URL=https://<token>@github.com/ehog90).
GIT_BASE_URL="${GIT_BASE_URL:-git@github.com:ehog90}"
# Webhookból nincs terminál: a git/ssh ne kérjen jelszót vagy megerősítést, hanem hibázzon.
export GIT_TERMINAL_PROMPT=0
export GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new}"

GIT_PROJECTS=("spect-user-worker" "spect-comment-broker" "spect-backend" "spect-ui" "spect-comment-stream")
TOTAL_PROJECTS=${#GIT_PROJECTS[@]}

declare -A PROJECT_EMOJIS=(
    ["spect-user-worker"]="👷"
    ["spect-comment-broker"]="📨"
    ["spect-backend"]="⚙️"
    ["spect-ui"]="🎨"
    ["spect-comment-stream"]="🌊"
)

CHANGED_FILE=$(mktemp)
LOG_FILE=$(mktemp)
DONE_FILE=$(mktemp)
BUILD_LOG=$(mktemp --suffix=.log)

# --- START ÉRTESÍTÉS KÜLDÉSE ---
LAST_COMMITS_INFO=""
for PROJECT in "${GIT_PROJECTS[@]}"; do
    INFO=$(git -C "$GIT_ROOT/$PROJECT" log -1 --format='%h - %s%n👤 %an, %ar' 2>/dev/null)
    LAST_COMMITS_INFO+="${PROJECT_EMOJIS[$PROJECT]:-📦} ${PROJECT}"$'\n'"${INFO:-nincs klónozva}"$'\n\n'
done
send_telegram "⏳ SPECT Deployment elindult a szerveren...

📝 Utolsó commitok:
${LAST_COMMITS_INFO}"

if [ $FORCE_MODE -eq 1 ]; then
    echo "⚠️  FORCE mód aktív."
fi
echo "📦 Forráskódok szinkronizálása párhuzamosan folyamatban..."

# Projektek szinkronizálása a háttérben
for PROJECT in "${GIT_PROJECTS[@]}"; do
    (
        if [ -d "$PROJECT" ]; then
            cd "$PROJECT" || exit
            LOCAL_COMMIT=$(git rev-parse HEAD 2>/dev/null)
            # A meglévő klónok a régi (Bitbucket) címet is használhatják: mindig a jelenlegire állítjuk
            git remote set-url origin "${GIT_BASE_URL}/${PROJECT}.git" 2>/dev/null
            
            git pull --progress 2>&1 | tr '\r' '\n' | while IFS= read -r line; do
                [ -n "$line" ] && echo "[$PROJECT] $line" >> "$LOG_FILE"
            done
            
            REMOTE_COMMIT=$(git rev-parse HEAD 2>/dev/null)
            if [ "$LOCAL_COMMIT" != "$REMOTE_COMMIT" ]; then
                echo "$PROJECT" >> "$CHANGED_FILE"
            fi
        else
            git clone --progress "${GIT_BASE_URL}/${PROJECT}.git" 2>&1 | tr '\r' '\n' | while IFS= read -r line; do
                [ -n "$line" ] && echo "[$PROJECT] $line" >> "$LOG_FILE"
            done
            echo "$PROJECT" >> "$CHANGED_FILE"
        fi
        echo "1" >> "$DONE_FILE"
    ) &
done

# Git animáció
DONE=0
SPINNER=("⠋" "⠙" "⠹" "⠸" "⠼" "⠴" "⠦" "⠧" "⠇" "⠏")
SPINNER_IDX=0
tput civis 2>/dev/null

COLS=$(tput cols 2>/dev/null || echo 80)
MAX_TEXT_LEN=$((COLS - 35))
[ $MAX_TEXT_LEN -lt 20 ] && MAX_TEXT_LEN=20

while [ $DONE -lt $TOTAL_PROJECTS ]; do
    DONE=$(wc -l < "$DONE_FILE" 2>/dev/null || echo 0)
    LAST_LINE=$(tail -n 1 "$LOG_FILE" 2>/dev/null)
    TRUNCATED_LINE="${LAST_LINE:0:$MAX_TEXT_LEN}"
    
    BAR=""
    for ((i=1; i<=TOTAL_PROJECTS; i++)); do
        if [ $i -le $DONE ]; then BAR="${BAR}█"; else BAR="${BAR}░"; fi
    done

    printf "\r\033[K%s [%s] %d/%d %s" "${SPINNER[$SPINNER_IDX]}" "$BAR" "$DONE" "$TOTAL_PROJECTS" "$TRUNCATED_LINE"
    SPINNER_IDX=$(( (SPINNER_IDX + 1) % 10 ))
    sleep 0.1
done

tput cnorm 2>/dev/null
printf "\r\033[K✅ Git szinkronizáció befejeződött!\n"

# Megváltozott mappák leképzése Docker service-ekre
CHANGED_REPOS=()
if [ $FORCE_MODE -eq 1 ]; then
    CHANGED_REPOS=("${GIT_PROJECTS[@]}")
elif [ -s "$CHANGED_FILE" ]; then
    mapfile -t CHANGED_REPOS < "$CHANGED_FILE"
fi

CHANGED_SERVICES=()
for REPO in "${CHANGED_REPOS[@]}"; do
    if [ "$REPO" == "spect-backend" ]; then
        CHANGED_SERVICES+=("spect-comment-processor" "spect-media-converter" "spect-api" 'spect-comment-reactor' 'spect-container-monitor' 'spect-mcp' 'spect-chat')
    else
        CHANGED_SERVICES+=("$REPO")
    fi
done

# Ha nincs változás
if [ ${#CHANGED_SERVICES[@]} -eq 0 ]; then
    echo "✅ Nincs új kód, a deployment befejeződött."
    send_telegram "💤 SPECT Deployment: Nincs új commit egyetlen projektben sem. Minden naprakész."
    rm -f "$CHANGED_FILE" "$LOG_FILE" "$DONE_FILE" "$BUILD_LOG"
    exit 0
fi

echo "🏗️ Érintett service-ek új image-einek buildelése..."
docker compose --progress=plain build "${CHANGED_SERVICES[@]}" > "$BUILD_LOG" 2>&1 &
BUILD_PID=$!

tput civis 2>/dev/null
while kill -0 $BUILD_PID 2>/dev/null; do
    LAST_LINE=$(tail -n 1 "$BUILD_LOG" 2>/dev/null | tr '\r' '\n' | tail -n 1)
    TRUNCATED_LINE="${LAST_LINE:0:$MAX_TEXT_LEN}"
    printf "\r\033[K%s [Docker Build] %s" "${SPINNER[$SPINNER_IDX]}" "$TRUNCATED_LINE"
    SPINNER_IDX=$(( (SPINNER_IDX + 1) % 10 ))
    sleep 0.1
done

wait $BUILD_PID
BUILD_STATUS=$?
tput cnorm 2>/dev/null

# Hiba esetén naplófájl küldése Telegramon
if [ $BUILD_STATUS -ne 0 ]; then
    printf "\n\033[K❌ Hiba a build folyamat során!\n"
    
    # Feliratkozás és a teljes logfájl elküldése
    send_telegram_file "$BUILD_LOG" "❌ SPECT Build HIBA! A futó rendszer érintetlen maradt. Részletes build napló csatolva:"
    
    rm -f "$CHANGED_FILE" "$LOG_FILE" "$DONE_FILE" "$BUILD_LOG"
    exit 1
fi

printf "\r\033[K✅ Build sikeresen befejeződött.\n"

echo "🛑 Érintett service-ek leállítása..."
for SERVICE in "${CHANGED_SERVICES[@]}"; do
    while true; do
        if docker compose stop "$SERVICE" > /dev/null 2>&1; then
            break
        else
            sleep 3
        fi
    done
done

echo "🟢 Érintett Docker szervizek elindítása..."
docker compose up -d

echo "✅ Deployment sikeresen befejeződött!"
SERVICES_LIST=""
for SERVICE in "${CHANGED_SERVICES[@]}"; do
    SERVICES_LIST+="• ${SERVICE}"$'\n'
done
send_telegram "✅ SPECT Deployment SIKERES! 🚀

Frissített és újraindított szolgáltatások:
${SERVICES_LIST}"

rm -f "$CHANGED_FILE" "$LOG_FILE" "$DONE_FILE" "$BUILD_LOG"
