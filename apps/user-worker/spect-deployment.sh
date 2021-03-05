#!/bin/bash
echo "Spect deployment"
echo "Docker down"
docker-compose down
DOCKER_PROJECTS=("spect-user-worker" "spect-backend")
for PROJECT in ${DOCKER_PROJECTS[@]}; do
    echo "Pulling ${PROJECT}..."
    rm -r $PROJECT
    git clone "https://ehog90@bitbucket.org/ehog90/${PROJECT}.git"
done
for PROJECT in ${DOCKER_PROJECTS[@]}; do
    docker-compose build $PROJECT
done
docker-compose up -d
echo "Docker services are up"