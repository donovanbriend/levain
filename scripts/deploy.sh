#!/usr/bin/env bash
# Déploie Levain sur un hôte Docker joignable par `pct` (Proxmox) : tests → archive des
# fichiers suivis par git → push → docker compose up --build → attente de /healthz.
# Réglages locaux (non commités) dans scripts/deploy.env : CT, DEST, URL.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/deploy.env
: "${CT:?}" "${DEST:?}" "${URL:?}"

if [[ "${FORCE:-}" != 1 ]]; then
  [[ "$(git branch --show-current)" == main ]] || { echo "✗ pas sur main (FORCE=1 pour forcer)"; exit 1; }
  [[ -z "$(git status --porcelain)" ]] || { echo "✗ arbre de travail modifié (FORCE=1 pour forcer)"; exit 1; }
fi

(cd api && npx vitest run > /tmp/levain-tests.log 2>&1) || { tail -30 /tmp/levain-tests.log; echo "✗ tests en échec : déploiement annulé"; exit 1; }
echo "✓ $(grep -oE 'Tests +[0-9]+ passed' /tmp/levain-tests.log)"

TGZ=/tmp/levain-deploy.tgz
git ls-files -z | tar czf "$TGZ" --null -T -
pct exec "$CT" -- mkdir -p "$DEST"
pct push "$CT" "$TGZ" "$TGZ"
pct exec "$CT" -- bash -c "cd $DEST && find . -mindepth 1 -maxdepth 1 ! -name deploy -exec rm -rf {} + && tar xzf $TGZ && rm $TGZ \
  && cd deploy && docker compose --env-file .env up -d --build 2>&1 | tail -3 && docker image prune -f >/dev/null && docker builder prune -af >/dev/null"
rm -f "$TGZ"

for _ in $(seq 1 45); do
  if curl -fsS "$URL/healthz" >/dev/null 2>&1; then echo "✓ Levain en ligne : $URL ($(git rev-parse --short HEAD))"; exit 0; fi
  sleep 2
done
echo "✗ /healthz ne répond pas"; pct exec "$CT" -- docker logs --tail 40 levain; exit 1
