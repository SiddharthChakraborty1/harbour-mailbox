[← 9. Gaps and next](9-gaps-and-next.md) · **Running it locally** · [Overview](../README.md)

# Running it locally

**Backend** (Python 3.12), from `backend/`:
```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
#   DATABASE_URL       your Postgres database
#   TEST_DATABASE_URL  a SEPARATE database; tests wipe it and refuse to run against DATABASE_URL
#   JWT_SECRET         python -c "import secrets; print(secrets.token_hex(32))"
#   OPENAI_API_KEY     optional, switches on AI classification
alembic upgrade head          # after every pull
python -m app.seed --reset    # demo data, password harbour-demo for every account
uvicorn app.main:app --reload # API docs at http://127.0.0.1:8000/docs
```

**Frontend** (Node), from `frontend/`: `npm install`, then `npm run dev` (http://localhost:5173, proxies `/api` to port 8000).

**Tests**, from `backend/`: `pytest -q`

**Deployment:** pushing to `main` deploys both. Render (`render.yaml`, Starter) runs `alembic upgrade head` before switching; environment `DATABASE_URL`, `JWT_SECRET`, `COOKIE_SECURE=true`, optional `OPENAI_API_KEY`. Vercel builds `frontend/` and forwards `/api` to Render (`frontend/vercel.json`). To reset the live demo data, run the seed with `DATABASE_URL` set to the database Render uses (copy it from Render's Environment).

---
[← 9. Gaps and next](9-gaps-and-next.md) · [Overview](../README.md)
