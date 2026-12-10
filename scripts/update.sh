#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# update.sh — Activa en el servidor una versión YA subida (no compila nada)
#
# Lo llama scripts/desplegar.sh desde local. A mano sirve para volver atrás:
#   cd /root/fundacion && bash scripts/update.sh <tag>
# El tag es el commit corto de una imagen fundacion-backend/-frontend cargada
# (ver `docker images fundacion-backend`).
# ─────────────────────────────────────────────────────────────────────────────
set -e

TAG="${1:?Uso: bash scripts/update.sh <tag>}"

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_DIR"

for r in fundacion-backend fundacion-frontend; do
  docker image inspect "$r:$TAG" >/dev/null 2>&1 || { echo "No existe la imagen $r:$TAG" >&2; exit 1; }
done

# APP_TAG en el .env sin tocar el resto de variables (secretos)
touch .env
sed -i '/^APP_TAG=/d' .env
echo "APP_TAG=$TAG" >> .env

# --no-build: nunca compilar aquí. No se borra la red fundacion_default:
# el Caddy compartido está conectado a ella.
docker compose up -d --no-build --remove-orphans

echo "Activado $TAG"
docker compose ps
