"""Biodiversity scoring and win condition checking."""

from ..config import (
    WIN_BIODIVERSITY_SCORE,
    WIN_BIRDER_COUNT,
    WIN_PARK_SIZE,
    WIN_TOTAL_VISITORS,
)
from ..models.game_state import GameState
from ..models.species import SpeciesType


def calculate_biodiversity_score(state: GameState) -> float:
    """Calculate the biodiversity score for the current ecosystem.

    Components:
    - Species richness: number of active species
    - Trophic completeness: bonus for having multiple trophic levels
    - Native ratio: bonus for native species vs invasive
    - Keystone bonus: extra points for keystone species
    """
    if not state.active_species:
        return 0.0

    species_list = list(state.active_species.values())

    # Species richness (1 point per species)
    richness = len(species_list)

    # Trophic completeness
    trophic_levels = set(s.trophic_level for s in species_list)
    trophic_bonus = len(trophic_levels) * 2.0  # 2 points per trophic level

    # Type diversity bonus (bonus for having plants, insects, birds, mammals)
    types_present = set(s.type for s in species_list)
    type_bonus = len(types_present) * 1.5

    # Native ratio bonus
    native_count = sum(1 for s in species_list if not s.is_invasive)
    total = len(species_list)
    native_ratio = native_count / total if total > 0 else 0
    native_bonus = native_ratio * 5.0

    # Keystone species bonus
    keystone_bonus = sum(5.0 for s in species_list if s.is_keystone)

    # Park size contributes a small amount
    park_bonus = state.park_size * 0.5

    score = richness + trophic_bonus + type_bonus + native_bonus + keystone_bonus + park_bonus

    return round(score, 1)


def check_win_condition(state: GameState) -> float:
    """Check progress toward winning (national park declaration).

    Returns a float from 0.0 to 1.0 representing progress.
    The player wins when this reaches 1.0.
    """
    # Four criteria, each contributing 25%
    size_progress = min(state.park_size / WIN_PARK_SIZE, 1.0)
    bio_progress = min(state.biodiversity_score / WIN_BIODIVERSITY_SCORE, 1.0)
    birder_progress = min(state.player.birder_count / WIN_BIRDER_COUNT, 1.0)
    visitor_progress = min(state.player.total_visitors / WIN_TOTAL_VISITORS, 1.0)

    progress = (size_progress + bio_progress + birder_progress + visitor_progress) / 4.0

    return round(progress, 3)


def get_milestone_status(state: GameState) -> list[dict]:
    """Get the status of game milestones."""
    milestones = [
        {
            "id": "backyard_habitat",
            "name": "Certified Backyard Habitat",
            "description": "Have 5 species in your ecosystem",
            "achieved": len(state.active_species) >= 5,
            "requirement": "5 species",
        },
        {
            "id": "community_garden",
            "name": "Community Garden",
            "description": "Convert 3 houses to birder houses",
            "achieved": state.player.birder_count >= 3,
            "requirement": "3 birders",
        },
        {
            "id": "wildlife_corridor",
            "name": "Wildlife Corridor",
            "description": "Own 10 contiguous park tiles",
            "achieved": state.park_size >= 10,
            "requirement": "10 park tiles",
        },
        {
            "id": "important_bird_area",
            "name": "Important Bird Area",
            "description": "Have 10 bird species in your ecosystem",
            "achieved": sum(
                1
                for s in state.active_species.values()
                if s.type == SpeciesType.BIRD
            )
            >= 10,
            "requirement": "10 bird species",
        },
        {
            "id": "biodiversity_hotspot",
            "name": "Biodiversity Hotspot",
            "description": "Reach a biodiversity score of 30",
            "achieved": state.biodiversity_score >= 30,
            "requirement": "30 biodiversity score",
        },
        {
            "id": "national_park",
            "name": "National Park",
            "description": "Your park is declared a National Park!",
            "achieved": state.has_won,
            "requirement": "Meet all win conditions",
        },
    ]
    return milestones
