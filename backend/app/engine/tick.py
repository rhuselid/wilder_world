"""Tick processor -- the core game loop that advances time."""

import random

from ..config import (
    VOLUNTEER_CAP_MULTIPLIER,
    BIRDER_CAP_MIN,
    BIRDER_CONVERSION_LATE_THRESHOLD,
    BIRDER_CONVERSION_MIN_SPECIES_FOR_LATE,
    BIRDER_CONVERSION_RATE,
    DEGRADATION_CHAIN,
    DEGRADATION_CONTIGUOUS_MULT_PER_NEIGHBOR,
    DEGRADATION_DETRASH_MULTIPLIER,
    DEGRADATION_MULT_MAX,
    DEGRADATION_MULT_MIN,
    DEGRADATION_PER_TICK,
    DEGRADATION_STRESS_MULT_PER_NEIGHBOR,
    DEGRADATION_STRESS_NEIGHBOR_BIOMES,
    DEGRADATION_THRESHOLD,
    INVASIVE_CONTROL_TICKS,
    INVASIVE_GROWTH_PER_TICK,
    IMPROVEMENT_RECURRING_INTERVAL,
    MAX_BIRDER_CONVERSION_PER_TICK,
    SEASONS,
    TICKS_PER_SEASON,
)
from ..models.game_state import GameState
from ..models.grid import Biome, TileOwnership
from ..models.species import FoodWeb, Species
from .economy import calculate_maintenance_cost, calculate_resource_income
from .ecosystem import evaluate_ecosystem
from .migration import check_auto_migration
from .scoring import calculate_biodiversity_score, check_win_condition


def process_tick(
    state: GameState,
    all_species: dict[str, Species],
    food_web: FoodWeb,
    num_ticks: int = 1,
) -> GameState:
    """Process one or more game ticks.

    Volunteer hours are a weekly budget: each tick we SET volunteer_hours to
    (weekly_budget - maintenance_cost), not add. Donations accumulate.
    """
    for _ in range(num_ticks):
        state.tick += 1
        state.last_event = None  # Clear transient event each tick

        # Update park size
        state.park_size = len(state.grid.get_park_tiles())

        # 1. Evaluate ecosystem (viability, food web strength, carrying capacity)
        state = evaluate_ecosystem(state, food_web)

        # 2. Biodiversity score (so birder conversion uses current score)
        state.biodiversity_score = calculate_biodiversity_score(state)

        # 3. Check auto migration
        new_arrivals = check_auto_migration(state, all_species, food_web)

        # 4. Resource income: volunteer hours accrue to cap (2.5x weekly), donations accumulate
        vol_budget, donations, new_visitors = calculate_resource_income(state)
        maintenance = calculate_maintenance_cost(state)
        state.player.resources.volunteer_hours = max(
            0.0,
            state.player.resources.volunteer_hours + (vol_budget - maintenance),
        )
        cap = VOLUNTEER_CAP_MULTIPLIER * vol_budget
        state.player.resources.volunteer_hours = min(
            state.player.resources.volunteer_hours, cap
        )
        state.player.resources.donations += donations
        state.player.visitor_count = new_visitors
        state.player.total_visitors += new_visitors

        # 5. Birder conversion (cap + staged)
        _process_birder_conversion(state)

        # 6. Degradation: habitat tiles gain degradation; at threshold biome steps down
        _process_degradation(state)

        # 7. Invasive growth: invasives grow each tick unless recently controlled
        _process_invasive_growth(state)

        # 8. Season and year progression
        tick_in_year = state.tick % (TICKS_PER_SEASON * len(SEASONS))
        new_season_index = tick_in_year // TICKS_PER_SEASON
        state.season = SEASONS[new_season_index % len(SEASONS)]
        if state.tick % (TICKS_PER_SEASON * len(SEASONS)) == 0:
            state.year += 1
            state.player.lots_purchased_this_year = 0

        # 9. Ecosystem health
        if state.active_species:
            health_sum = sum(
                s.population / s.max_population
                for s in state.active_species.values()
            )
            state.ecosystem_health = round(
                health_sum / len(state.active_species), 2
            )
        else:
            state.ecosystem_health = 0.0

        # 10. Win condition
        state.national_park_progress = check_win_condition(state)
        if state.national_park_progress >= 1.0:
            state.has_won = True

    return state


def _count_adjacent_residential_tiles(state: GameState) -> int:
    """Count residential (house) tiles that are adjacent to park or birder land (convertible pool)."""
    adjacent_to_park: set[tuple[int, int]] = set()
    for tile in state.grid.tiles:
        if tile.ownership not in (TileOwnership.PARK, TileOwnership.BIRDER_LAWN):
            continue
        for adj in state.grid.get_adjacent_tiles(tile.x, tile.y):
            if adj.is_house and not adj.is_birder_house:
                adjacent_to_park.add((adj.x, adj.y))
    return len(adjacent_to_park)


