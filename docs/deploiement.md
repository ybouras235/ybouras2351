# Déploiement en production

Ce guide décrit le déploiement de FinancePilot sur **un serveur Linux** avec Docker Compose.
Toute la procédure (construction, démarrage, test de fumée, sauvegarde, corruption volontaire puis restauration) a été exécutée de bout en bout pendant le Sprint 9. La CI rejoue la construction et le test de fumée à chaque push (job `images`).

> **Décision ouverte D3 : hébergeur et région.** Aucun environnement réel n'est déployé tant que l'hébergeur n'est pas choisi (voir [§ Hébergement et loi 09-08](#hébergement-et-loi-09-08)). L'infrastructure est volontairement portable : elle tourne sur n'importe quel serveur avec Docker.

## Architecture déployée

```
Internet ──HTTPS──▶ caddy (certificat automatique, en-têtes, limite 6 Mo)
                      │
                      ▼
                     web (Next.js, relais /api même origine)
                      │ réseau interne
                      ▼
                     api (NestJS, Chromium pour les PDF) ──▶ postgres 16
                     worker (BullMQ : emails, tâches)     ──▶ redis 7 (mot de passe)
                     migrate (one-shot : prisma migrate deploy)
```

- Seul **Caddy** publie des ports (80 et 443). PostgreSQL, Redis, l'API et les métriques ne sont jamais exposés.
- L'API, le worker et les migrations utilisent **la même image** (`api`), avec des commandes différentes.
- Les conteneurs applicatifs tournent sous l'utilisateur non privilégié `node`, avec `tini` comme PID 1 et un `HEALTHCHECK`.

| Image              | Taille | Contenu principal                                                                              |
| ------------------ | ------ | ---------------------------------------------------------------------------------------------- |
| `financepilot-api` | 1,9 Go | Node 22, dépendances de production (420 Mo), Chromium (350 Mo), polices DejaVu et Noto (arabe) |
| `financepilot-web` | 420 Mo | Next.js en mode `standalone`                                                                   |

La taille de l'image API vient de Chromium (ADR [0009](adr/0009-pdf-chromium.md)). Si elle devient gênante, le rendu PDF pourra être déplacé dans un service séparé sans changer l'API publique.

## Prérequis

