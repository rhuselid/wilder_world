"""Player action routes: buy lots, change biomes, introduce species, tick, maintain, campaign."""

import math
import random

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..config import (
    BASE_LOT_COST,
    BIOME_CHANGE_COSTS,
    CAMPAIGN_GOALS,
    IMPROVEMENT_BIOME_ALLOWED,
    IMPROVEMENT_COSTS,
    IMPROVEMENT_RECURRING_INTERVAL,
    LOT_COST_DESIRABILITY_MULTIPLIER,
    LOT_COST_DISTANCE_MULTIPLIER,
    MAINTAIN_TILE_COST,
    MAX_LOT_PURCHASES_PER_YEAR,
    NATIVE_GROUND_COVER_SPECIES_IDS,
    PARK_START_X,
    PARK_START_Y,
)
from ..data.loader import load_food_web, load_species
from ..engine.migration import introduce_species as engine_introduce_species
from ..engine.tick import process_tick
from ..engine.scoring import get_milestone_status
from ..models.game_state import GameState
from ..models.grid import Biome, PLAYER_BUILDABLE_BIOMES, TileOwnership

router = APIRouter(prefix="/action", tags=["actions"])

from .game import _games, ALL_SPECIES, FOOD_WEB


# --- Request models ---

class BuyLotRequest(BaseModel):
    game_id: str
    x: int
    y: int


class ChangeBiomeRequest(BaseModel):
    game_id: str
    x: int
    y: int
    new_biome: str


class IntroduceSpeciesRequest(BaseModel):
    game_id: str
    species_id: str


class TickRequest(BaseModel):
    game_id: str
    num_ticks: int = 1


class ImprovementRequest(BaseModel):
    game_id: str
    x: int
    y: int
    improvement: str


class MaintainTileRequest(BaseModel):
    game_id: str
    x: int
    y: int


class CampaignDonateRequest(BaseModel):
    game_id: str
    campaign_id: str
    amount: float


# --- Endpoints ---

@router.post("/tick", response_model=GameState)
async def do_tick(req: TickRequest) -> GameState:
    """Advance the game by one or more ticks."""
    if req.game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")

    state = _games[req.game_id]
    num = min(req.num_ticks, 100)  # Cap at 100 ticks per request
    state = process_tick(state, ALL_SPECIES, FOOD_WEB, num_ticks=num)
    _games[req.game_id] = state
    return state


def _lot_cost(state: GameState, x: int, y: int) -> float:
    """Cost to purchase lot (distance + desirability)."""
    distance = math.sqrt((x - PARK_START_X) ** 2 + (y - PARK_START_Y) ** 2)
    cost = BASE_LOT_COST * (1 + distance * (LOT_COST_DISTANCE_MULTIPLIER - 1) / 6)
    adjacent = state.grid.get_adjacent_tiles(x, y)
    desirable = any(
        t.biome.value in ("pond", "wetland", "woods")
        for t in adjacent
    )
    if desirable:
        cost *= LOT_COST_DESIRABILITY_MULTIPLIER
    return cost


@router.post("/buy-lot", response_model=GameState)
async def buy_lot(req: BuyLotRequest) -> GameState:
    """Purchase an adjacent unowned lot. Limited purchases per year."""
    if req.game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")

    state = _games[req.game_id]
    tile = state.grid.get_tile(req.x, req.y)

    if tile is None:
        raise HTTPException(status_code=400, detail="Invalid coordinates")

    if tile.ownership != TileOwnership.UNOWNED:
        raise HTTPException(status_code=400, detail="Tile already owned")

    adjacent = state.grid.get_adjacent_tiles(req.x, req.y)
    has_owned_neighbor = any(
        t.ownership in (TileOwnership.PARK, TileOwnership.BIRDER_LAWN)
        for t in adjacent
    )
    if not has_owned_neighbor:
        raise HTTPException(
            status_code=400, detail="Must be adjacent to owned land"
        )

    if state.player.lots_purchased_this_year >= MAX_LOT_PURCHASES_PER_YEAR:
        raise HTTPException(
            status_code=400,
            detail=f"Only {MAX_LOT_PURCHASES_PER_YEAR} lots per year. Try again next year.",
        )

    cost = _lot_cost(state, req.x, req.y)
    if state.player.resources.donations < cost:
        raise HTTPException(
            status_code=400,
            detail=f"Not enough donations. Need {cost:.0f}, have {state.player.resources.donations:.0f}",
        )

    state.player.resources.donations -= cost
    state.player.lots_purchased_this_year += 1
    tile.ownership = TileOwnership.PARK
    tile.is_house = False
    tile.is_birder_house = False
    tile.degradation = 0.0
    state.park_size = len(state.grid.get_park_tiles())

    _games[req.game_id] = state
    return state


