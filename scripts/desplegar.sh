#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# desplegar.sh — Despliegue a producción SIN compilar en el servidor
#
# Construye las imágenes arm64 en esta máquina (docker buildx), las sube al VPS
# por ssh (docker save | gzip | ssh docker load) y arranca con docker compose.
# Por qué: el Hetzner es compartido y con 4 GB; un `next build` allí ha llegado
# a despertar al OOM killer contra los contenedores de otros proyectos.
#
# Uso (Git Bash, raíz del repo, en master ya subido a origin):
#   bash scripts/desplegar.sh
# Volver a la versión anterior (en el servidor):
#   cd /root/fundacion && bash scripts/update.sh <tag-anterior>
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

HOST="maraya"
REMOTE_DIR="/root/fundacion"
URL="https://fundacionluzdebenin.org"

cd "$(dirname "$0")/.."

# 1. Lo que se despliega es exactamente lo que hay en origin/master
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Hay cambios sin commitear: commitea o descarta antes de desplegar." >&2
  exit 1
fi
if [ "$(git rev-parse --abbrev-ref HEAD)" != "master" ]; then
  echo "No estás en master." >&2
  exit 1
fi
git fetch -q origin master
if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/master)" ]; then
  echo "master local y origin/master no coinciden: haz push (o pull) primero." >&2
  exit 1
fi

SHA=$(git rev-parse --short HEAD)
echo "Desplegando $SHA"

# 2. Build arm64 en local (Next y Vite nativos; el resto con QEMU)
docker buildx build --platform linux/arm64 \
  --build-arg GIT_COMMIT="$SHA" \
  -t "fundacion-backend:$SHA" --load ./backend
docker buildx build --platform linux/arm64 \
  --build-arg NEXT_PUBLIC_API_URL="$URL" \
  -t "fundacion-frontend:$SHA" --load ./frontend

# 3. Subir las imágenes (docker load lee stdin: esta orden ssh va sola)
echo "Subiendo imágenes..."
docker save "fundacion-backend:$SHA" "fundacion-frontend:$SHA" | gzip | ssh "$HOST" 'gunzip | docker load'

# 4. Compose actualizado (el servidor ya no hace git pull)
scp -q docker-compose.yml "$HOST:$REMOTE_DIR/docker-compose.yml"
scp -q scripts/update.sh "$HOST:$REMOTE_DIR/scripts/update.sh"

# 5. Activar: APP_TAG en el .env (sin tocar los secretos) y levantar sin build
# La anterior es la que CORRE ahora (no la del .env, que puede ser de un
# despliegue fallido): es la imagen de vuelta atrás que hay que conservar.
IMG_ACTUAL=$(ssh "$HOST" "docker inspect -f '{{.Config.Image}}' fundacion-backend-1" </dev/null || true)
# Sin ":" (imagen sin etiqueta explícita, p. ej. "fundacion-backend") es :latest
case "$IMG_ACTUAL" in
  *:*) ANTERIOR=${IMG_ACTUAL##*:} ;;
  *)   ANTERIOR=latest ;;
esac
ssh "$HOST" "cd $REMOTE_DIR && bash scripts/update.sh $SHA" </dev/null

# 6. Comprobar que corre el commit nuevo, no solo que el deploy salió
echo "Esperando a que $URL/api/health devuelva $SHA (máx. 90 s)..."
for _ in $(seq 1 45); do
  if curl -s --max-time 5 "$URL/api/health" | grep -q "\"commit\":\"$SHA\""; then
    CODE=$(curl -s --max-time 10 -o /dev/null -w '%{http_code}' "$URL/es/")
    if [ "$CODE" = "200" ]; then
      echo "OK: backend y frontend sirven $SHA (anterior: $ANTERIOR)"
      # Limpieza: solo imágenes fundacion-*, salvo la actual y la anterior.
      # Si se redespliega el mismo commit no se borra nada (no habría vuelta atrás).
      if [ "$ANTERIOR" != "$SHA" ]; then
        ssh "$HOST" "for r in fundacion-backend fundacion-frontend; do docker images \$r --format '{{.Tag}}' | grep -v -e '^$SHA\$' -e '^$ANTERIOR\$' | xargs -r -I{} docker rmi \$r:{}; done" </dev/null || true
      fi
      exit 0
    fi
  fi
  sleep 2
done

echo "ERROR: $URL no sirve $SHA tras 90 s. Vuelta atrás:" >&2
echo "  ssh $HOST 'cd $REMOTE_DIR && bash scripts/update.sh $ANTERIOR'" >&2
exit 1
