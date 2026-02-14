"""Player state and resource models."""

from pydantic import BaseModel, Field


class Resources(BaseModel):
    """The player's currencies."""

    volunteer_hours: float = 15.0  # Weekly budget at game start (resets each tick)
    donations: float = 150.0  # Start with enough for one lot purchase (base + desirability)


class Player(BaseModel):
    """Full player state."""

    resources: Resources = Field(default_factory=Resources)
    birder_count: int = 0
    visitor_count: int = 0
    total_visitors: int = 0  # Lifetime visitors
    species_journal: list[str] = Field(default_factory=list)  # IDs of seen species
    milestones: list[str] = Field(default_factory=list)
    lots_purchased_this_year: int = 0  # Reset each year for MAX_LOT_PURCHASES_PER_YEAR
    campaign_goals_completed: list[str] = Field(default_factory=list)  # Campaign ids completed
    campaign_donations: dict[str, float] = Field(default_factory=dict)  # campaign_id -> total donated