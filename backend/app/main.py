import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm.exc import StaleDataError

from app.routers import auth, client, staff
from app.services import DomainError
from app.config import settings
from app.opening_labels import run_worker

@asynccontextmanager
async def lifespan(_: FastAPI):
    stop = asyncio.Event()
    worker = asyncio.create_task(run_worker(stop)) if settings.openai_api_key else None
    try:
        yield
    finally:
        stop.set()
        if worker:
            await worker


app = FastAPI(title="Harbour Mailbox", lifespan=lifespan)

app.include_router(auth.router, prefix="/api")
app.include_router(staff.router, prefix="/api")
app.include_router(client.router, prefix="/api")


@app.exception_handler(DomainError)
def domain_error(_: Request, exc: DomainError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


@app.exception_handler(StaleDataError)
def stale_data(_: Request, __: StaleDataError):
    # Two saves raced and the other one won (optimistic locking).
    return JSONResponse(
        status_code=409,
        content={"detail": "Someone else changed this request. Reload to see the latest version."},
    )


@app.get("/api/health")
def health():
    return {"status": "ok"}
