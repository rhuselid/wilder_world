"""Load static game data from JSON files."""

import json
from pathlib import Path

from ..models.species import FoodWeb, FoodWebEdge, Species

DATA_DIR = Path(__file__).parent


def load_species() -> dict[str, Species]:
    """Load all species from the species.json data file."""
    with open(DATA_DIR / "species.json", "r") as f:
        data = json.load(f)

    species_dict: dict[str, Species] = {}
    for entry in data["species"]:
        species = Species(**entry)
        species_dict[species.id] = species

    return species_dict


def load_food_web() -> FoodWeb:
    """Load the food web from the food_web.json data file."""
    with open(DATA_DIR / "food_web.json", "r") as f:
        data = json.load(f)

    edges = [FoodWebEdge(**e) for e in data["edges"]]
    return FoodWeb(edges=edges)


def load_biomes() -> dict:
    """Load biome definitions from the biomes.json data file."""
    with open(DATA_DIR / "biomes.json", "r") as f:
        data = json.load(f)
    return data["biomes"]
