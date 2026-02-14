"""Game balance constants and configuration."""

# --- Grid ---
GRID_WIDTH = 12
GRID_HEIGHT = 12
PARK_START_X = 5
PARK_START_Y = 5

# --- Economy (volunteer hours accrue to a cap) ---
# Weekly volunteer budget = base + contribution from birders (diminishing returns)
# Hours ACCRUE each tick up to VOLUNTEER_CAP_MULTIPLIER * weekly budget (e.g. 2.5x)
VOLUNTEER_BUDGET_BASE_PER_TICK = 3.0  # Hours per week with no birders
VOLUNTEER_HOURS_PER_BIRDER_FIRST = 2.0  # Effective hours from first birder
VOLUNTEER_BIRDER_DIMINISHING_EXP = 0.6  # sqrt-like: nth birder adds less (hours ~ n^exp)
VOLUNTEER_BUDGET_MAX_PER_TICK = 25.0  # Cap on weekly budget
VOLUNTEER_CAP_MULTIPLIER = 2.5  # Max banked hours = this * weekly budget (accrue to save for big actions)

DONATIONS_PER_VISITOR_PER_TICK = 0.2
DONATIONS_PER_BIRDER_PER_TICK = 0.3
BASE_VISITOR_RATE = 0.1  # Base visitors per tick per biodiversity point

# Visitor/birder income scaling: scale donations by park size so tiny park doesn't out-earn
DONATION_PARK_SIZE_FLOOR = 5  # Park size below which donation scaling is reduced
DONATION_SCALE_BY_PARK = 0.03  # Extra donation factor per park tile (1 + park_size * this)

# --- Birder conversion (staged + cap) ---
BIRDER_CONVERSION_RATE = 0.002
MAX_BIRDER_CONVERSION_PER_TICK = 1
# Staged: later conversions require higher park quality
BIRDER_CONVERSION_MIN_SPECIES_FOR_LATE = 5  # After 3 birders, need this many species
BIRDER_CONVERSION_LATE_THRESHOLD = 3  # Birder count above which min species applies
BIRDER_CAP_PER_ADJACENT_HOUSE = 1  # Max birders = (adjacent residential tiles) * this; 1 = cap at # of adjacent houses
BIRDER_CAP_MIN = 8  # Minimum cap so early game isn't stuck

# --- Costs ---
BASE_LOT_COST = 100.0
LOT_COST_DISTANCE_MULTIPLIER = 1.5
LOT_COST_DESIRABILITY_MULTIPLIER = 1.2  # Extra cost if lot is adjacent to water/woods
MAX_LOT_PURCHASES_PER_YEAR = 6  # Limit expansion pace (None = no limit)

# Volunteer hour costs for landscape actions (weekly budget spend)
BIOME_CHANGE_COSTS: dict[str, float] = {
    "woods": 15.0,
    "meadow": 8.0,
    "wetland": 20.0,
    "garden": 5.0,
    "native_garden": 10.0,
    "pond": 25.0,
}

# Maintenance cost per tick (deducted from weekly budget automatically per habitat tile)
BIOME_MAINTENANCE_PER_TICK: dict[str, float] = {
    "woods": 0.4,
    "meadow": 0.25,
    "wetland": 0.5,
    "garden": 0.2,
    "native_garden": 0.3,
    "pond": 0.6,
    "vacant_lot": 0.0,  # Degraded state, no upkeep
    "ocean": 0.0,  # Terrain, not player-built
    "beach": 0.0,
}

# Degradation: habitat tiles gain degradation each tick; at threshold they step down
DEGRADATION_PER_TICK = 0.5  # Per habitat tile per tick
DEGRADATION_THRESHOLD = 15  # When counter >= this, tile degrades one step
DEGRADATION_DETRASH_MULTIPLIER = 0.2  # When detrash improvement present, degradation greatly slowed
# Adjacency: stress neighbors (parking/mall/lawn) increase rate; same-biome neighbors decrease it (contiguous bonus)
DEGRADATION_STRESS_NEIGHBOR_BIOMES = ("parking_lot", "mall", "suburban_lawn")
DEGRADATION_STRESS_MULT_PER_NEIGHBOR = 0.25  # e.g. 2 stress neighbors -> 1.5x rate
DEGRADATION_CONTIGUOUS_MULT_PER_NEIGHBOR = 0.12  # each same-biome neighbor reduces rate
DEGRADATION_MULT_MIN = 0.4
DEGRADATION_MULT_MAX = 2.0
DEGRADATION_CHAIN: dict[str, str] = {
    "woods": "meadow",
    "meadow": "vacant_lot",
    "wetland": "meadow",
    "pond": "wetland",
    "garden": "meadow",
    "native_garden": "meadow",
}
MAINTAIN_TILE_COST = 4.0  # Volunteer hours to reset degradation on one tile

