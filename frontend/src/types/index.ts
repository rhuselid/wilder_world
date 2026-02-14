/** Mirrors backend Pydantic models. */

export type Biome =
  | "suburban_lawn"
  | "vacant_lot"
  | "parking_lot"
  | "mall"
  | "woods"
  | "meadow"
  | "wetland"
  | "garden"
  | "native_garden"
  | "pond"
  | "ocean"
  | "beach";

export type TileOwnership = "unowned" | "park" | "birder_lawn";

export type SpeciesType =
  | "plant"
  | "insect"
  | "fish"
  | "amphibian"
  | "reptile"
  | "bird"
  | "bat"
  | "mammal";

export type MigrationType = "auto_common" | "manual" | "invasive_present";

export type ConservationStatus =
  | "least_concern"
  | "near_threatened"
  | "vulnerable"
  | "endangered"
  | "invasive";

/** Which tile edges have river flow: "n" | "s" | "e" | "w". */
export type RiverEdge = "n" | "s" | "e" | "w";

export interface Tile {
  x: number;
  y: number;
  biome: Biome;
  ownership: TileOwnership;
  improvements: string[];
  species_ids: string[];
  ground_cover_species_ids?: string[];
  is_house: boolean;
  is_birder_house: boolean;
  degradation?: number;
  improvement_tick?: Record<string, number>;
  /** River passes through part of this tile; list of edge names where river enters/exits. */
  river_edges?: string[];
}

export interface Grid {
  width: number;
  height: number;
  tiles: Tile[];
}

export interface Resources {
  volunteer_hours: number;
  donations: number;
}

export interface Player {
  resources: Resources;
  birder_count: number;
  visitor_count: number;
  total_visitors: number;
  species_journal: string[];
  milestones: string[];
  lots_purchased_this_year?: number;
  campaign_goals_completed?: string[];
  campaign_donations?: Record<string, number>;
}

export interface Species {
  id: string;
  name: string;
  scientific_name: string;
  type: SpeciesType;
  migration_type: MigrationType;
  conservation_status: ConservationStatus;
  required_biomes: string[];
  min_contiguous_tiles: number;
  min_total_habitat_tiles: number;
  prey_ids: string[];
  is_producer: boolean;
  trophic_level: number;
  is_invasive: boolean;
  suppresses: string[];
  introduction_cost: number;
  is_keystone: boolean;
  max_population: number;
  population: number;
  description: string;
  fun_fact: string;
  eco_tip: string;
  diet: string;
}

/** Per-species trend and short reason (from backend each tick). */
export interface SpeciesInsight {
  trend: "growing" | "stable" | "declining";
  reason: string;
}

export interface GameState {
  game_id: string;
  tick: number;
  season: string;
  year: number;
  grid: Grid;
  player: Player;
  active_species: Record<string, Species>;
  biodiversity_score: number;
  park_size: number;
  ecosystem_health: number;
  national_park_progress: number;
  has_won: boolean;
  last_event?: string | null;
  /** Per-species trend and reason for UI. */
  species_insights?: Record<string, SpeciesInsight>;
}

export interface BiomeInfo {
  name: string;
  description: string;
  color: string;
  supports_species: boolean;
  eco_tip: string;
}

export interface Milestone {
  id: string;
  name: string;
  description: string;
  achieved: boolean;
  requirement: string;
}

/** Biome color map used by the grid renderer. */
export const BIOME_COLORS: Record<Biome, number> = {
  suburban_lawn: 0x7ec850,
  vacant_lot: 0xc4a656,
  parking_lot: 0x666666,
  mall: 0x999999,
  woods: 0x2d6a1e,
  meadow: 0xa8c256,
  wetland: 0x4a8c6f,
  garden: 0xe07040,
  native_garden: 0xd4a030,
  pond: 0x3a7cbd,
  ocean: 0x1a5a8a,
  beach: 0xe8d4a0,
};

/** Player-buildable biomes and their volunteer-hour costs. */
export const BIOME_CHANGE_COSTS: Partial<Record<Biome, number>> = {
  woods: 15,
  meadow: 8,
  wetland: 20,
  garden: 5,
  native_garden: 10,
  pond: 25,
};
