/**
 * Right-side panel with game controls: tick speed, species introduction,
 * campaign goals, and quick-access actions.
 */

import { useEffect, useState } from "react";
import { useGameStore } from "../store/gameStore";
import * as api from "../api/client";
import type { Species, GameState } from "../types";
import { getSpeciesSurvivalSnippet } from "../utils/species";

/** Check if the current park has enough habitat for a species to survive. */
function canSurviveInPark(species: Species, gameState: GameState): { ok: boolean; reason?: string } {
  // Count biomes among owned tiles
  const biomeCounts: Record<string, number> = {};
  for (const tile of gameState.grid.tiles) {
    if (tile.ownership === "park" || tile.ownership === "birder_lawn") {
      biomeCounts[tile.biome] = (biomeCounts[tile.biome] || 0) + 1;
    }
  }

  // Habitat check
  if (species.required_biomes.length > 0) {
    const available = species.required_biomes.reduce(
      (sum, b) => sum + (biomeCounts[b] || 0),
      0,
    );
    if (available < species.min_total_habitat_tiles) {
      const needed = species.required_biomes.join(", ");
      return { ok: false, reason: `Need ${species.min_total_habitat_tiles} ${needed} tile(s), have ${available}` };
    }
  }

  // Food web check for non-producers
  if (!species.is_producer) {
    const activeIds = new Set(Object.keys(gameState.active_species));
    const hasPrey = species.prey_ids.some((id) => activeIds.has(id));
    if (!hasPrey) {
      return { ok: false, reason: "No prey species in ecosystem" };
    }
  }

  return { ok: true };
}

