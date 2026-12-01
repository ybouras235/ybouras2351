#!/usr/bin/env bash
# Restauration d'une sauvegarde produite par infra/backup.sh. DESTRUCTIF : remplace la base.
#   infra/restore.sh /chemin/financepilot-AAAAMMJJTHHMMSSZ.dump [--env-file .env.production]
# Procédure complète (arrêt des écritures, vérifications) : docs/deploiement.md.
set -euo pipefail

FILE="${1:?Usage : $0 <fichier.dump> [--env-file fichier]}"
ENV_FILE="${3:-.env.production}"
COMPOSE=(docker compose -f "$(dirname "$0")/../compose.prod.yml" --env-file "$ENV_FILE")

[[ -f "$FILE" ]] || { echo "Fichier introuvable : $FILE" >&2; exit 1; }
if [[ -f "$FILE.sha256" ]]; then sha256sum --check --quiet "$FILE.sha256"; fi

if [[ "${CONFIRM:-}" != "oui" ]]; then
  echo "Cette opération remplace toutes les données. Relancer avec CONFIRM=oui pour confirmer." >&2
  exit 1
fi

# 1. Plus aucune écriture pendant la restauration.
"${COMPOSE[@]}" stop api worker web
# 2. Restauration dans la base existante (objets supprimés puis recréés), en une transaction.
"${COMPOSE[@]}" exec -T postgres sh -c 'pg_restore --clean --if-exists --no-owner --single-transaction -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$FILE"
# 3. Migrations éventuellement plus récentes que la sauvegarde, puis redémarrage.
"${COMPOSE[@]}" run --rm migrate
"${COMPOSE[@]}" up -d api worker web
echo "Restauration terminée depuis $FILE. Lancer infra/smoke-test.sh pour vérifier."