# Improvement costs (volunteer hours from weekly budget); some are recurring
IMPROVEMENT_COSTS: dict[str, float] = {
    "detrash": 3.0,
    "remove_invasives": 8.0,
    "plant_natives": 6.0,
    "clear_cut_meadow": 10.0,
    "install_birdhouse": 4.0,
    "install_bat_box": 4.0,
}
# Improvements that must be repeated every N ticks or invasives resurge
IMPROVEMENT_RECURRING_INTERVAL: dict[str, int] = {
    "remove_invasives": 12,
}
# Biome restrictions: which improvements are available on which biomes
IMPROVEMENT_BIOME_ALLOWED: dict[str, list[str]] = {
    "install_birdhouse": ["woods", "native_garden", "meadow"],
    "install_bat_box": ["woods", "native_garden"],
    "plant_natives": ["meadow", "vacant_lot", "woods", "native_garden", "garden"],
    "clear_cut_meadow": ["meadow"],
    "remove_invasives": ["meadow", "woods", "native_garden", "garden", "wetland"],
    "detrash": ["vacant_lot", "meadow", "woods", "parking_lot", "suburban_lawn"],
}

# Birdhouse / bat box: extra growth and higher migration chance when habitat has structure
BIRDHOUSE_BIRD_GROWTH_BONUS = 1
BIRDHOUSE_MIGRATION_CHANCE = 0.55
BAT_BOX_BAT_GROWTH_BONUS = 1
BAT_BOX_MIGRATION_CHANCE = 0.55

# Plant Natives: species IDs that can be added as ground cover (native, non-invasive plants)
NATIVE_GROUND_COVER_SPECIES_IDS = ["milkweed", "black_eyed_susan", "switchgrass"]

# Campaign goals (donation sink, optional)
CAMPAIGN_GOALS: list[dict] = [
    {"id": "watershed", "name": "Watershed project", "target_donations": 300.0, "unlocks": []},
    {"id": "education", "name": "Education center", "target_donations": 500.0, "unlocks": []},
]

# Visitor appeal by biome (multiplier for visitor draw)
BIOME_VISITOR_APPEAL: dict[str, float] = {
    "woods": 1.3,
    "meadow": 1.0,
    "wetland": 1.2,
    "pond": 1.4,
    "garden": 0.9,
    "native_garden": 1.1,
    "suburban_lawn": 0.5,
    "vacant_lot": 0.3,
    "parking_lot": 0.2,
    "mall": 0.2,
    "ocean": 1.2,
    "beach": 1.3,
}

# Carrying capacity: habitat quality per biome for species (relative weight)
BIOME_CAPACITY_WEIGHT: dict[str, float] = {
    "woods": 1.5,
    "meadow": 1.0,
    "wetland": 1.2,
    "pond": 1.3,
    "native_garden": 1.1,
    "garden": 0.8,
    "vacant_lot": 0.5,
    "ocean": 1.0,
    "beach": 1.1,
}

# Invasive pressure: invasives gain population each tick unless controlled
INVASIVE_GROWTH_PER_TICK = 0.5  # Population gain per tick when no control
INVASIVE_CONTROL_TICKS = 8  # Ticks after remove_invasives before invasives can grow again (per tile)

# Species introduction risk: chance to fail if habitat is borderline
SPECIES_INTRODUCTION_FAIL_CHANCE_BASE = 0.1
SPECIES_INTRODUCTION_FAIL_HABITAT_MARGIN = 2  # If habitat tiles barely above min, use higher fail chance

# --- Ticks ---
TICKS_PER_SEASON = 30
SEASONS = ["spring", "summer", "fall", "winter"]

# --- Ecosystem dynamics (resource competition, predation, seasons) ---
# Density-dependent growth: growth scales by headroom so populations approach capacity gradually
# and can dip below then recover. Factor applied: max(0, 1 - pop/capacity)^DENSITY_DEPENDENCE_EXPONENT
DENSITY_DEPENDENCE_EXPONENT = 0.7  # < 1 = softer taper near capacity

# Predation: each predator consumes prey; prey lose this much "growth" per predator pop per edge strength
PREDATION_DRAIN_PER_UNIT = 0.15  # Prey net growth reduced by (predator_pop * edge_strength * this)

# Consumer competition: when many predators share the same prey, each gets less growth
# Predator growth scaled by: prey_availability / (1 + COMPETITION_FACTOR * total_predator_pop_on_prey)
PREDATOR_COMPETITION_FACTOR = 0.08

# Seasonal growth modifiers (add to base growth per tick)
SEASONAL_GROWTH_MODIFIER: dict[str, float] = {
    "spring": 0.5,   # Recovery / breeding
    "summer": 0.3,
    "fall": -0.2,
    "winter": -0.5,  # Stress for consumers; producers flat or slight penalty
}

# Light stochasticity: growth += random in [-GROWTH_NOISE, +GROWTH_NOISE] before applying
GROWTH_NOISE = 0.4

# When over capacity (e.g. habitat shrank), decline per tick so population tracks capacity
OVER_CAPACITY_DECLINE_PER_TICK = 1

# --- Win condition ---
WIN_PARK_SIZE = 40  # Number of park tiles needed
WIN_BIODIVERSITY_SCORE = 50.0
WIN_BIRDER_COUNT = 30
WIN_TOTAL_VISITORS = 1000

# --- Species migration ---
AUTO_MIGRATION_CHECK_INTERVAL = 5  # Check every N ticks
SPECIES_INTRODUCTION_BASE_COST = 100.0
