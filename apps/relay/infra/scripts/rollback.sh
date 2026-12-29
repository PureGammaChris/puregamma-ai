#!/bin/sh
# usage: rollback.sh <previous-image-tag>
set -e
docker compose -f infra/docker-compose.yml pull relay || true
echo "roll back relay to $1 and health-check /health"
