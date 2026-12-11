[← 9. Gaps and next](9-gaps-and-next.md) · **Running it locally** · [Overview](../README.md)

# Running it locally

## Backend (Python 3.12), from `backend/`
```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# DATABASE_URL       your Postgres database
# TEST_DATABASE_URL  a SEPARATE database: the tests wipe it, and refuse to run against DATABASE_URL
# JWT_SECRET         python -c "import secrets; print(secrets.token_hex(32))"
# OPENAI_API_KEY     optional: switches on AI classification
alembic upgrade head          # run this after every pull
python -m app.seed --reset    # demo data; every account uses the password harbour-demo
uvicorn app.main:app --reload # http://127.0.0.1:8000/docs for the API
```

## Frontend (Node), from `frontend/`
```bash
npm install
npm run dev                   # http://localhost:5173, proxies /api to :8000
```

## Tests, from `backend/`
```bash
pytest -q
```

## Deployment
Pushing to `main` deploys both:
- **Render** (`render.yaml`, Starter instance) runs `alembic upgrade head` before switching to the new version. Environment: `DATABASE_URL`, `JWT_SECRET`, `COOKIE_SECURE=true`, optional `OPENAI_API_KEY`.
- **Vercel** builds `frontend/` and forwards `/api` to Render (`frontend/vercel.json`).

To reset the live demo data, run the seed with `DATABASE_URL` pointing at the production database.

---
[← 9. Gaps and next](9-gaps-and-next.md) · [Overview](../README.md)
