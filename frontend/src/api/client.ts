/**
 * API client for communicating with the FastAPI backend.
 * All requests go through the Vite proxy at /api → localhost:8000.
 */

import type { GameState, Milestone, Species } from "../types";

const BASE = "/api";

async function json<T>(resp: Response): Promise<T> {
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(body.detail ?? `HTTP ${resp.status}`);
  }
  return resp.json() as Promise<T>;
}

// ── Game lifecycle ──────────────────────────────────────────────────

export async function createGame(seed?: number): Promise<GameState> {
  const url = seed != null ? `${BASE}/game/new?seed=${seed}` : `${BASE}/game/new`;
  return json<GameState>(await fetch(url, { method: "POST" }));
}

export async function getGame(gameId: string): Promise<GameState> {
  return json<GameState>(await fetch(`${BASE}/game/${gameId}`));
}

// ── Tick ────────────────────────────────────────────────────────────

export async function tick(gameId: string, numTicks = 1): Promise<GameState> {
  return json<GameState>(
    await fetch(`${BASE}/action/tick`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game_id: gameId, num_ticks: numTicks }),
    })
  );
}

// ── Player actions ──────────────────────────────────────────────────

export async function buyLot(
  gameId: string,
  x: number,
  y: number
): Promise<GameState> {
  return json<GameState>(
    await fetch(`${BASE}/action/buy-lot`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game_id: gameId, x, y }),
    })
  );
}

export async function changeBiome(
  gameId: string,
  x: number,
  y: number,
  newBiome: string
): Promise<GameState> {
  return json<GameState>(
    await fetch(`${BASE}/action/change-biome`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game_id: gameId, x, y, new_biome: newBiome }),
    })
  );
}

export async function introduceSpecies(
  gameId: string,
  speciesId: string
): Promise<GameState> {
  return json<GameState>(
    await fetch(`${BASE}/action/introduce-species`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game_id: gameId, species_id: speciesId }),
    })
  );
}

export async function improveTile(
  gameId: string,
  x: number,
  y: number,
  improvement: string
): Promise<GameState> {
  return json<GameState>(
    await fetch(`${BASE}/action/improve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game_id: gameId, x, y, improvement }),
    })
  );
}

export async function maintainTile(
  gameId: string,
  x: number,
  y: number
): Promise<GameState> {
  return json<GameState>(
    await fetch(`${BASE}/action/maintain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game_id: gameId, x, y }),
    })
  );
}

export async function campaignDonate(
  gameId: string,
  campaignId: string,
  amount: number
): Promise<GameState> {
  return json<GameState>(
    await fetch(`${BASE}/action/campaign-donate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game_id: gameId, campaign_id: campaignId, amount }),
    })
  );
}

// ── Data queries ────────────────────────────────────────────────────

export interface LotCostResult {
  cost: number;
  can_afford: boolean;
  is_adjacent: boolean;
  lots_remaining_this_year?: number;
}

export async function getLotCost(
  gameId: string,
  x: number,
  y: number
): Promise<LotCostResult> {
  return json(await fetch(`${BASE}/action/lot-cost/${gameId}/${x}/${y}`));
}

export interface CampaignGoal {
  id: string;
  name: string;
  target_donations: number;
  completed: boolean;
}

export async function getCampaignGoals(
  gameId: string
): Promise<CampaignGoal[]> {
  return json(await fetch(`${BASE}/action/campaign-goals/${gameId}`));
}

export async function getMilestones(gameId: string): Promise<Milestone[]> {
  return json<Milestone[]>(await fetch(`${BASE}/action/milestones/${gameId}`));
}

export async function getSpeciesCatalog(): Promise<Record<string, Species>> {
  return json<Record<string, Species>>(await fetch(`${BASE}/game/data/species`));
}

export async function getBiomes(): Promise<Record<string, unknown>> {
  return json(await fetch(`${BASE}/game/data/biomes`));
}

// ── Food web (static data) ───────────────────────────────────────────

export interface FoodWebEdge {
  prey_id: string;
  predator_id: string;
  strength: number;
}

export interface FoodWebData {
  edges: FoodWebEdge[];
}

export async function getFoodWeb(): Promise<FoodWebData> {
  return json<FoodWebData>(await fetch(`${BASE}/game/data/food-web`));
}
