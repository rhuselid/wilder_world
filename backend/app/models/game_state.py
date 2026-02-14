"""Full game state model."""

from pydantic import BaseModel, Field

from .grid import Grid
from .player import Player
from .species import FoodWeb, Species


class GameState(BaseModel):
    """The complete state of a game session."""

    game_id: str = ""
    tick: int = 0
    season: str = "spring"  # spring, summer, fall, winter
    year: int = 1

    grid: Grid = Field(default_factory=Grid)
    player: Player = Field(default_factory=Player)

    # Active species in the ecosystem (keyed by species ID)
    active_species: dict[str, Species] = Field(default_factory=dict)

    # Computed scores (updated each tick)
    biodiversity_score: float = 0.0
    park_size: int = 1
    ecosystem_health: float = 0.0

    # Win condition tracking
    national_park_progress: float = 0.0  # 0.0 to 1.0
    has_won: bool = False

    # Transient message for client (e.g. "establishment_failed"); cleared on next tick
    last_event: str | None = None

    # Per-species trend and short reason (updated each tick by ecosystem)
    species_insights: dict[str, dict] = Field(default_factory=dict)  # species_id -> {"trend": "growing"|"stable"|"declining", "reason": str}
