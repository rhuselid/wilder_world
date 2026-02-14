"""Species migration logic -- how species enter and exit the ecosystem."""

import random

from ..config import (
    AUTO_MIGRATION_CHECK_INTERVAL,
    BAT_BOX_MIGRATION_CHANCE,
    BIRDHOUSE_MIGRATION_CHANCE,
    SPECIES_INTRODUCTION_FAIL_CHANCE_BASE,
    SPECIES_INTRODUCTION_FAIL_HABITAT_MARGIN,
)
from ..models.game_state import GameState
from ..models.species import FoodWeb, MigrationType, Species, SpeciesType


def check_auto_migration(
    state: GameState,
    all_species: dict[str, Species],
    food_web: FoodWeb,
) -> list[str]:
    """Check if any auto-migrating species should enter the ecosystem.

    Returns list of species IDs that just migrated in.
    """
    if state.tick % AUTO_MIGRATION_CHECK_INTERVAL != 0:
        return []

    new_arrivals: list[str] = []
    active_ids = set(state.active_species.keys())

    for species_id, species in all_species.items():
        # Skip if already present
        if species_id in active_ids:
            continue

        # Only auto_common species migrate on their own
        if species.migration_type != MigrationType.AUTO_COMMON:
            continue

        # Check if conditions are right
        if _can_migrate_in(species, state, active_ids, food_web):
            # Migration chance: higher for birds with birdhouse, bats with bat box
            migration_chance = 0.3
            if species.type == SpeciesType.BIRD:
                habitat_tiles = state.grid.get_habitat_tiles()
                if any(
                    "install_birdhouse" in t.improvements and (not species.required_biomes or t.biome.value in species.required_biomes)
                    for t in habitat_tiles
                ):
                    migration_chance = BIRDHOUSE_MIGRATION_CHANCE
            elif species.type == SpeciesType.BAT:
                habitat_tiles = state.grid.get_habitat_tiles()
                if any(
                    "install_bat_box" in t.improvements and (not species.required_biomes or t.biome.value in species.required_biomes)
                    for t in habitat_tiles
                ):
                    migration_chance = BAT_BOX_MIGRATION_CHANCE
            if random.random() < migration_chance:
                # Create a copy with starting population
                new_species = species.model_copy()
                new_species.population = 2
                state.active_species[species_id] = new_species
                new_arrivals.append(species_id)
                active_ids.add(species_id)

                # Add to journal if not seen before
                if species_id not in state.player.species_journal:
                    state.player.species_journal.append(species_id)

    return new_arrivals


def introduce_species(
    state: GameState,
    species: Species,
    food_web: FoodWeb,
) -> tuple[bool, str | None]:
    """Manually introduce a species into the ecosystem (costs donations).

    Returns (True, None) on success, (False, None) when cannot introduce,
    (False, "establishment_failed") when cost was deducted but establishment failed.
    """
    if species.id in state.active_species:
        return False, None

    active_ids = set(state.active_species.keys())
    habitat_tiles = state.grid.get_habitat_tiles()
    if not habitat_tiles:
        return False, None

    biome_counts: dict[str, int] = {}
    for tile in habitat_tiles:
        biome_counts[tile.biome.value] = biome_counts.get(tile.biome.value, 0) + 1

    if species.required_biomes:
        available = sum(biome_counts.get(b, 0) for b in species.required_biomes)
        if available < species.min_total_habitat_tiles:
            return False, None

    if not species.is_producer:
        if not food_web.has_prey_available(species.id, active_ids):
            return False, None

    if state.player.resources.donations < species.introduction_cost:
        return False, None

    available = sum(biome_counts.get(b, 0) for b in species.required_biomes) if species.required_biomes else len(habitat_tiles)
    margin = available - species.min_total_habitat_tiles

    state.player.resources.donations -= species.introduction_cost

    new_species = species.model_copy()
    new_species.population = 5
    state.active_species[species.id] = new_species
    if species.id not in state.player.species_journal:
        state.player.species_journal.append(species.id)

    fail_chance = SPECIES_INTRODUCTION_FAIL_CHANCE_BASE
    if margin < SPECIES_INTRODUCTION_FAIL_HABITAT_MARGIN:
        fail_chance = 0.25
    if random.random() < fail_chance:
        del state.active_species[species.id]
        return False, "establishment_failed"

    return True, None


def _can_migrate_in(
    species: Species,
    state: GameState,
    active_ids: set[str],
    food_web: FoodWeb,
) -> bool:
    """Check if conditions are right for a species to auto-migrate in."""
    habitat_tiles = state.grid.get_habitat_tiles()

    # Need some habitat
    if len(habitat_tiles) < species.min_total_habitat_tiles:
        return False

    # Check biome availability
    if species.required_biomes:
        available_biomes = {t.biome.value for t in habitat_tiles}
        if not any(b in available_biomes for b in species.required_biomes):
            return False

    # Check food web
    if not species.is_producer:
        if not food_web.has_prey_available(species.id, active_ids):
            return False

    return True