export function ActionPanel() {
  const gameState = useGameStore((s) => s.gameState);
  const speciesCatalog = useGameStore((s) => s.speciesCatalog);
  const introduceSpecies = useGameStore((s) => s.introduceSpecies);
  const campaignDonate = useGameStore((s) => s.campaignDonate);
  const doTick = useGameStore((s) => s.doTick);
  const startAutoTick = useGameStore((s) => s.startAutoTick);
  const stopAutoTick = useGameStore((s) => s.stopAutoTick);
  const tickInterval = useGameStore((s) => s.tickInterval);

  const [showSpecies, setShowSpecies] = useState(false);
  const [campaignGoals, setCampaignGoals] = useState<api.CampaignGoal[]>([]);

  useEffect(() => {
    if (!gameState?.game_id) return;
    api.getCampaignGoals(gameState.game_id).then(setCampaignGoals).catch(() => {});
  }, [gameState?.game_id, gameState?.player.campaign_goals_completed]);

  if (!gameState) return null;

  const donations = gameState.player.resources.donations;
  const activeIds = new Set(Object.keys(gameState.active_species));

  // Species available for introduction (not already active, not auto-migrate)
  const introducibleSpecies = Object.values(speciesCatalog).filter(
    (s) =>
      !activeIds.has(s.id) &&
      s.migration_type !== "invasive_present" &&
      s.introduction_cost > 0
  );

  return (
    <div className="absolute top-28 right-4 z-20 flex flex-col gap-3 w-64">
      {/* Tick Controls */}
      <div className="bg-gray-900/90 backdrop-blur rounded-lg p-3 text-white shadow-xl border border-gray-700/50">
        <h3 className="text-xs text-gray-400 uppercase tracking-wider mb-2 font-semibold">
          Time Controls
        </h3>
        <div className="flex gap-2">
          <button
            onClick={() => doTick(1)}
            className="flex-1 bg-green-700 hover:bg-green-600 text-white text-sm font-semibold rounded px-3 py-2 transition-colors"
          >
            ⏩ Tick
          </button>
          <button
            onClick={() => doTick(10)}
            className="flex-1 bg-green-800 hover:bg-green-700 text-white text-sm font-semibold rounded px-3 py-2 transition-colors"
          >
            ⏩×10
          </button>
        </div>
        <button
          onClick={() => (tickInterval ? stopAutoTick() : startAutoTick(1500))}
          className={`w-full mt-2 text-sm font-semibold rounded px-3 py-2 transition-colors ${
            tickInterval
              ? "bg-red-700 hover:bg-red-600 text-white"
              : "bg-blue-700 hover:bg-blue-600 text-white"
          }`}
        >
          {tickInterval ? "⏸ Pause Auto" : "▶️ Auto Play"}
        </button>
      </div>

      {/* Species Introduction */}
      <div className="bg-gray-900/90 backdrop-blur rounded-lg p-3 text-white shadow-xl border border-gray-700/50">
        <button
          onClick={() => setShowSpecies(!showSpecies)}
          className="w-full flex justify-between items-center text-xs text-gray-400 uppercase tracking-wider font-semibold"
        >
          <span>Introduce Species ({introducibleSpecies.length})</span>
          <span>{showSpecies ? "▲" : "▼"}</span>
        </button>

        {showSpecies && (
          <div className="mt-2 max-h-60 overflow-y-auto space-y-1">
            {introducibleSpecies.length === 0 ? (
              <p className="text-xs text-gray-500">
                All available species are in your ecosystem!
              </p>
            ) : (
              introducibleSpecies.map((sp) => {
                const viability = canSurviveInPark(sp, gameState);
                return (
                  <SpeciesRow
                    key={sp.id}
                    species={sp}
                    canAfford={donations >= sp.introduction_cost}
                    canSurvive={viability.ok}
                    survivalReason={viability.reason}
                    onIntroduce={() => introduceSpecies(sp.id)}
                  />
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Campaign Goals (donation sink) */}
      {campaignGoals.length > 0 && (
        <div className="bg-gray-900/90 backdrop-blur rounded-lg p-3 text-white shadow-xl border border-gray-700/50">
          <h3 className="text-xs text-gray-400 uppercase tracking-wider mb-2 font-semibold">
            Campaigns
          </h3>
          <div className="space-y-2">
            {campaignGoals.map((g) => (
              <div key={g.id} className="flex items-center justify-between gap-2 text-xs">
                <span className={g.completed ? "text-green-400 line-through" : ""}>
                  {g.name} — ${g.target_donations}
                </span>
                {!g.completed && (
                  <button
                    title={
                      donations < g.target_donations
                        ? `Need $${g.target_donations} in donations (have $${donations.toFixed(0)})`
                        : undefined
                    }
                    onClick={() => campaignDonate(g.id, g.target_donations)}
                    disabled={donations < g.target_donations}
                    className="bg-yellow-700 hover:bg-yellow-600 disabled:bg-gray-700 disabled:text-gray-500 text-white text-xs font-semibold rounded px-2 py-1 transition-colors"
                  >
                    Donate ${g.target_donations}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Species Count */}
      <div className="bg-gray-900/90 backdrop-blur rounded-lg p-3 text-white shadow-xl border border-gray-700/50">
        <h3 className="text-xs text-gray-400 uppercase tracking-wider mb-2 font-semibold">
          Active Species ({Object.keys(gameState.active_species).length})
        </h3>
        <div className="space-y-1 max-h-40 overflow-y-auto">
          {Object.values(gameState.active_species).map((sp) => (
            <div key={sp.id} className="flex justify-between text-xs">
              <span
                title={getSpeciesSurvivalSnippet(sp)}
                className={`${sp.is_invasive ? "text-red-400" : "text-green-300"} cursor-help`}
              >
                {sp.name}
                {sp.is_invasive && " ⚠"}
              </span>
              <span className="text-gray-500">
                pop: {sp.population}/{sp.max_population}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SpeciesRow({
  species,
  canAfford,
  canSurvive,
  survivalReason,
  onIntroduce,
}: {
  species: Species;
  canAfford: boolean;
  canSurvive: boolean;
  survivalReason?: string;
  onIntroduce: () => void;
}) {
  const typeIcons: Record<string, string> = {
    plant: "🌱",
    insect: "🦋",
    fish: "🐟",
    amphibian: "🐸",
    reptile: "🐍",
    bird: "🐦",
    bat: "🦇",
    mammal: "🦊",
  };

  const enabled = canAfford && canSurvive;
  const disabledTitle = !enabled
    ? [
        !canSurvive && survivalReason,
        !canAfford && `Need $${species.introduction_cost} in donations`,
      ]
        .filter(Boolean)
        .join(". ")
    : undefined;

  return (
    <div className="relative group">
      <button
        title={enabled ? getSpeciesSurvivalSnippet(species) : disabledTitle}
        onClick={onIntroduce}
        disabled={!enabled}
        className={`w-full flex items-center justify-between rounded px-2 py-1.5 text-xs text-left transition-colors ${
          enabled
            ? "bg-gray-700 hover:bg-gray-600 text-white"
            : "bg-gray-800 text-gray-600 cursor-not-allowed"
        }`}
      >
        <span>
          {typeIcons[species.type] ?? "❓"} {species.name}
        </span>
        <span className={enabled ? "text-yellow-400" : "text-gray-600"}>
          ${species.introduction_cost}
        </span>
      </button>
      {!canSurvive && survivalReason && (
        <div className="hidden group-hover:block absolute z-30 bottom-full left-0 mb-1 px-2 py-1 bg-gray-800 border border-gray-600 rounded text-[10px] text-red-300 whitespace-nowrap shadow-lg">
          ⚠ {survivalReason}
        </div>
      )}
    </div>
  );
}
