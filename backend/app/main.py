"""Wilder World backend -- FastAPI entry point."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routes.game import router as game_router
from .routes.actions import router as actions_router

app = FastAPI(
    title="Wilder World",
    description="Backend for a cozy rewilding browser game",
    version="0.1.0",
)

# CORS for local frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(game_router)
app.include_router(actions_router)


@app.get("/")
async def root():
    return {
        "name": "Wilder World",
        "version": "0.1.0",
        "description": "Re-wild your neighborhood, one tile at a time.",
    }


@app.get("/health")
async def health():
    return {"status": "ok"}
