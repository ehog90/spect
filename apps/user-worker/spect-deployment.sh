#!/bin/bash
echo "Spect deployment"
PROJECTS=("spect-user-worker" "spect-backend")
for PROJECT in ${PROJECTS[@]}; do
    echo "Pulling ${PROJECT}..."
    rm -r $PROJECT
    git clone "https://ehog90@bitbucket.org/ehog90/${PROJECT}.git"
    echo "Building ${PROJECT}..."
    docker compose build $PROJECT
done