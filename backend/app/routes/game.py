"""Game management routes: new game, save, load."""

import uuid

from fastapi import APIRouter, HTTPException

from ..data.loader import load_biomes, load_food_web, load_species
from ..engine.grid_generator import generate_starting_grid
from ..engine.migration import introduce_species
from ..models.game_state import GameState
from ..models.species import MigrationType

router = APIRouter(prefix="/game", tags=["game"])

# In-memory game store (will be replaced with SQLite later)
_games: dict[str, GameState] = {}

# Load static data once at import time
ALL_SPECIES = load_species()
FOOD_WEB = load_food_web()
BIOME_DATA = load_biomes()


@router.post("/new", response_model=GameState)
async def new_game(seed: int | None = None) -> GameState:
    """Create a new game with a generated starting grid."""
    game_id = str(uuid.uuid4())[:8]
    grid = generate_starting_grid(seed=seed)

    state = GameState(
        game_id=game_id,
        grid=grid,
    )

    # Add invasive species that start present
    for species_id, species in ALL_SPECIES.items():
        if species.migration_type == MigrationType.INVASIVE_PRESENT:
            new_species = species.model_copy()
            new_species.population = 5
            state.active_species[species_id] = new_species
            if species_id not in state.player.species_journal:
                state.player.species_journal.append(species_id)

    # Calculate initial park size
    state.park_size = len(state.grid.get_park_tiles())

    _games[game_id] = state
    return state


# Static data routes must be declared before /{game_id} so that
# GET /game/data/species and /game/data/biomes are not matched as game_id="data"
@router.get("/data/biomes")
async def get_biomes() -> dict:
    """Get biome definitions and metadata."""
    return BIOME_DATA


@router.get("/data/species")
async def get_species_catalog() -> dict:
    """Get the full species catalog."""
    return {k: v.model_dump() for k, v in ALL_SPECIES.items()}


@router.get("/data/food-web")
async def get_food_web() -> dict:
    """Get the food web (predator–prey edges)."""
    return FOOD_WEB.model_dump()


@router.get("/{game_id}", response_model=GameState)
async def get_game(game_id: str) -> GameState:
    """Get the current state of a game."""
    if game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")
    return _games[game_id]


@router.get("/{game_id}/species", response_model=dict)
async def get_all_species(game_id: str) -> dict:
    """Get the full species catalog (for the field guide)."""
    if game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")
    return {
        "all_species": {k: v.model_dump() for k, v in ALL_SPECIES.items()},
        "active_species": list(_games[game_id].active_species.keys()),
    }
