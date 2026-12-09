# Pulse Backend (FastAPI + SQLite + Web Push)

Backend optionnel pour **Pulse** (`https://clmtb9.github.io/pulse/`). Sans lui, la PWA fonctionne en mode autonome (Binance spot + heuristique locale). Avec lui : agrégation RSS, cotations actions/indices (`yfinance`), génération de scénarios Gemini côté serveur, synchronisation multi-appareils et alertes Web Push en arrière-plan.

## 1. Développement local

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows (Linux/macOS : source .venv/bin/activate)
pip install -r requirements-dev.txt
copy .env.example .env
python -m app.genkeys           # Copier VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY dans .env
uvicorn app.main:app --reload --port 8000
```

Qualité & tests :
```bash
ruff check app tests
mypy app tests
pytest -v
```

Frontend local (`.env.local` à la racine du dépôt) :
```env
VITE_API_URL=http://localhost:8000
```

## 2. Endpoints exposés

| Méthode | Route | Auth (`X-API-Key`) | Rôle |
|---|---|---|---|
| `GET` | `/api/health` | Non | Statut, flags `gemini` / `push` / `authRequired`, nombre d'appareils abonnés |
| `GET` | `/api/news?symbols=...` | Non | Flux RSS financiers, sentiment & score d'impact |
| `GET` | `/api/quotes?symbols=NVDA,MSFT,NDX` | Non | Cours `yfinance`, variation 24h, `RSI(14)`, `sparkline` |
| `POST` | `/api/ideas/batch` | Rate-limité | Génération de pistes via Gemini (`GEMINI_API_KEY` serveur) + repli heuristique |
| `GET` | `/api/push/vapid-public-key` | Non | Clé publique VAPID pour `pushManager.subscribe` |
| `POST` | `/api/push/subscribe` | Oui | Enregistre un abonnement Web Push dans SQLite |
| `POST` | `/api/push/unsubscribe` | Oui | Supprime un abonnement Web Push |
| `POST` | `/api/push/test` | Oui | Envoie une notification Web Push de test |
| `GET` / `PUT` | `/api/sync` | Oui | Synchronise watchlist + règles d'alertes dans SQLite |
| `POST` | `/api/cron/evaluate` | Oui | Rafraîchit les cours, évalue les règles actives (hystérésis SQLite) et notifie tous les appareils |

## 3. Déploiement Scaleway Serverless Containers

1. **Builder et pousser l'image** vers Scaleway Container Registry (`rg.fr-par.scw.cloud/<namespace>/pulse-api:latest`) :
   ```bash
   cd backend
   docker build -t rg.fr-par.scw.cloud/<namespace>/pulse-api:latest .
   docker push rg.fr-par.scw.cloud/<namespace>/pulse-api:latest
   ```
2. **Créer le conteneur Scaleway** :
   - Port : `8080` (injecté automatiquement via `$PORT`).
   - Min scale : `0` (free tier / scale-to-zero) ou `1` si vous souhaitez conserver le fichier SQLite local `/app/data/pulse.db` sans redémarrage à froid (en scale-to-zero, le stockage local d'un conteneur serverless est éphémère au recyclage d'instance : les appareils ré-envoient automatiquement `/api/sync` à l'ouverture, ou maintenez `min-scale=1` / volume persistant si disponible).
3. **Variables d'environnement & Secrets Scaleway** :
   - `CORS_ORIGINS=https://clmtb9.github.io`
   - `DATABASE_PATH=/app/data/pulse.db`
   - `VAPID_SUBJECT=mailto:votre-email@domaine.fr`
   - `RATE_LIMIT_PER_MINUTE=60`
   - `ALERT_EVAL_INTERVAL_SECONDS=0` (`60` uniquement si `min-scale=1`)
   - **Secrets** :
     - `GEMINI_API_KEY`
     - `VAPID_PUBLIC_KEY` & `VAPID_PRIVATE_KEY` (générés via `python -m app.genkeys`)
     - `API_SECRET_KEY` (chaîne aléatoire longue, ex. `python -c "import secrets; print(secrets.token_urlsafe(32))"`)

## 4. Configuration Cloudflare (DNS + HTTPS + Cron)

1. **DNS & TLS** :
   - Ajouter un enregistrement `CNAME` (ex. `pulse-api.votre-domaine.fr`) pointant vers l'endpoint Scaleway (`*.functions.fnc.fr-par.scw.cloud`), proxy Cloudflare activé (nuage orange).
   - Mode SSL/TLS : **Full (strict)**.
   - Configurer le Custom Domain correspondant dans la console Scaleway Serverless Containers.
2. **Déclenchement périodique des alertes (`/api/cron/evaluate`)** :
   - Via **Cloudflare Worker Cron Trigger** (toutes les 5 min, gratuit) ou un workflow GitHub Actions planifié :
     ```js
     export default {
       async scheduled(_event, env, _ctx) {
         await fetch("https://pulse-api.votre-domaine.fr/api/cron/evaluate", {
           method: "POST",
           headers: { "X-API-Key": env.API_SECRET_KEY }
         });
       }
     };
     ```

## 5. Connexion avec GitHub Pages (`VITE_API_URL`)

1. Dans le dépôt GitHub `clmtb9/pulse` : **Settings → Secrets and variables → Actions → Variables** → créer la variable de dépôt :
   - Nom : `VITE_API_URL`
   - Valeur : `https://pulse-api.votre-domaine.fr` (sans slash final)
2. Relancer le workflow **Deploy to GitHub Pages** (ou pousser sur `main`).
3. Sur chaque appareil (mobile / desktop), ouvrir **Pulse → Réglages** :
   - Saisir `API_SECRET_KEY` dans **Clé d'accès backend (`X-API-Key`)**.
   - Cliquer sur **Abonner** dans **Web Push (arrière-plan)** puis **Tester**.

> **Note de conformité :** Pulse est un outil d'aide à l'analyse et d'exploration de scénarios, pas un service de conseil financier personnalisé.