@router.post("/change-biome", response_model=GameState)
async def change_biome(req: ChangeBiomeRequest) -> GameState:
    """Change the biome of an owned tile."""
    if req.game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")

    state = _games[req.game_id]
    tile = state.grid.get_tile(req.x, req.y)

    if tile is None:
        raise HTTPException(status_code=400, detail="Invalid coordinates")

    if tile.ownership not in (TileOwnership.PARK, TileOwnership.BIRDER_LAWN):
        raise HTTPException(status_code=400, detail="You don't own this tile")

    try:
        new_biome = Biome(req.new_biome)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid biome: {req.new_biome}")

    if new_biome not in PLAYER_BUILDABLE_BIOMES:
        raise HTTPException(
            status_code=400, detail=f"Cannot build biome: {req.new_biome}"
        )

    # Check volunteer hour cost
    cost = BIOME_CHANGE_COSTS.get(req.new_biome, 10.0)
    if state.player.resources.volunteer_hours < cost:
        raise HTTPException(
            status_code=400,
            detail=f"Not enough volunteer hours. Need {cost:.0f}, have {state.player.resources.volunteer_hours:.0f}",
        )

    state.player.resources.volunteer_hours -= cost
    tile.biome = new_biome
    tile.degradation = 0.0  # Fresh conversion resets degradation

    _games[req.game_id] = state
    return state


@router.post("/introduce-species", response_model=GameState)
async def introduce_species_route(req: IntroduceSpeciesRequest) -> GameState:
    """Introduce a species into the ecosystem."""
    if req.game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")

    if req.species_id not in ALL_SPECIES:
        raise HTTPException(status_code=400, detail="Unknown species")

    state = _games[req.game_id]
    species = ALL_SPECIES[req.species_id]
    state.last_event = None

    success, reason = engine_introduce_species(state, species, FOOD_WEB)
    if not success and reason != "establishment_failed":
        raise HTTPException(
            status_code=400,
            detail="Cannot introduce species (already present, not enough habitat, or insufficient donations)",
        )
    if not success and reason == "establishment_failed":
        state.last_event = "establishment_failed"

    _games[req.game_id] = state
    return state


@router.post("/improve", response_model=GameState)
async def improve_tile(req: ImprovementRequest) -> GameState:
    """Apply an improvement to a tile. Biome-restricted; some improvements are recurring."""
    if req.game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")

    state = _games[req.game_id]
    tile = state.grid.get_tile(req.x, req.y)

    if tile is None:
        raise HTTPException(status_code=400, detail="Invalid coordinates")

    if tile.ownership not in (TileOwnership.PARK, TileOwnership.BIRDER_LAWN):
        raise HTTPException(status_code=400, detail="You don't own this tile")

    if req.improvement not in IMPROVEMENT_COSTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown improvement: {req.improvement}. Valid: {list(IMPROVEMENT_COSTS.keys())}",
        )

    allowed_biomes = IMPROVEMENT_BIOME_ALLOWED.get(req.improvement, [])
    if allowed_biomes and tile.biome.value not in allowed_biomes:
        raise HTTPException(
            status_code=400,
            detail=f"{req.improvement} can only be applied to: {', '.join(allowed_biomes)}",
        )

    is_recurring = req.improvement in IMPROVEMENT_RECURRING_INTERVAL
    if req.improvement in tile.improvements and not is_recurring:
        raise HTTPException(
            status_code=400, detail="Improvement already applied to this tile"
        )
    if is_recurring:
        interval = IMPROVEMENT_RECURRING_INTERVAL[req.improvement]
        last_tick = tile.improvement_tick.get(req.improvement, 0)
        if state.tick - last_tick < interval:
            raise HTTPException(
                status_code=400,
                detail=f"Can re-apply {req.improvement} again after {interval - (state.tick - last_tick)} more ticks",
            )

    cost = IMPROVEMENT_COSTS[req.improvement]
    if state.player.resources.volunteer_hours < cost:
        raise HTTPException(
            status_code=400,
            detail=f"Not enough volunteer hours. Need {cost:.0f}, have {state.player.resources.volunteer_hours:.0f}",
        )

    state.player.resources.volunteer_hours -= cost
    if req.improvement not in tile.improvements:
        tile.improvements.append(req.improvement)
    tile.improvement_tick[req.improvement] = state.tick

    if req.improvement == "remove_invasives":
        for species_id in list(state.active_species.keys()):
            species = state.active_species[species_id]
            if species.is_invasive:
                species.population = max(species.population - 3, 0)

    if req.improvement == "plant_natives":
        biome_val = tile.biome.value
        eligible = [
            sid for sid in NATIVE_GROUND_COVER_SPECIES_IDS
            if sid in ALL_SPECIES and biome_val in (ALL_SPECIES[sid].required_biomes or [])
        ]
        if eligible:
            n = min(2, len(eligible))
            chosen = random.sample(eligible, n)
            for sid in chosen:
                if sid not in tile.ground_cover_species_ids:
                    tile.ground_cover_species_ids.append(sid)

    _games[req.game_id] = state
    return state


