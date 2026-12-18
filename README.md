# WarmRelay

WarmRelay is a humanitarian logistics prototype for allocating winter relief supplies and tracking shelter deliveries.

## Run locally

Use Python 3.13 through [uv](https://docs.astral.sh/uv/) and Node.js 24 LTS. Node.js 26 is also allowed by the frontend tooling. Run the backend and frontend in separate terminals from the repository root.

```sh
cd backend
uv sync --locked
uv run --locked uvicorn app.main:app --reload
```

```sh
cd frontend
npm ci
npm run dev
```

Open the frontend at `http://127.0.0.1:5173`. It checks `GET /health` through the Vite development proxy. The FastAPI endpoint is also available directly at `http://127.0.0.1:8000/health` and returns `{"status":"ok"}`. Interactive API documentation is available at `http://127.0.0.1:8000/docs`.

The defaults work without local environment files. Copy `.env.example` to `.env` within the relevant app if you need to override a setting. The frontend’s `VITE_API_BASE_URL` is public build configuration. Use `/api` for the local proxy, or set it to the configured API origin for a deployed build.

## Checks

In `backend/`, run `uv run --locked pytest`, `uv run --locked ruff check .` and `uv run --locked ruff format --check .`.

In `frontend/`, run `npm run lint`, `npm run format:check` and `npm run build`. Run `npm run format` or `uv run --locked ruff format .` in the corresponding directory to apply formatting.

## Project documents

- [Phase 1 research](RESEARCH.md)
- [Phase 2 product requirements](PRODUCT-REQUIREMENTS.md)
- [Phase 3 system design](SYSTEM-DESIGN.md)
