"""Food web evaluation and ecosystem health calculations.

Uses food web strength for growth bonus, carrying capacity per biome,
predator pressure (species conflict), predation drain (prey loss to predators),
consumer competition (predators sharing prey get less growth), density-dependent
growth, seasonal modifiers, and light stochasticity so the ecosystem reacts to
pressures rather than sitting at capacity.
"""

import random

from ..config import (
    BAT_BOX_BAT_GROWTH_BONUS,
    BIOME_CAPACITY_WEIGHT,
    BIRDHOUSE_BIRD_GROWTH_BONUS,
    DENSITY_DEPENDENCE_EXPONENT,
    GROWTH_NOISE,
    OVER_CAPACITY_DECLINE_PER_TICK,
    PREDATION_DRAIN_PER_UNIT,
    PREDATOR_COMPETITION_FACTOR,
    SEASONAL_GROWTH_MODIFIER,
    SEASONS,
    TICKS_PER_SEASON,
)
from ..models.game_state import GameState
from ..models.grid import NATURAL_BIOMES, Biome
from ..models.species import FoodWeb, Species, SpeciesType

# Predator pressure: total predator population above this reduces prey growth
PREDATOR_PRESSURE_THRESHOLD = 6
PREDATOR_PRESSURE_GROWTH_PENALTY = 1  # Prey gains 0 or -1 when pressure is high
PREY_STRENGTH_GROWTH_BONUS_THRESHOLD = 0.7  # Prey strength above this gives +1 growth


def _effective_habitat_capacity(state: GameState, species: Species) -> int:
    """Max population supported by current habitat (carrying capacity per biome)."""
    habitat_tiles = state.grid.get_habitat_tiles()
    if not species.required_biomes:
        return species.max_population
    total_weight = 0.0
    for tile in habitat_tiles:
        if tile.biome.value not in species.required_biomes:
            continue
        total_weight += BIOME_CAPACITY_WEIGHT.get(tile.biome.value, 1.0)
    # Effective capacity = weight * factor (e.g. 2 tiles of woods = 3 capacity for woods species)
    capacity = int(total_weight * 2.0) if total_weight else 0
    return min(species.max_population, max(1, capacity))


def _predator_pressure_on_prey(state: GameState, food_web: FoodWeb, prey_id: str) -> int:
    """Total population of predators that eat this prey (species conflict)."""
    predator_ids = food_web.get_predators(prey_id)
    return sum(
        state.active_species[p].population
        for p in predator_ids
        if p in state.active_species and state.active_species[p].population > 0
    )


def _predation_demand_on_prey(state: GameState, food_web: FoodWeb, prey_id: str) -> float:
    """Total predation demand on this prey: sum over predators of (pop * edge_strength)."""
    total = 0.0
    for e in food_web.edges:
        if e.prey_id != prey_id:
            continue
        if e.predator_id not in state.active_species:
            continue
        pop = state.active_species[e.predator_id].population
        if pop <= 0:
            continue
        total += pop * e.strength
    return total


def _current_season_from_tick(tick: int) -> str:
    """Derive current season from tick (matches tick.py season progression)."""
    tick_in_year = tick % (TICKS_PER_SEASON * len(SEASONS))
    idx = tick_in_year // TICKS_PER_SEASON
    return SEASONS[idx % len(SEASONS)]


def _species_reason(
    viable: bool,
    species,
    predation_drain: float,
    competition_factor: float,
    effective_max: int,
    old_pop: int,
    new_pop: int,
) -> str:
    """Short human-readable reason for species trend."""
    if not viable:
        return "Habitat or food web requirements not met"
    if not species.is_producer and predation_drain > 0.8:
        return "High predator pressure"
    if not species.is_producer and competition_factor < 0.75:
        return "Competition for prey"
    if effective_max <= 3 and effective_max < species.max_population:
        return "Limited habitat"
    if new_pop > old_pop:
        return "Good conditions"
    if new_pop < old_pop:
        return "Seasonal or resource pressure"
    return "Stable conditions"


