"""Main FastAPI entry point for the Warehouse Robot Fleet Coordination System."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import sys
import os

# Add the backend directory to the path so we can import submodules
sys.path.insert(0, os.path.dirname(__file__))

from api.routes import router

app = FastAPI(
    title="Warehouse Robot Fleet Coordination API",
    description="Decentralised warehouse robot fleet coordination simulation",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")

@app.get("/")
async def root():
    return {"message": "Warehouse Robot Fleet Coordination System API", "version": "1.0.0"}

@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "backend-api"}