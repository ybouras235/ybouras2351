# TabibMa (طبيب ما) - Application de Télémédecine Maroc

Application mobile de télémédecine et santé pour le Maroc, avec support multilingue (Français, Arabe standard, Darija marocain).

## Architecture

Monorepo contenant:
- **`backend/`** — API REST Python/FastAPI (PostgreSQL + MongoDB + Redis)
- **`mobile/`** — Application React Native TypeScript (iOS + Android)

## Fonctionnalités MVP

- **Authentification sécurisée** — JWT + 2FA TOTP + OTP SMS + biométrie
- **Téléconsultation vidéo** — WebRTC peer-to-peer chiffré, reconnexion automatique
- **Rappels médicaments** — Notifications push + suivi observance + statistiques
- **Dossier médical digital** — Documents sécurisés (scaffold), ordonnances électroniques
- **Multilingue** — Français, Arabe (RTL), Darija marocain
- **Conformité** — CNDP Loi 09-08, audit logs, chiffrement AES-256

## Démarrage rapide

### Prérequis
- Docker & Docker Compose
- Python 3.12+ (dev local)
- Node.js 20+ & npm (mobile)
- React Native CLI

### 1. Variables d'environnement
```bash
cp .env.example .env
cp backend/.env.example backend/.env
```

### 2. Lancer l'infrastructure
```bash
docker compose up -d
```

### 3. Migrations base de données
```bash
cd backend
pip install -r requirements.txt
alembic upgrade head
```

### 4. Démarrer le backend (dev)
```bash
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
API disponible sur: http://localhost:8000
Swagger UI: http://localhost:8000/docs

### 5. Démarrer l'application mobile
```bash
cd mobile
npm install
npx react-native start
# Dans un autre terminal:
npx react-native run-android  # ou run-ios
```

## Stack Technique

### Backend
| Composant | Technologie |
|-----------|-------------|
| Framework | Python 3.12 + FastAPI |
| Base de données relationnelle | PostgreSQL 16 + SQLAlchemy 2.0 async |
| Base de données documents | MongoDB 7 + Motor |
| Cache / Sessions | Redis 7 |
| Migrations | Alembic |
| Auth | JWT (python-jose) + bcrypt + PyOTP (TOTP) |
| Stockage fichiers | MinIO (S3-compatible) |
| Notifications | Firebase Cloud Messaging (FCM) |
| Planification | APScheduler |
| Vidéo | WebRTC (WebSocket signaling) |

### Mobile
| Composant | Technologie |
|-----------|-------------|
| Framework | React Native 0.76 + TypeScript |
| Navigation | React Navigation 7 |
| État | Redux Toolkit + RTK Query |
| i18n | i18next (fr/ar/ary + RTL) |
| Vidéo | react-native-webrtc |
| Notifications | @notifee + Firebase Messaging |
| Stockage sécurisé | expo-secure-store (Keychain/Keystore) |
| Formulaires | react-hook-form + Zod |

## Structure du projet

```
├── backend/           # API FastAPI
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── consultations/
│   │   │   ├── medications/
│   │   │   └── medical_records/
│   │   └── core/
│   ├── alembic/
│   ├── tests/
│   └── requirements.txt
├── mobile/            # React Native app
│   ├── src/
│   │   ├── screens/
│   │   ├── components/
│   │   ├── navigation/
│   │   ├── store/
│   │   ├── i18n/
│   │   ├── services/
│   │   ├── hooks/
│   │   └── theme/
│   └── package.json
├── docker-compose.yml
└── .env.example
```

## Sécurité

- Chiffrement end-to-end AES-256 pour données médicales sensibles
- TLS 1.3 pour toutes les communications réseau
- JWT avec rotation automatique des refresh tokens (famille de tokens)
- 2FA TOTP obligatoire pour les médecins
- Rate limiting Redis (5 tentatives login / 5 min)
- Audit logs immuables (conformité CNDP)
- RBAC (patient/médecin/admin/pharmacien)

## Réglementation

- Conformité **CNDP** (Commission Nationale de Contrôle de la Protection des Données - Maroc)
- Loi **09-08** relative à la protection des données à caractère personnel
- Secret médical (Code de Déontologie Médicale marocain)
- Principes **RGPD** pour bonnes pratiques

## Licence

GNU General Public License v3.0 — Voir [LICENSE](LICENSE)
