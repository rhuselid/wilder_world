"""Grid, Tile, and Biome models for the game world."""

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class Biome(str, Enum):
    """Biome types that a tile can have."""

    SUBURBAN_LAWN = "suburban_lawn"
    VACANT_LOT = "vacant_lot"
    PARKING_LOT = "parking_lot"
    MALL = "mall"
    WOODS = "woods"
    MEADOW = "meadow"
    WETLAND = "wetland"
    GARDEN = "garden"
    NATIVE_GARDEN = "native_garden"
    POND = "pond"
    # Natural water features (terrain, not player-buildable)
    OCEAN = "ocean"
    BEACH = "beach"


class TileOwnership(str, Enum):
    """Who controls a tile."""

    UNOWNED = "unowned"
    PARK = "park"
    BIRDER_LAWN = "birder_lawn"


# Which biomes the player can transform tiles into
PLAYER_BUILDABLE_BIOMES = {
    Biome.WOODS,
    Biome.MEADOW,
    Biome.WETLAND,
    Biome.GARDEN,
    Biome.NATIVE_GARDEN,
    Biome.POND,
}

# Biomes that represent "natural" habitat for species
NATURAL_BIOMES = {
    Biome.WOODS,
    Biome.MEADOW,
    Biome.WETLAND,
    Biome.NATIVE_GARDEN,
    Biome.POND,
    Biome.BEACH,
}


class Tile(BaseModel):
    """A single tile on the game grid."""

    x: int
    y: int
    biome: Biome = Biome.SUBURBAN_LAWN
    ownership: TileOwnership = TileOwnership.UNOWNED
    improvements: list[str] = Field(default_factory=list)
    species_ids: list[str] = Field(default_factory=list)
    ground_cover_species_ids: list[str] = Field(default_factory=list)
    is_house: bool = False
    is_birder_house: bool = False
    degradation: float = 0.0  # Increases each tick; at threshold tile degrades (biome steps down)
    improvement_tick: dict[str, int] = Field(default_factory=dict)  # improvement_id -> tick when applied (for recurring)
    # River runs through part of this tile; list of edge names ("n","s","e","w") where river enters/exits
    river_edges: list[str] = Field(default_factory=list)


class Grid(BaseModel):
    """The game world grid."""

    width: int = 12
    height: int = 12
    tiles: list[Tile] = Field(default_factory=list)

    def get_tile(self, x: int, y: int) -> Optional[Tile]:
        """Get tile at coordinates, or None if out of bounds."""
        for tile in self.tiles:
            if tile.x == x and tile.y == y:
                return tile
        return None

    def get_adjacent_tiles(self, x: int, y: int) -> list[Tile]:
        """Get tiles adjacent to the given coordinates (4-directional)."""
        adjacent = []
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            tile = self.get_tile(x + dx, y + dy)
            if tile is not None:
                adjacent.append(tile)
        return adjacent

    def get_park_tiles(self) -> list[Tile]:
        """Get all tiles owned by the park."""
        return [t for t in self.tiles if t.ownership == TileOwnership.PARK]

    def get_birder_tiles(self) -> list[Tile]:
        """Get all birder lawn tiles."""
        return [t for t in self.tiles if t.ownership == TileOwnership.BIRDER_LAWN]

    def get_habitat_tiles(self) -> list[Tile]:
        """Get all tiles that count as habitat (park + birder lawns)."""
        return [
            t
            for t in self.tiles
            if t.ownership in (TileOwnership.PARK, TileOwnership.BIRDER_LAWN)
        ]

    def count_contiguous_biome(self, x: int, y: int, biomes: set[Biome]) -> int:
        """Count contiguous tiles of the given biome types using flood fill."""
        start = self.get_tile(x, y)
        if start is None or start.biome not in biomes:
            return 0

        visited: set[tuple[int, int]] = set()
        stack = [(x, y)]
        count = 0

        while stack:
            cx, cy = stack.pop()
            if (cx, cy) in visited:
                continue
            tile = self.get_tile(cx, cy)
            if tile is None or tile.biome not in biomes:
                continue
            visited.add((cx, cy))
            count += 1
            for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                stack.append((cx + dx, cy + dy))

        return count