def _process_birder_conversion(state: GameState) -> None:
    """Check if any suburban houses convert to birder houses. Cap and staged thresholds."""
    if state.biodiversity_score <= 0:
        return

    # Cap: max birders = max(BIRDER_CAP_MIN, number of houses adjacent to park/birder)
    pool = _count_adjacent_residential_tiles(state)
    birder_cap = max(BIRDER_CAP_MIN, pool)
    if state.player.birder_count >= birder_cap:
        return

    # Staged: after BIRDER_CONVERSION_LATE_THRESHOLD birders, require min species
    if state.player.birder_count >= BIRDER_CONVERSION_LATE_THRESHOLD:
        if len(state.active_species) < BIRDER_CONVERSION_MIN_SPECIES_FOR_LATE:
            return

    conversion_chance = state.biodiversity_score * BIRDER_CONVERSION_RATE
    candidate_tiles = []
    for tile in state.grid.tiles:
        if tile.is_house and not tile.is_birder_house:
            adjacent = state.grid.get_adjacent_tiles(tile.x, tile.y)
            if any(
                t.ownership in (TileOwnership.PARK, TileOwnership.BIRDER_LAWN)
                for t in adjacent
            ):
                candidate_tiles.append(tile)

    random.shuffle(candidate_tiles)
    for tile in candidate_tiles:
        if random.random() < conversion_chance:
            tile.is_birder_house = True
            tile.ownership = TileOwnership.BIRDER_LAWN
            state.player.birder_count += 1
            break


def _degradation_multiplier(state: GameState, tile) -> float:
    """Adjacency multiplier: stress neighbors increase rate, same-biome (contiguous) decrease it."""
    adjacent = state.grid.get_adjacent_tiles(tile.x, tile.y)
    stress_count = sum(
        1 for t in adjacent if t.biome.value in DEGRADATION_STRESS_NEIGHBOR_BIOMES
    )
    same_biome_count = sum(
        1 for t in adjacent if t.biome == tile.biome and t.ownership.value != "unowned"
    )
    mult = 1.0
    mult += stress_count * DEGRADATION_STRESS_MULT_PER_NEIGHBOR
    mult -= same_biome_count * DEGRADATION_CONTIGUOUS_MULT_PER_NEIGHBOR
    return max(DEGRADATION_MULT_MIN, min(DEGRADATION_MULT_MAX, mult))


def _process_degradation(state: GameState) -> None:
    """Habitat tiles gain degradation each tick; at threshold biome steps down.
    Adjacency: stress neighbors (parking/mall/lawn) increase rate; contiguous same-biome
    neighbors reduce it, so coherent habitat degrades slower than checkerboards."""
    for tile in state.grid.get_habitat_tiles():
        biome_key = tile.biome.value
        if biome_key not in DEGRADATION_CHAIN:
            continue
        base = DEGRADATION_PER_TICK * DEGRADATION_DETRASH_MULTIPLIER if "detrash" in tile.improvements else DEGRADATION_PER_TICK
        mult = _degradation_multiplier(state, tile)
        rate = base * mult
        tile.degradation += rate
        if tile.degradation >= DEGRADATION_THRESHOLD:
            next_biome = DEGRADATION_CHAIN[biome_key]
            try:
                tile.biome = Biome(next_biome)
            except ValueError:
                pass
            tile.degradation = 0.0


def _tile_has_recent_invasive_control(state: GameState, tile) -> bool:
    """True if this tile had remove_invasives applied within INVASIVE_CONTROL_TICKS."""
    if "remove_invasives" not in tile.improvements:
        return False
    last_tick = tile.improvement_tick.get("remove_invasives", 0)
    return (state.tick - last_tick) <= INVASIVE_CONTROL_TICKS


def _process_invasive_growth(state: GameState) -> None:
    """Invasive species gain population each tick unless habitat has recent control."""
    habitat = state.grid.get_habitat_tiles()
    tiles_with_control = sum(
        1 for t in habitat if _tile_has_recent_invasive_control(state, t)
    )
    total_habitat = len(habitat)
    if total_habitat == 0:
        return
    control_ratio = tiles_with_control / total_habitat
    growth = INVASIVE_GROWTH_PER_TICK * (1.0 - control_ratio * 1.2)
    if growth <= 0:
        return
    for species in state.active_species.values():
        if not species.is_invasive:
            continue
        add = int(growth) + (1 if random.random() < (growth % 1.0) else 0)
        if add > 0:
            species.population = min(species.max_population, species.population + add)

