#!/usr/bin/env bash
# Test de fumée d'un déploiement : à lancer après chaque mise en production.
#   infra/smoke-test.sh https://app.example.ma
# Vérifie : en-têtes de sécurité, santé de l'API et de ses dépendances, métriques non exposées,
# relais /api du frontend, refus des requêtes sans session. N'écrit aucune donnée.
set -euo pipefail

BASE_URL="${1:?Usage : $0 https://domaine [--insecure]}"
CURL=(curl --silent --show-error --max-time 15)
if [[ "${2:-}" == "--insecure" ]]; then CURL+=(--insecure); fi

fail() {
  echo "ÉCHEC : $*" >&2
  exit 1
}

headers=$("${CURL[@]}" --dump-header - --output /dev/null "$BASE_URL/fr/login")
grep -qi '^content-security-policy:' <<<"$headers" || fail "en-tête Content-Security-Policy absent"
grep -qi '^strict-transport-security:' <<<"$headers" || fail "en-tête Strict-Transport-Security absent"
grep -qi '^x-frame-options: DENY' <<<"$headers" || fail "en-tête X-Frame-Options absent"
echo "ok  en-têtes de sécurité du frontend"

health=$("${CURL[@]}" "$BASE_URL/api/v1/health")
grep -q '"status":"ok"' <<<"$health" || fail "santé de l'API : $health"
grep -q '"database":"up"' <<<"$health" || fail "base de données indisponible : $health"
grep -q '"redis":"up"' <<<"$health" || fail "Redis indisponible : $health"
echo "ok  API, PostgreSQL et Redis"

status=$("${CURL[@]}" --output /dev/null --write-out '%{http_code}' "$BASE_URL/api/v1/metrics")
[[ "$status" == "404" ]] || fail "les métriques sont exposées publiquement (HTTP $status)"
echo "ok  métriques non exposées"

status=$("${CURL[@]}" --output /dev/null --write-out '%{http_code}' "$BASE_URL/api/v1/auth/me")
[[ "$status" == "401" ]] || fail "/auth/me sans session devrait répondre 401 (HTTP $status)"
echo "ok  accès refusé sans session"

status=$("${CURL[@]}" --output /dev/null --write-out '%{http_code}' "$BASE_URL/api/docs")
[[ "$status" == "404" ]] || echo "avertissement : la documentation OpenAPI est publique (HTTP $status)"

echo "Test de fumée réussi : $BASE_URL"
