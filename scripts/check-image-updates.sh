#!/usr/bin/env bash
# Lists newer tags for the Docker images the repo uses, like npm-check-updates does for npm packages.
# Reads the image: lines of compose.yaml and the FROM lines and ARG *IMAGE*= defaults of the Dockerfiles.
#
#   scripts/check-image-updates.sh     (or: mise run outdated-images)
#
# A tag counts as a candidate only if it has the same shape as the current one: same prefix ("v"), same number of
# version parts, same suffix (e.g. -alpine3.24); the numbers in the suffix may differ, so 8.10.3-alpine3.23 also
# finds 8.10.4-alpine3.24. "minor" is the newest candidate with the same major version, "latest" the newest overall.
# Needs regctl (in mise.toml). It uses the Docker credentials (~/.docker/config.json); if a registry answers
# 429, log in to it (`regctl registry login <host>`) or try again later.
set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT" || exit 1

if command -v regctl >/dev/null; then
    regctl() { command regctl "$@"; }
else
    regctl() { mise exec -- regctl "$@"; }
fi

# "<ref>\t<file>:<line>" for every image reference; stage names (FROM build), scratch and ${VAR} refs are skipped.
references() {
    # shellcheck disable=SC2046
    awk -v OFS='\t' '
        FNR == 1 { delete stages }
        FILENAME ~ /compose\.ya?ml$/ && $1 == "image:" { gsub(/["\x27]/, "", $2); print $2, FILENAME ":" FNR; next }
        toupper($1) == "FROM" {
            for (i = 2; i <= NF; i++) if ($i !~ /^--/) { ref = $i; break }
            if (toupper($(NF - 1)) == "AS") stages[$NF] = 1
            if (!(ref in stages) && ref != "scratch" && ref !~ /\$/) print ref, FILENAME ":" FNR
        }
        toupper($1) == "ARG" && $2 ~ /^[A-Za-z_]*IMAGE[A-Za-z_]*=./ { sub(/^[^=]*=/, "", $2); gsub(/["\x27]/, "", $2); print $2, FILENAME ":" FNR }
    ' compose.yaml $(git ls-files '*Dockerfile' '*.Dockerfile')
}

# Newest of the given tags (stdin) in version order.
newest() { sort -V | tail -n 1; }

refs="$(references)"
updates=0
printf '%-48s %-28s %-28s %-28s %s\n' IMAGE CURRENT MINOR LATEST 'USED IN'

while IFS= read -r ref; do
    used_in="$(awk -F'\t' -v r="$ref" '$1 == r { print $2 }' <<<"$refs" | paste -sd ' ' -)"

    if [[ "$ref" == *@* ]]; then
        printf '%-48s %s\n' "${ref%@*}" "pinned to a digest, skipped ($used_in)"
        continue
    fi
    # The tag is after the last ':', unless that ':' belongs to a registry port (then there is a '/' after it).
    repo="$ref" tag=latest
    if [[ "${ref##*/}" == *:* ]]; then repo="${ref%:*}" tag="${ref##*:}"; fi

    if [[ ! "$tag" =~ [0-9] ]]; then
        printf '%-48s %-28s %s\n' "$repo" "$tag" "no version in the tag, pin it ($used_in)"
        updates=$((updates + 1))
        continue
    fi

    if ! tags="$(regctl tag ls "$repo" 2>&1)"; then
        printf '%-48s %-28s %s\n' "$repo" "$tag" "tag list failed: ${tags##*$'\n'}"
        continue
    fi

    shape="$(sed -E 's/[.+]/\\&/g; s/[0-9]+/[0-9]+/g' <<<"$tag")"
    candidates="$(grep -E "^${shape}\$" <<<"$tags")"
    prefix="${tag%%[0-9]*}"
    major="${tag#"$prefix"}" major="${major%%[^0-9]*}"

    latest="$(printf '%s\n%s\n' "$candidates" "$tag" | newest)"
    minor="$(printf '%s\n%s\n' "$(grep -E "^${prefix}${major}([^0-9]|\$)" <<<"$candidates")" "$tag" | newest)"

    [[ "$minor" == "$tag" ]] && minor="-"
    [[ "$latest" == "$tag" ]] && latest="-"
    [[ "$latest" == "$minor" ]] && latest="-"
    if [[ "$minor" == "-" && "$latest" == "-" ]]; then
        continue
    fi
    updates=$((updates + 1))
    printf '%-48s %-28s %-28s %-28s %s\n' "$repo" "$tag" "$minor" "$latest" "$used_in"
done < <(cut -f1 <<<"$refs" | sort -u)

if [[ $updates -eq 0 ]]; then
    echo "All images are up to date."
fi