- Serveur Linux 64 bits, 2 vCPU et 4 Go de RAM minimum (Chromium consomme de la mémoire pendant la génération d'un PDF), 20 Go de disque.
- Docker Engine 24+ avec le plugin Compose v2.
- Un nom de domaine dont l'enregistrement DNS `A`/`AAAA` pointe vers le serveur ; ports 80 et 443 ouverts (Let's Encrypt).
- Un compte SMTP (confirmation d'adresse, invitations, mot de passe oublié).

## Secrets et variables

Copier `.env.production.example` en `.env.production` **sur le serveur uniquement** (jamais dans Git), droits `600` :

```bash
cp .env.production.example .env.production && chmod 600 .env.production
openssl rand -base64 48   # une fois par secret : POSTGRES_PASSWORD, REDIS_PASSWORD, SESSION_SECRET, METRICS_TOKEN
```

| Variable                                              | Rôle                                                                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `DOMAIN`                                              | Domaine public ; fixe aussi `WEB_ORIGIN` (contrôle d'origine CSRF) et le certificat                    |
| `POSTGRES_USER` / `POSTGRES_DB` / `POSTGRES_PASSWORD` | Base de données                                                                                        |
| `REDIS_PASSWORD`                                      | Redis protégé par mot de passe même sur le réseau interne                                              |
| `SESSION_SECRET`                                      | Signature des sessions (32 caractères minimum). Le changer déconnecte tout le monde                    |
| `SMTP_*`                                              | Envoi des emails                                                                                       |
| `METRICS_TOKEN`                                       | Facultatif. Active `/api/v1/metrics` (sinon 404)                                                       |
| `ORG_DELETION_GRACE_DAYS`                             | Facultatif (30 par défaut). Délai entre la demande de suppression d'une organisation et son effacement |
| `FP_API_IMAGE` / `FP_WEB_IMAGE`                       | Facultatif. Images d'un registre (ex. `registry.example.ma/financepilot-api:1.0.0`)                    |

`compose.prod.yml` refuse de démarrer si une variable obligatoire manque. La documentation OpenAPI est **désactivée en production** ; `API_DOCS_ENABLED=true` la réactive explicitement.

## Premier déploiement

```bash
git clone <dépôt> financepilot && cd financepilot
# (créer .env.production comme ci-dessus)
docker build --target api -t financepilot-api:local .
docker build --target web -t financepilot-web:local .
docker compose -f compose.prod.yml --env-file .env.production up -d --wait
infra/smoke-test.sh https://$DOMAIN
```

`up --wait` attend que chaque service soit sain ; le service `migrate` applique les migrations Prisma avant le démarrage de l'API et du worker.

**Construire derrière un proxy d'entreprise** (certificat racine interne) : le `Dockerfile` accepte un secret BuildKit facultatif qui n'est jamais copié dans l'image :

```bash
docker build --network host --secret id=build_ca,src=/chemin/ca.crt \
  --build-arg HTTPS_PROXY=$HTTPS_PROXY --target api -t financepilot-api:local .
```

En pratique, il est préférable de construire les images **dans la CI** et de les pousser vers un registre privé, puis de renseigner `FP_API_IMAGE`/`FP_WEB_IMAGE` sur le serveur (`docker compose pull` puis `up -d --wait`).

## Mises à jour et retour arrière

1. **Sauvegarder** : `infra/backup.sh /var/backups/financepilot --env-file .env.production`.
2. Construire ou tirer les nouvelles images (étiquette de version, jamais `latest`).
3. `docker compose -f compose.prod.yml --env-file .env.production up -d --wait` : les migrations s'exécutent d'abord, puis l'API, le worker et le web sont remplacés.
4. `infra/smoke-test.sh https://$DOMAIN`.

**Retour arrière** : remettre les étiquettes d'images précédentes et relancer `up -d --wait`. Les migrations Prisma ne s'annulent pas : si une migration a modifié le schéma de manière incompatible avec l'ancienne version, restaurer la sauvegarde prise à l'étape 1 (voir ci-dessous). Règle de développement : écrire des migrations **additives** (ajouter avant de supprimer, sur deux versions) pour que le retour arrière d'images reste possible.

## Sauvegardes

`infra/backup.sh` produit un `pg_dump` au format personnalisé (compressé), vérifie qu'il est lisible par `pg_restore`, écrit son empreinte SHA-256 et supprime les sauvegardes de plus de `RETENTION_DAYS` jours (14 par défaut). Le mot de passe ne transite pas par l'hôte.

Planification quotidienne (crontab de l'utilisateur qui gère Docker) :

```cron
15 2 * * * cd /opt/financepilot && infra/backup.sh /var/backups/financepilot --env-file .env.production >> /var/log/financepilot-backup.log 2>&1
```

**À faire en plus du script**, selon l'hébergeur retenu :

- copier chaque sauvegarde **hors du serveur** (stockage objet chiffré, autre zone) ; une sauvegarde sur le même disque ne protège pas d'une perte du serveur ;
- surveiller la date de la dernière sauvegarde (alerte si plus de 26 h) ;
- **tester une restauration** au moins une fois par trimestre sur un serveur séparé.

Les volumes Redis ne contiennent que des files de tâches et des limiteurs de débit : ils ne sont pas sauvegardés.

## Restauration (procédure testée)

```bash
CONFIRM=oui infra/restore.sh /var/backups/financepilot/financepilot-AAAAMMJJTHHMMSSZ.dump --env-file .env.production
infra/smoke-test.sh https://$DOMAIN
```

Le script vérifie l'empreinte, arrête l'API, le worker et le web (plus aucune écriture), restaure dans **une seule transaction** (en cas d'erreur, la base reste dans son état précédent), rejoue les migrations plus récentes que la sauvegarde puis redémarre les services. Les sessions présentes dans la sauvegarde redeviennent valides ; pour forcer la reconnexion de tous les utilisateurs, changer `SESSION_SECRET`.

Test réalisé au Sprint 9 : création de données, sauvegarde, suppression volontaire de tables, restauration, puis vérification des données et du test de fumée.

## Test de fumée

`infra/smoke-test.sh https://domaine [--insecure]` n'écrit aucune donnée et vérifie :

- en-têtes de sécurité du frontend (CSP, HSTS, `X-Frame-Options`) ;
- santé de l'API, de PostgreSQL et de Redis ;
- métriques **non** exposées publiquement ;
- refus d'une requête sans session (401) ;
- avertissement si la documentation OpenAPI est publique.

À lancer après chaque déploiement ; `--insecure` n'est destiné qu'aux certificats locaux (CI, `DOMAIN=localhost`).

## Tâches planifiées

Le **worker** enregistre au démarrage deux tâches quotidiennes dans Redis (une seule exécution même avec plusieurs workers), à l'heure du Maroc :

| Heure | Tâche         | Effet                                                                                                                |
| ----- | ------------- | -------------------------------------------------------------------------------------------------------------------- |
| 03:30 | `maintenance` | Purge des organisations dont la suppression est échue, puis [politique de conservation](conservation-des-donnees.md) |
| 07:00 | `alerts-scan` | Alertes financières (retards, échéances, budgets, trésorerie) et emails récapitulatifs                               |

Le worker doit donc tourner en permanence. Chaque exécution journalise son bilan (« Maintenance quotidienne terminée », « Analyse quotidienne des alertes terminée »).

## Supervision

| Point de contrôle         | Usage                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/health/live` | Vivacité du processus, sans dépendance (healthcheck Docker, sonde _liveness_)                                      |
| `GET /api/v1/health`      | Disponibilité : base et Redis (`status: ok`/`degraded`) ; à surveiller depuis l'extérieur toutes les minutes       |
| `GET /api/v1/metrics`     | Prometheus, en-tête `Authorization: Bearer $METRICS_TOKEN`, **réseau interne uniquement** (bloqué par Caddy)       |
| Journaux                  | JSON sur la sortie standard (`docker compose logs`), sans mots de passe, jetons, cookies ni destinataires d'emails |

Métriques exposées : durée et nombre des requêtes HTTP par méthode, **modèle de route** (jamais l'identifiant réel) et statut ; files BullMQ par état ; métriques Node.js (mémoire, boucle d'évènements, GC).

Alertes recommandées :

| Alerte                   | Condition indicative                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Service indisponible     | `/api/v1/health` différent de `ok` pendant 3 minutes                                                       |
| Erreurs serveur          | plus de 1 % de réponses 5xx sur 5 minutes                                                                  |
| Lenteur                  | p95 de `http_request_duration_seconds` supérieur à 1 s sur 10 minutes                                      |
| Emails en échec          | `queue_jobs{queue="mail",state="failed"}` en hausse, ou journal « Email non envoyé : tentatives épuisées » |
| File bloquée             | `queue_jobs{state="waiting"}` supérieur à 100 pendant 15 minutes                                           |
| Tâche planifiée en échec | `queue_jobs{queue="scheduled",state="failed"}` en hausse, ou absence du journal quotidien de maintenance   |
| Sauvegarde               | dernière sauvegarde de plus de 26 h                                                                        |
| Certificat               | expiration dans moins de 14 jours (Caddy renouvelle seul ; l'alerte détecte un échec)                      |
| Disque                   | plus de 80 % utilisés                                                                                      |

## Hébergement et loi 09-08

La loi marocaine **09-08** (protection des personnes physiques à l'égard du traitement des données à caractère personnel) et la **CNDP** encadrent les données des utilisateurs (noms, emails, journaux de connexion) et, indirectement, les données des clients et fournisseurs saisies par les PME. Points à trancher avec un juriste avant le lancement (D3) :

- **Déclaration ou autorisation CNDP** du traitement avant la mise en service.
- **Transfert hors du Maroc** : un hébergement à l'étranger est un transfert de données soumis aux conditions de la loi (pays offrant une protection adéquate, ou autorisation de la CNDP). Un hébergeur au Maroc évite cette question ; un hébergeur dans l'Union européenne est l'alternative la plus courante.
- **Sous-traitants** : hébergeur, fournisseur SMTP et stockage des sauvegardes doivent figurer au registre et être liés par contrat.
- **Durées de conservation** et **droits des personnes** (accès, rectification, opposition) : l'export et la suppression des données d'une organisation sont proposés pour le Sprint 10.

| Option                                                      | Avantages                                               | Points d'attention                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------- |
| Hébergeur au Maroc (VPS ou cloud local)                     | Pas de transfert international ; latence locale         | Offre de services managés plus limitée ; vérifier les sauvegardes hors site |
| Cloud européen (région UE)                                  | Services managés (PostgreSQL, stockage objet), maturité | Transfert international à encadrer auprès de la CNDP                        |
| Hybride : application au Maroc, sauvegardes chiffrées en UE | Données vivantes au Maroc                               | Les sauvegardes restent un transfert                                        |

Quel que soit le choix, ce déploiement Compose fonctionne tel quel ; seule une base PostgreSQL managée demanderait de retirer le service `postgres` et de renseigner l'URL de connexion.
