import os

from dotenv import load_dotenv

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY", "").strip()
VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "").strip()
VAPID_SUBJECT = os.getenv("VAPID_SUBJECT", "mailto:admin@example.com").strip()

# Shared secret required (header X-API-Key) on write routes. Empty = open (local dev only).
API_SECRET_KEY = os.getenv("API_SECRET_KEY", "").strip()

# Light in-memory rate limit on protected routes (per client IP).
RATE_LIMIT_PER_MINUTE = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))

# Optional background alert evaluation interval in seconds (0 = disabled, use /api/cron/evaluate).
ALERT_EVAL_INTERVAL_SECONDS = int(os.getenv("ALERT_EVAL_INTERVAL_SECONDS", "0"))

CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,https://clmtb9.github.io"
    ).split(",")
    if o.strip()
]

DEFAULT_FEEDS = [
    "https://feeds.finance.yahoo.com/rss/2.0/headline?s=^GSPC,NVDA,MSFT,BTC-USD&region=US&lang=en-US",
    "https://www.coindesk.com/arc/outboundfeeds/rss/",
    "https://cointelegraph.com/rss",
]
RSS_FEEDS = [f.strip() for f in os.getenv("RSS_FEEDS", "").split(",") if f.strip()] or DEFAULT_FEEDS

NEWS_TTL_SECONDS = 300
QUOTES_TTL_SECONDS = 60

GEMINI_MODEL = "gemini-2.0-flash"
