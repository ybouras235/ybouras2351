#!/usr/bin/env bash
# Sauvegarde de la base PostgreSQL de production (format personnalisé pg_dump, compressé).
#   infra/backup.sh /chemin/des/sauvegardes [--env-file .env.production]
# À planifier chaque nuit (cron ou timer systemd) et à copier hors du serveur (autre région,
# stockage chiffré). Conserve 14 sauvegardes quotidiennes par défaut (RETENTION_DAYS).
set -euo pipefail

DEST="${1:?Usage : $0 <dossier> [--env-file fichier]}"
ENV_FILE="${3:-.env.production}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
COMPOSE=(docker compose -f "$(dirname "$0")/../compose.prod.yml" --env-file "$ENV_FILE")

mkdir -p "$DEST"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$DEST/financepilot-$STAMP.dump"

# pg_dump s'exécute dans le conteneur de la base : aucun mot de passe ne transite par l'hôte.
"${COMPOSE[@]}" exec -T postgres sh -c 'pg_dump --format=custom --no-owner -U "$POSTGRES_USER" "$POSTGRES_DB"' > "$FILE.partial"
mv "$FILE.partial" "$FILE"

# Contrôle d'intégrité : l'archive doit être lisible par pg_restore.
"${COMPOSE[@]}" exec -T postgres pg_restore --list < "$FILE" > /dev/null
sha256sum "$FILE" > "$FILE.sha256"
echo "Sauvegarde écrite : $FILE ($(du -h "$FILE" | cut -f1))"

# Rotation : suppression des sauvegardes plus anciennes que la durée de conservation.
find "$DEST" -name 'financepilot-*.dump*' -type f -mtime "+$RETENTION_DAYS" -print -delete
