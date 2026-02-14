"""Species and food web models."""

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class SpeciesType(str, Enum):
    """Major species categories."""

    PLANT = "plant"
    INSECT = "insect"
    FISH = "fish"
    AMPHIBIAN = "amphibian"
    REPTILE = "reptile"
    BIRD = "bird"
    BAT = "bat"
    MAMMAL = "mammal"


class MigrationType(str, Enum):
    """How a species enters the ecosystem."""

    AUTO_COMMON = "auto_common"  # Shows up on its own when conditions are right
    MANUAL = "manual"  # Must be introduced by the player (costs donations)
    INVASIVE_PRESENT = "invasive_present"  # Starts in the ecosystem already


class ConservationStatus(str, Enum):
    """IUCN-inspired conservation status."""

    LEAST_CONCERN = "least_concern"
    NEAR_THREATENED = "near_threatened"
    VULNERABLE = "vulnerable"
    ENDANGERED = "endangered"
    INVASIVE = "invasive"


class Species(BaseModel):
    """A species that can exist in the ecosystem."""

    id: str
    name: str
    scientific_name: str
    type: SpeciesType
    migration_type: MigrationType = MigrationType.MANUAL
    conservation_status: ConservationStatus = ConservationStatus.LEAST_CONCERN

    # Habitat requirements
    required_biomes: list[str] = Field(default_factory=list)
    min_contiguous_tiles: int = 1
    min_total_habitat_tiles: int = 1

    # Food web
    prey_ids: list[str] = Field(default_factory=list)
    is_producer: bool = False  # Plants are producers
    trophic_level: int = 1  # 1=producer, 2=primary consumer, etc.

    # Invasive properties
    is_invasive: bool = False
    suppresses: list[str] = Field(default_factory=list)  # Species IDs this suppresses

    # Game balance
    introduction_cost: float = 100.0  # Donation cost to introduce
    is_keystone: bool = False

    # Educational content
    description: str = ""
    fun_fact: str = ""
    eco_tip: str = ""
    diet: str = ""

    # Population tracking
    population: int = 0
    max_population: int = 10


class FoodWebEdge(BaseModel):
    """A predator-prey relationship in the food web."""

    prey_id: str
    predator_id: str
    strength: float = 1.0  # How important this relationship is


class FoodWeb(BaseModel):
    """The full food web graph."""

    edges: list[FoodWebEdge] = Field(default_factory=list)

    def get_prey(self, predator_id: str) -> list[str]:
        """Get all prey IDs for a given predator."""
        return [e.prey_id for e in self.edges if e.predator_id == predator_id]

    def get_predators(self, prey_id: str) -> list[str]:
        """Get all predator IDs for a given prey."""
        return [e.predator_id for e in self.edges if e.prey_id == prey_id]

    def has_prey_available(
        self, predator_id: str, active_species_ids: set[str]
    ) -> bool:
        """Check if a predator has at least one active prey species."""
        prey = self.get_prey(predator_id)
        if not prey:
            return True  # Producers or species with no prey requirements
        return any(p in active_species_ids for p in prey)

    def get_prey_strength(self, predator_id: str, active_species_ids: set[str]) -> float:
        """Total strength of prey links to active prey (for growth bonus)."""
        total = 0.0
        for e in self.edges:
            if e.predator_id == predator_id and e.prey_id in active_species_ids:
                total += e.strength
        return total