@router.post("/maintain", response_model=GameState)
async def maintain_tile(req: MaintainTileRequest) -> GameState:
    """Spend volunteer hours to reset degradation on an owned tile."""
    if req.game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")

    state = _games[req.game_id]
    tile = state.grid.get_tile(req.x, req.y)
    if tile is None:
        raise HTTPException(status_code=400, detail="Invalid coordinates")
    if tile.ownership not in (TileOwnership.PARK, TileOwnership.BIRDER_LAWN):
        raise HTTPException(status_code=400, detail="You don't own this tile")

    if state.player.resources.volunteer_hours < MAINTAIN_TILE_COST:
        raise HTTPException(
            status_code=400,
            detail=f"Not enough volunteer hours. Need {MAINTAIN_TILE_COST:.0f}, have {state.player.resources.volunteer_hours:.0f}",
        )
    state.player.resources.volunteer_hours -= MAINTAIN_TILE_COST
    tile.degradation = 0.0
    _games[req.game_id] = state
    return state


@router.post("/campaign-donate", response_model=GameState)
async def campaign_donate(req: CampaignDonateRequest) -> GameState:
    """Donate to a campaign goal (donation sink). Completes when target reached."""
    if req.game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")

    state = _games[req.game_id]
    goal = next((g for g in CAMPAIGN_GOALS if g["id"] == req.campaign_id), None)
    if goal is None:
        raise HTTPException(status_code=400, detail="Unknown campaign")
    if req.campaign_id in state.player.campaign_goals_completed:
        raise HTTPException(status_code=400, detail="Campaign already completed")
    if req.amount <= 0 or state.player.resources.donations < req.amount:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid amount or not enough donations (have {state.player.resources.donations:.0f})",
        )

    state.player.resources.donations -= req.amount
    total = state.player.campaign_donations.get(req.campaign_id, 0.0) + req.amount
    state.player.campaign_donations[req.campaign_id] = total
    if total >= goal["target_donations"]:
        state.player.campaign_goals_completed.append(req.campaign_id)
    _games[req.game_id] = state
    return state


@router.get("/campaign-goals/{game_id}")
async def get_campaign_goals(game_id: str) -> list[dict]:
    """Get campaign goals with completion status."""
    if game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")
    completed = set(_games[game_id].player.campaign_goals_completed)
    return [
        {**g, "completed": g["id"] in completed}
        for g in CAMPAIGN_GOALS
    ]


@router.get("/milestones/{game_id}")
async def get_milestones(game_id: str) -> list[dict]:
    """Get the current milestone status."""
    if game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")
    return get_milestone_status(_games[game_id])


@router.get("/lot-cost/{game_id}/{x}/{y}")
async def get_lot_cost(game_id: str, x: int, y: int) -> dict:
    """Get the cost to purchase a specific lot (distance + desirability)."""
    if game_id not in _games:
        raise HTTPException(status_code=404, detail="Game not found")

    state = _games[game_id]
    tile = state.grid.get_tile(x, y)
    if tile is None:
        raise HTTPException(status_code=400, detail="Invalid coordinates")

    cost = _lot_cost(state, x, y)
    return {
        "x": x,
        "y": y,
        "cost": round(cost, 1),
        "can_afford": state.player.resources.donations >= cost,
        "is_adjacent": any(
            t.ownership in (TileOwnership.PARK, TileOwnership.BIRDER_LAWN)
            for t in state.grid.get_adjacent_tiles(x, y)
        ),
        "lots_remaining_this_year": max(0, MAX_LOT_PURCHASES_PER_YEAR - state.player.lots_purchased_this_year),
    }
