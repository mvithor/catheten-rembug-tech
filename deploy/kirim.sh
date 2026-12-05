#!/usr/bin/env bash
# Build di laptop, kirim rilis baru ke server, muat ulang pm2.
# Pakai:     DEPLOY_HOST=pengguna@server deploy/kirim.sh
# Kembali:   DEPLOY_HOST=pengguna@server deploy/kirim.sh kembali
# Alamat server sengaja tidak disimpan di repo.
set -euo pipefail
: "${DEPLOY_HOST:?isi DEPLOY_HOST, misalnya pengguna@server}"
cd "$(dirname "$0")/.."

# Dijalankan di server: arahkan "current" ke rilis terpilih lalu (mulai ulang) pm2.
aktifkan() {
  ssh -o BatchMode=yes "$DEPLOY_HOST" "bash -s -- $1" <<'REMOTE'
set -euo pipefail
apps="$HOME/apps"
ln -sfn "$apps/releases/$1" "$apps/current"
if pm2 describe catheten >/dev/null 2>&1; then
  pm2 reload catheten >/dev/null
else
  HOSTNAME=127.0.0.1 PORT=3000 NODE_ENV=production TZ=Asia/Jakarta \
    pm2 start "$apps/current/server.js" --name catheten \
    --node-args="--env-file=$apps/catheten.env" >/dev/null
  pm2 save >/dev/null
fi
for _ in $(seq 1 20); do
  if curl -fsS -m 8 http://127.0.0.1:3000/api/sehat; then echo; exit 0; fi
  sleep 1
done
echo "sehat gagal setelah rilis $1" >&2
exit 1
REMOTE
}

if [[ "${1:-}" == "kembali" ]]; then
  sebelumnya=$(ssh -o BatchMode=yes "$DEPLOY_HOST" \
    'cd ~/apps/releases && aktif=$(basename "$(readlink ~/apps/current)") && ls -1 | sort | awk -v a="$aktif" "\$0 < a" | tail -1' | tail -1)
  [[ -n "$sebelumnya" ]] || { echo "tidak ada rilis sebelumnya" >&2; exit 1; }
  aktifkan "$sebelumnya"
  echo "aktif: $sebelumnya"
  exit 0
fi

rilis="$(date +%m%d-%H%M%S)-$(git rev-parse --short HEAD)"
npm run build

ssh -o BatchMode=yes "$DEPLOY_HOST" "mkdir -p ~/apps/releases/$rilis"
kirim() { rsync -az --exclude '.env*' "$1" "$DEPLOY_HOST:apps/releases/$rilis/$2"; }
kirim .next/standalone/ ""
kirim .next/static/ ".next/static/"
kirim public/ "public/"

aktifkan "$rilis"
# Simpan tiga rilis terbaru saja.
ssh -o BatchMode=yes "$DEPLOY_HOST" 'cd ~/apps/releases && ls -1 | sort | head -n -3 | xargs -r rm -rf --'
echo "aktif: $rilis"
