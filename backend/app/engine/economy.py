"""Currency generation and economic calculations.

Volunteer hours are a weekly budget: each tick the player gets a fixed budget
(based on birders with diminishing returns) and can spend it; unspent hours
do not carry over (budget resets next tick).
"""

from ..config import (
    BASE_VISITOR_RATE,
    BIOME_MAINTENANCE_PER_TICK,
    BIOME_VISITOR_APPEAL,
    DONATIONS_PER_BIRDER_PER_TICK,
    DONATIONS_PER_VISITOR_PER_TICK,
    DONATION_PARK_SIZE_FLOOR,
    DONATION_SCALE_BY_PARK,
    VOLUNTEER_BUDGET_BASE_PER_TICK,
    VOLUNTEER_BUDGET_MAX_PER_TICK,
    VOLUNTEER_BIRDER_DIMINISHING_EXP,
    VOLUNTEER_HOURS_PER_BIRDER_FIRST,
)
from ..models.game_state import GameState
from ..models.grid import TileOwnership


def calculate_weekly_volunteer_budget(state: GameState) -> float:
    """Calculate this tick's volunteer hours budget (weekly budget, not accumulated).

    Uses diminishing returns per birder so more birders don't scale linearly.
    """
    birders = state.player.birder_count
    if birders <= 0:
        return min(VOLUNTEER_BUDGET_BASE_PER_TICK, VOLUNTEER_BUDGET_MAX_PER_TICK)
    # Diminishing: first birder gives VOLUNTEER_HOURS_PER_BIRDER_FIRST, nth gives less
    # Total ~ base + sum for i in 1..n of (k / i^exp); approximate with integral
    import math
    total_from_birders = VOLUNTEER_HOURS_PER_BIRDER_FIRST * sum(
        (1.0 / (i ** VOLUNTEER_BIRDER_DIMINISHING_EXP)) for i in range(1, birders + 1)
    )
    raw = VOLUNTEER_BUDGET_BASE_PER_TICK + total_from_birders
    return min(max(0.0, raw), VOLUNTEER_BUDGET_MAX_PER_TICK)


def calculate_habitat_appeal(state: GameState) -> float:
    """Average visitor appeal from habitat tiles (biome mix)."""
    habitat = state.grid.get_habitat_tiles()
    if not habitat:
        return 0.0
    total = sum(BIOME_VISITOR_APPEAL.get(t.biome.value, 0.5) for t in habitat)
    return total / len(habitat)


def calculate_resource_income(state: GameState) -> tuple[float, float, int]:
    """Calculate per-tick volunteer budget, donation income, and new visitors.

    Returns:
        (volunteer_budget_this_week, donation_income, new_visitors)
    Volunteer budget is SET each tick (not added); donations accumulate.
    """
    birders = state.player.birder_count
    biodiversity = state.biodiversity_score
    park_size = state.park_size
    appeal = calculate_habitat_appeal(state)

    # Weekly volunteer budget (reset each tick)
    vol_budget = calculate_weekly_volunteer_budget(state)

    # Visitors: base rate * biodiversity * park size factor * biome appeal
    visitor_mult = (1 + park_size * 0.05) * appeal if appeal > 0 else (1 + park_size * 0.05) * 0.5
    new_visitors = int(biodiversity * BASE_VISITOR_RATE * visitor_mult)

    # Donations: scale by park size so small park with many birders doesn't dominate
    scale = 1.0
    if park_size < DONATION_PARK_SIZE_FLOOR:
        scale = 0.5 + 0.5 * (park_size / DONATION_PARK_SIZE_FLOOR)
    scale *= 1.0 + park_size * DONATION_SCALE_BY_PARK
    donations = (
        birders * DONATIONS_PER_BIRDER_PER_TICK * scale
        + new_visitors * DONATIONS_PER_VISITOR_PER_TICK
    )
    donations += 0.2  # Small base

    return vol_budget, donations, new_visitors


def calculate_maintenance_cost(state: GameState) -> float:
    """Total volunteer hours deducted from weekly budget for maintaining habitat tiles."""
    total = 0.0
    for tile in state.grid.get_habitat_tiles():
        total += BIOME_MAINTENANCE_PER_TICK.get(tile.biome.value, 0.0)
    return total
