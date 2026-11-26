"""Main FastAPI entry point for the Warehouse Robot Fleet Coordination System."""

import asyncio
from contextlib import asynccontextmanager
import os
import sys

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

sys.path.insert(0, os.path.dirname(__file__))

from api.routes import router
from simulation.simulation_engine import get_engine


async def _simulation_loop():
    """Background tick loop advancing the simulation when running and unpaused."""
    while True:
        engine = get_engine()
        if engine.running and not engine.paused:
            engine.tick()
            delay = max(0.05, min(1.0, 0.25 / max(0.25, engine.speed_multiplier)))
        else:
            delay = 0.15
        await asyncio.sleep(delay)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    get_engine()
    task = asyncio.create_task(_simulation_loop())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Warehouse Robot Fleet Coordination API",
    description="Decentralised warehouse robot fleet coordination simulation",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


@app.get("/")
async def root():
    return {"message": "Warehouse Robot Fleet Coordination System API", "version": "1.1.0"}


@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "backend-api"}