def evaluate_ecosystem(state: GameState, food_web: FoodWeb) -> GameState:
    """Evaluate the ecosystem: viability, food web strength, carrying capacity,
    predator pressure, predation drain, consumer competition, density-dependent
    growth, seasonal modifiers, and stochasticity."""
    state.species_insights = {}
    habitat_tiles = state.grid.get_habitat_tiles()
    active_ids = set(state.active_species.keys())
    season = _current_season_from_tick(state.tick)
    seasonal_mod = SEASONAL_GROWTH_MODIFIER.get(season, 0.0)

    biome_counts: dict[str, int] = {}
    for tile in habitat_tiles:
        biome_counts[tile.biome.value] = biome_counts.get(tile.biome.value, 0) + 1

    # --- Pass 1: compute per-species inputs (no in-place updates) ---
    deltas: dict[str, dict] = {}
    for species_id, species in list(state.active_species.items()):
        viable = _check_viability(species, state, biome_counts, active_ids, food_web)
        effective_max = _effective_habitat_capacity(state, species)
        base_growth = 0
        predation_drain = 0.0
        competition_factor = 1.0

        if viable:
            base_growth = 1
            # Predation drain: any species that is prey loses growth proportional to predator demand
            demand = _predation_demand_on_prey(state, food_web, species.id)
            predation_drain = demand * PREDATION_DRAIN_PER_UNIT
            if not species.is_producer:
                strength = food_web.get_prey_strength(species.id, active_ids)
                if strength >= PREY_STRENGTH_GROWTH_BONUS_THRESHOLD:
                    base_growth = 2
                pressure = _predator_pressure_on_prey(state, food_web, species.id)
                if pressure >= PREDATOR_PRESSURE_THRESHOLD:
                    base_growth = max(0, base_growth - PREDATOR_PRESSURE_GROWTH_PENALTY)
                # Consumer competition: many predators on same prey → less growth each
                total_predators_on_my_prey = sum(
                    _predator_pressure_on_prey(state, food_web, pid)
                    for pid in food_web.get_prey(species.id)
                )
                competition_factor = 1.0 / (
                    1.0 + PREDATOR_COMPETITION_FACTOR * max(0, total_predators_on_my_prey)
                )
            if species.type == SpeciesType.BIRD:
                for tile in habitat_tiles:
                    if "install_birdhouse" in tile.improvements and (
                        not species.required_biomes or tile.biome.value in species.required_biomes
                    ):
                        base_growth += BIRDHOUSE_BIRD_GROWTH_BONUS
                        break
            if species.type == SpeciesType.BAT:
                for tile in habitat_tiles:
                    if "install_bat_box" in tile.improvements and (
                        not species.required_biomes or tile.biome.value in species.required_biomes
                    ):
                        base_growth += BAT_BOX_BAT_GROWTH_BONUS
                        break
        deltas[species_id] = {
            "viable": viable,
            "effective_max": effective_max,
            "base_growth": base_growth,
            "predation_drain": predation_drain,
            "competition_factor": competition_factor,
        }

    # --- Pass 2: apply growth with density-dependence, seasonal, noise, over-cap decline ---
    species_to_remove: list[str] = []
    for species_id, species in list(state.active_species.items()):
        d = deltas[species_id]
        viable = d["viable"]
        effective_max = d["effective_max"]
        base_growth = d["base_growth"]
        predation_drain = d["predation_drain"]
        competition_factor = d["competition_factor"]
        old_pop = species.population

        if not viable:
            species.population = max(species.population - 2, 0)
        else:
            # Net growth: base (scaled by competition for consumers) minus predation drain (for prey)
            if species.is_producer:
                net = base_growth - predation_drain
            else:
                net = base_growth * competition_factor - predation_drain
            net += seasonal_mod
            net += random.uniform(-GROWTH_NOISE, GROWTH_NOISE)
            net_int = int(round(net))

            # Over capacity (e.g. habitat shrank): decline toward capacity
            cap = min(effective_max, species.max_population)
            if species.population > cap and cap >= 1:
                species.population = max(
                    species.population - OVER_CAPACITY_DECLINE_PER_TICK,
                    cap,
                    0,
                )
            elif net_int != 0 and cap >= 1:
                # Density-dependent growth: taper as we approach capacity so we don't slam into cap
                headroom = max(0, cap - species.population)
                if net_int > 0 and headroom > 0:
                    taper = (headroom / cap) ** DENSITY_DEPENDENCE_EXPONENT
                    raw_growth = max(1, int(round(net_int * taper)))
                    effective_growth = min(net_int, raw_growth, headroom)
                    species.population = min(species.population + effective_growth, cap)
                elif net_int < 0:
                    species.population = max(species.population + net_int, 0)

        # Grass is a base food source: never go extinct while habitat exists (stability floor)
        if species_id == "grass" and species.population <= 0 and d["effective_max"] >= 1:
            species.population = 1
        elif species.population <= 0:
            species_to_remove.append(species_id)

        # Per-species trend and reason for UI
        new_pop = species.population
        if new_pop > old_pop:
            trend = "growing"
        elif new_pop < old_pop:
            trend = "declining"
        else:
            trend = "stable"
        reason = _species_reason(
            viable,
            species,
            d["predation_drain"],
            d["competition_factor"],
            d["effective_max"],
            old_pop,
            new_pop,
        )
        state.species_insights[species_id] = {"trend": trend, "reason": reason}

    for sid in species_to_remove:
        del state.active_species[sid]
        state.species_insights.pop(sid, None)

    _update_tile_species(state)
    return state


def _check_viability(
    species: Species,
    state: GameState,
    biome_counts: dict[str, int],
    active_ids: set[str],
    food_web: FoodWeb,
) -> bool:
    """Check if a species has viable conditions in the current ecosystem."""
    if species.required_biomes:
        available = sum(
            biome_counts.get(b, 0) for b in species.required_biomes
        )
        if available < species.min_total_habitat_tiles:
            return False

    if species.min_contiguous_tiles > 1 and species.required_biomes:
        required_biome_set = {Biome(b) for b in species.required_biomes}
        max_contiguous = 0
        for tile in state.grid.get_habitat_tiles():
            if tile.biome in required_biome_set:
                count = state.grid.count_contiguous_biome(
                    tile.x, tile.y, required_biome_set
                )
                max_contiguous = max(max_contiguous, count)
        if max_contiguous < species.min_contiguous_tiles:
            return False

    if not species.is_producer:
        if not food_web.has_prey_available(species.id, active_ids):
            return False

    for other_id, other_species in state.active_species.items():
        if species.id in other_species.suppresses and other_species.population > 0:
            if species.population < 3:
                return False

    return True


def _update_tile_species(state: GameState) -> None:
    """Update which species appear on which tiles based on biome compatibility."""
    for tile in state.grid.tiles:
        tile.species_ids = []
        if tile.ownership.value == "unowned":
            continue
        for species_id, species in state.active_species.items():
            if species.population <= 0:
                continue
            if not species.required_biomes or tile.biome.value in species.required_biomes:
                tile.species_ids.append(species_id)
