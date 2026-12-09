# Pulse backend (FastAPI)

Optional. The PWA works without it (Binance + local data). With it: RSS news, stock/index quotes, batch Gemini ideas, Web Push.

## Run

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows
pip install -r requirements.txt
copy .env.example .env          # then fill in
python -m app.genkeys           # paste output into .env (VAPID keys)
uvicorn app.main:app --reload --port 8000
```

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | status, gemini/push flags |
| GET | `/api/news?symbols=BTC/USDT,NVDA` | RSS news, keyword sentiment + impact |
| GET | `/api/quotes?symbols=NVDA,MSFT,NDX` | yfinance price, 24h %, RSI14, sparkline |
| POST | `/api/ideas/batch` | Gemini ideas (server key), heuristic fallback |
| GET | `/api/push/vapid-public-key` | VAPID public key |
| POST | `/api/push/subscribe` / `unsubscribe` | manage push subscription |
| POST | `/api/push/test` | send test push |

Gemini key stays server-side (`GEMINI_API_KEY`). Subscriptions are stored in `subscriptions.json` (git-ignored).

## Frontend

Set `VITE_API_URL` (e.g. `http://localhost:8000`) in the root `.env.local`. Unset = backend disabled.

Pulse is an analysis aid, not personalised financial advice.
