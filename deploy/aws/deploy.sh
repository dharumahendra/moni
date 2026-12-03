#!/usr/bin/env bash
# Deploy / update MONI di EC2. Idempotent: dipakai untuk deploy pertama maupun setiap update.
#   ./deploy/aws/deploy.sh            # tarik main terbaru lalu deploy
#   SKIP_PULL=1 ./deploy/aws/deploy.sh  # deploy kode yang sudah ada di disk
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
AWS_DIR="$ROOT/deploy/aws"
COMPOSE=(docker compose -f "$AWS_DIR/docker-compose.yml" --env-file "$AWS_DIR/.env")
cd "$ROOT"

[ -f "$AWS_DIR/.env" ] || { echo "deploy/aws/.env belum ada. Salin dari .env.example lalu isi."; exit 1; }

if [ -z "${SKIP_PULL:-}" ]; then
  git pull --ff-only
fi

# CA bundle resmi Amazon RDS untuk verifikasi SSL koneksi pg (lihat backend/src/db.js).
mkdir -p "$AWS_DIR/certs"
if [ ! -s "$AWS_DIR/certs/rds-global-bundle.pem" ]; then
  curl -fsSL https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o "$AWS_DIR/certs/rds-global-bundle.pem"
fi

export GIT_COMMIT_SHA="$(git rev-parse HEAD)"
echo "Deploy commit ${GIT_COMMIT_SHA:0:7}"

"${COMPOSE[@]}" build
"${COMPOSE[@]}" up -d --remove-orphans
# Caddyfile di-bind-mount sebagai file: git pull/checkout menggantinya dengan file baru, tapi container
# Caddy yang sudah jalan tetap memegang file lama (dan compose tidak membuat ulang Caddy kalau hanya
# isi Caddyfile yang berubah). Buat ulang Caddy supaya routing terbaru selalu dipakai. Sertifikat
# aman di volume caddy-data; jeda hanya ±1 detik.
"${COMPOSE[@]}" up -d --force-recreate --no-deps caddy

echo "Menunggu backend siap..."
for _ in $(seq 1 40); do
  if "${COMPOSE[@]}" exec -T backend wget -q -O - http://127.0.0.1:3000/api/v1/health/ready 2>/dev/null; then
    echo
    echo "Backend siap. Image lama dibersihkan."
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 5
done

echo "Backend tidak siap dalam 200 detik. Log terakhir:"
"${COMPOSE[@]}" logs --tail 60 backend
exit 1
