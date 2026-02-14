"""Generate the starting game grid."""

import random

from ..config import GRID_HEIGHT, GRID_WIDTH, PARK_START_X, PARK_START_Y
from ..models.grid import Biome, Grid, Tile, TileOwnership

# Small block size so the map has fine-grained variety (not mega-blocks)
BLOCK_SIZE = 2

# Weights for non-mall blocks: residential dominant, then vacant, then parking
# (Malls are placed as distinct 2x2 structures, not random blocks.)
BLOCK_WEIGHTS = [
    ("residential", 0.58),
    ("vacant", 0.24),
    ("parking", 0.18),
]

# Number of mall "buildings" (each is a 2x2 block)
NUM_MALLS = 2

# Natural water: ocean occupies top-left corner (0,0) to (OCEAN_SIZE-1, OCEAN_SIZE-1)
OCEAN_SIZE = 3
# Beach = tiles adjacent to ocean (4-neighbor), not in ocean
# River runs along one column; river_edges set on those land tiles
RIVER_COLUMN = 6
RIVER_Y_START = 0
RIVER_Y_END = 12  # exclusive end (0..11)

# Chance per tile (non-mall) to override with a different land use for extra diversity
# (e.g. one parking tile or vacant lot in the middle of houses)
SCATTER_CHANCE = 0.07
SCATTER_OVERRIDES: dict[str, list[tuple[str, float]]] = {
    "residential": [("vacant", 0.6), ("parking", 0.4)],
    "vacant": [("residential", 0.5), ("parking", 0.5)],
    "parking": [("vacant", 0.6), ("residential", 0.4)],
}


def _pick_block_type() -> str:
    r = random.random()
    for name, weight in BLOCK_WEIGHTS:
        r -= weight
        if r <= 0:
            return name
    return "residential"


def _place_mall_blocks(
    width: int,
    height: int,
    park_x: int,
    park_y: int,
) -> set[tuple[int, int]]:
    """Choose block coordinates for mall 2x2 buildings. Returns set of (bx, by)."""
    blocks_wide = (width + BLOCK_SIZE - 1) // BLOCK_SIZE
    blocks_high = (height + BLOCK_SIZE - 1) // BLOCK_SIZE
    park_bx, park_by = park_x // BLOCK_SIZE, park_y // BLOCK_SIZE

    # Exclude blocks that overlap the ocean corner (top-left OCEAN_SIZE x OCEAN_SIZE)
    ocean_blocks = {
        (bx, by)
        for bx in range((OCEAN_SIZE + BLOCK_SIZE - 1) // BLOCK_SIZE)
        for by in range((OCEAN_SIZE + BLOCK_SIZE - 1) // BLOCK_SIZE)
    }
    candidates = [
        (bx, by)
        for bx in range(blocks_wide)
        for by in range(blocks_high)
        if (bx, by) != (park_bx, park_by) and (bx, by) not in ocean_blocks
    ]
    random.shuffle(candidates)

    chosen: set[tuple[int, int]] = set()
    for bx, by in candidates:
        if len(chosen) >= NUM_MALLS:
            break
        # Don't place malls adjacent to each other (so they read as separate buildings)
        if any(
            (bx - ax) ** 2 + (by - ay) ** 2 <= 2
            for ax, ay in chosen
        ):
            continue
        chosen.add((bx, by))
    return chosen


def _is_ocean(x: int, y: int) -> bool:
    return x < OCEAN_SIZE and y < OCEAN_SIZE


def _is_beach(x: int, y: int) -> bool:
    if _is_ocean(x, y):
        return False
    # Adjacent to ocean (4-neighbor)
    for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        if _is_ocean(x + dx, y + dy):
            return True
    return False


def _river_edges_for(x: int, y: int, height: int) -> list[str]:
    if x != RIVER_COLUMN or y < RIVER_Y_START or y >= min(height, RIVER_Y_END):
        return []
    if y == RIVER_Y_START:
        return ["s"]
    if y == min(height, RIVER_Y_END) - 1:
        return ["n"]
    return ["n", "s"]


def generate_starting_grid(
    width: int = GRID_WIDTH,
    height: int = GRID_HEIGHT,
    seed: int | None = None,
) -> Grid:
    """Generate a suburban grid with one park tile in the center.

    Land use is diverse: small blocks (2x2) of residential, vacant, and parking
    with a few distinct 2x2 mall buildings. Top-left corner has ocean and beach;
    a river runs vertically through one column.
    """
    if seed is not None:
        random.seed(seed)

    river_end = min(height, RIVER_Y_END)

    blocks_wide = (width + BLOCK_SIZE - 1) // BLOCK_SIZE
    blocks_high = (height + BLOCK_SIZE - 1) // BLOCK_SIZE

    # Place malls as distinct 2x2 structures (excluding ocean blocks)
    mall_blocks = _place_mall_blocks(width, height, PARK_START_X, PARK_START_Y)

    # Assign each small block a land-use type (residential, vacant, parking)
    block_type: list[list[str]] = []
    for by in range(blocks_high):
        row: list[str] = []
        for bx in range(blocks_wide):
            if (bx, by) in mall_blocks:
                row.append("mall")
            else:
                row.append(_pick_block_type())
        block_type.append(row)

    tiles: list[Tile] = []

    for y in range(height):
        for x in range(width):
            if x == PARK_START_X and y == PARK_START_Y:
                tiles.append(
                    Tile(
                        x=x,
                        y=y,
                        biome=Biome.MEADOW,
                        ownership=TileOwnership.PARK,
                        is_house=False,
                    )
                )
                continue

            if _is_ocean(x, y):
                tiles.append(
                    Tile(
                        x=x,
                        y=y,
                        biome=Biome.OCEAN,
                        ownership=TileOwnership.UNOWNED,
                        is_house=False,
                    )
                )
                continue

            if _is_beach(x, y):
                tiles.append(
                    Tile(
                        x=x,
                        y=y,
                        biome=Biome.BEACH,
                        ownership=TileOwnership.UNOWNED,
                        is_house=False,
                    )
                )
                continue

            bx = min(x // BLOCK_SIZE, blocks_wide - 1)
            by = min(y // BLOCK_SIZE, blocks_high - 1)
            btype = block_type[by][bx]

            # Occasional per-tile override for more organic mix (never change malls)
            if btype != "mall" and random.random() < SCATTER_CHANCE:
                overrides = SCATTER_OVERRIDES[btype]
                r = random.random()
                for override_type, weight in overrides:
                    r -= weight
                    if r <= 0:
                        btype = override_type
                        break

            if btype == "residential":
                biome = Biome.SUBURBAN_LAWN
                is_house = True
            elif btype == "parking":
                biome = Biome.PARKING_LOT
                is_house = False
            elif btype == "vacant":
                biome = Biome.VACANT_LOT
                is_house = False
            else:
                biome = Biome.MALL
                is_house = False

            river_edges = _river_edges_for(x, y, height)

            tiles.append(
                Tile(
                    x=x,
                    y=y,
                    biome=biome,
                    ownership=TileOwnership.UNOWNED,
                    is_house=is_house,
                    river_edges=river_edges,
                )
            )

    return Grid(width=width, height=height, tiles=tiles)
