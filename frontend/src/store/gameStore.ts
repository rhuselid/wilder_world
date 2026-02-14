/**
 * Zustand store – single source of truth for the client-side game state.
 */

import { create } from "zustand";
import type { GameState, Tile, Species, Biome } from "../types";
import * as api from "../api/client";
import { triggerEcoTip } from "../components/EcoTip";

export interface GameStore {
  // ── State ───────────────────────────────────────────────────────
  gameState: GameState | null;
  selectedTile: Tile | null;
  speciesCatalog: Record<string, Species>;
  tickInterval: ReturnType<typeof setInterval> | null;
  isLoading: boolean;
  error: string | null;

  // ── Actions ─────────────────────────────────────────────────────
  startNewGame: (seed?: number) => Promise<void>;
  selectTile: (tile: Tile | null) => void;
  doTick: (numTicks?: number) => Promise<void>;
  buyLot: (x: number, y: number) => Promise<void>;
  changeBiome: (x: number, y: number, biome: Biome) => Promise<void>;
  introduceSpecies: (speciesId: string) => Promise<void>;
  improveTile: (x: number, y: number, improvement: string) => Promise<void>;
  maintainTile: (x: number, y: number) => Promise<void>;
  campaignDonate: (campaignId: string, amount: number) => Promise<void>;
  startAutoTick: (intervalMs?: number) => void;
  stopAutoTick: () => void;
  loadSpeciesCatalog: () => Promise<void>;
}

export const useGameStore = create<GameStore>((set, get) => ({
  gameState: null,
  selectedTile: null,
  speciesCatalog: {},
  tickInterval: null,
  isLoading: false,
  error: null,

  startNewGame: async (seed?: number) => {
    set({ isLoading: true, error: null });
    try {
      const state = await api.createGame(seed);
      set({ gameState: state, isLoading: false, selectedTile: null });
    } catch (e: any) {
      set({ error: e.message, isLoading: false });
    }
  },

  selectTile: (tile) => set({ selectedTile: tile }),

  doTick: async (numTicks = 1) => {
    const { gameState } = get();
    if (!gameState) return;
    try {
      const state = await api.tick(gameState.game_id, numTicks);
      // Preserve selected tile reference by updating from new state
      const selected = get().selectedTile;
      let newSelected: Tile | null = null;
      if (selected) {
        newSelected =
          state.grid.tiles.find(
            (t) => t.x === selected.x && t.y === selected.y
          ) ?? null;
      }
      set({ gameState: state, selectedTile: newSelected });
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  buyLot: async (x, y) => {
    const { gameState } = get();
    if (!gameState) return;
    set({ error: null });
    try {
      const state = await api.buyLot(gameState.game_id, x, y);
      set({ gameState: state });
      triggerEcoTip("buy_lot");
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  changeBiome: async (x, y, biome) => {
    const { gameState } = get();
    if (!gameState) return;
    set({ error: null });
    try {
      const state = await api.changeBiome(gameState.game_id, x, y, biome);
      const newSelected =
        state.grid.tiles.find((t) => t.x === x && t.y === y) ?? null;
      set({ gameState: state, selectedTile: newSelected });
      triggerEcoTip(biome);
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  introduceSpecies: async (speciesId) => {
    const { gameState } = get();
    if (!gameState) return;
    set({ error: null });
    try {
      const state = await api.introduceSpecies(gameState.game_id, speciesId);
      set({ gameState: state });
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  improveTile: async (x, y, improvement) => {
    const { gameState } = get();
    if (!gameState) return;
    set({ error: null });
    try {
      const state = await api.improveTile(
        gameState.game_id,
        x,
        y,
        improvement
      );
      const newSelected =
        state.grid.tiles.find((t) => t.x === x && t.y === y) ?? null;
      set({ gameState: state, selectedTile: newSelected });
      triggerEcoTip(improvement);
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  maintainTile: async (x, y) => {
    const { gameState } = get();
    if (!gameState) return;
    set({ error: null });
    try {
      const state = await api.maintainTile(gameState.game_id, x, y);
      const newSelected =
        state.grid.tiles.find((t) => t.x === x && t.y === y) ?? null;
      set({ gameState: state, selectedTile: newSelected });
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  campaignDonate: async (campaignId, amount) => {
    const { gameState } = get();
    if (!gameState) return;
    set({ error: null });
    try {
      const state = await api.campaignDonate(
        gameState.game_id,
        campaignId,
        amount
      );
      set({ gameState: state });
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  startAutoTick: (intervalMs = 2000) => {
    const existing = get().tickInterval;
    if (existing) clearInterval(existing);
    const id = setInterval(() => {
      get().doTick(1);
    }, intervalMs);
    set({ tickInterval: id });
  },

  stopAutoTick: () => {
    const id = get().tickInterval;
    if (id) clearInterval(id);
    set({ tickInterval: null });
  },

  loadSpeciesCatalog: async () => {
    try {
      const catalog = await api.getSpeciesCatalog();
      set({ speciesCatalog: catalog });
    } catch (e: any) {
      console.error("Failed to load species catalog:", e);
    }
  },
}));
