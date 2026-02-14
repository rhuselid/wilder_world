/**
 * Panel that shows details about the currently selected tile
 * and available actions for it.
 */

import { useGameStore } from "../store/gameStore";
import type { Biome } from "../types";
import { BIOME_CHANGE_COSTS } from "../types";
import { getSpeciesSurvivalSnippet } from "../utils/species";

const BIOME_DISPLAY: Record<string, string> = {
  suburban_lawn: "Suburban Lawn",
  vacant_lot: "Vacant Lot",
  parking_lot: "Parking Lot",
  mall: "Shopping Mall",
  woods: "Woodland",
  meadow: "Meadow",
  wetland: "Wetland",
  garden: "Garden",
  native_garden: "Native Garden",
  pond: "Pond",
  ocean: "Ocean",
  beach: "Beach",
};

const IMPROVEMENT_NAMES: Record<string, string> = {
  detrash: "Clean Up Trash",
  remove_invasives: "Remove Invasive Plants",
  plant_natives: "Plant Natives",
  clear_cut_meadow: "Clear-cut for Meadow",
  install_birdhouse: "Install Birdhouse",
  install_bat_box: "Install Bat Box",
};

const IMPROVEMENT_COSTS: Record<string, number> = {
  detrash: 3,
  remove_invasives: 8,
  plant_natives: 6,
  clear_cut_meadow: 10,
  install_birdhouse: 4,
  install_bat_box: 4,
};

const IMPROVEMENT_TOOLTIPS: Record<string, string> = {
  detrash: "Greatly slows degradation on this tile.",
  remove_invasives: "Reduces invasive species population and slows their regrowth for a while.",
  plant_natives: "Adds random native ground cover plants to this tile.",
  clear_cut_meadow: "Coming soon: this improvement is not yet implemented.",
  install_birdhouse: "Increases bird reproduction on this tile and makes new bird species more likely to migrate in.",
  install_bat_box: "Increases bat reproduction on this tile and makes bats more likely to migrate in.",
};

export function TileInspector() {
  const selectedTile = useGameStore((s) => s.selectedTile);
  const gameState = useGameStore((s) => s.gameState);
  const buyLot = useGameStore((s) => s.buyLot);
  const changeBiome = useGameStore((s) => s.changeBiome);
  const improveTile = useGameStore((s) => s.improveTile);
  const maintainTile = useGameStore((s) => s.maintainTile);
  const selectTile = useGameStore((s) => s.selectTile);
  const error = useGameStore((s) => s.error);

  if (!selectedTile || !gameState) return null;

  const isOwned =
    selectedTile.ownership === "park" ||
    selectedTile.ownership === "birder_lawn";

  // Check if adjacent to owned land (for buying)
  const adjacentToOwned =
    selectedTile.ownership === "unowned" &&
    gameState.grid.tiles.some(
      (t) =>
        (t.ownership === "park" || t.ownership === "birder_lawn") &&
        Math.abs(t.x - selectedTile.x) + Math.abs(t.y - selectedTile.y) === 1
    );

  const vol = gameState.player.resources.volunteer_hours;
  const don = gameState.player.resources.donations;

  return (
    <div className="absolute bottom-4 left-4 z-20 bg-gray-900/90 backdrop-blur rounded-lg p-4 text-white shadow-xl border border-gray-700/50 w-80 max-h-[70vh] overflow-y-auto">
      {/* Header */}
      <div className="flex justify-between items-start mb-3">
        <div>
          <h3 className="text-base font-bold">
            {BIOME_DISPLAY[selectedTile.biome] ?? selectedTile.biome}
          </h3>
          <p className="text-xs text-gray-400">
            ({selectedTile.x}, {selectedTile.y}) &middot;{" "}
            {selectedTile.ownership === "park"
              ? "🏞️ Park"
              : selectedTile.ownership === "birder_lawn"
              ? "🏡 Birder Lawn"
              : "Unowned"}
          </p>
        </div>
        <button
          onClick={() => selectTile(null)}
          className="text-gray-400 hover:text-white text-lg leading-none"
        >
          ✕
        </button>
      </div>

      {/* Error display */}
      {error && (
        <div className="bg-red-900/50 border border-red-700 rounded px-3 py-2 text-xs text-red-300 mb-3">
          {error}
        </div>
      )}

      {/* Species on this tile */}
      {selectedTile.species_ids.length > 0 && (
        <div className="mb-3">
          <h4 className="text-xs text-gray-400 uppercase tracking-wider mb-1">
            Species Present
          </h4>
          <div className="flex flex-wrap gap-1">
            {selectedTile.species_ids.map((id) => {
              const sp = gameState.active_species[id];
              return (
                <span
                  key={id}
                  title={sp ? getSpeciesSurvivalSnippet(sp) : undefined}
                  className="text-xs bg-green-900/50 border border-green-700/50 rounded px-2 py-0.5 cursor-help"
                >
                  {sp?.name ?? id}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Improvements */}
      {selectedTile.improvements.length > 0 && (
        <div className="mb-3">
          <h4 className="text-xs text-gray-400 uppercase tracking-wider mb-1">
            Improvements
          </h4>
          <div className="flex flex-wrap gap-1">
            {selectedTile.improvements.map((imp) => (
              <span
                key={imp}
                className="text-xs bg-blue-900/50 border border-blue-700/50 rounded px-2 py-0.5"
              >
                {IMPROVEMENT_NAMES[imp] ?? imp}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Actions: Buy lot */}
      {adjacentToOwned && (
        <div className="mb-3">
          <button
            onClick={() => buyLot(selectedTile.x, selectedTile.y)}
            className="w-full bg-yellow-700 hover:bg-yellow-600 text-white text-sm font-semibold rounded px-3 py-2 transition-colors"
          >
            💰 Purchase Lot (~$100)
          </button>
        </div>
      )}

      {/* Actions: Maintain (if owned, resets degradation) */}
      {isOwned && (
        <div className="mb-3">
          <button
            title={vol < 4 ? `Need 4 volunteer hours to maintain (have ${vol.toFixed(0)})` : undefined}
            onClick={() => maintainTile(selectedTile.x, selectedTile.y)}
            disabled={vol < 4}
            className="w-full bg-emerald-800 hover:bg-emerald-700 disabled:bg-gray-800 disabled:text-gray-500 text-white text-sm font-semibold rounded px-3 py-2 transition-colors"
          >
            🔧 Maintain (reset degradation) — 4 hrs/week
          </button>
          {(selectedTile.degradation ?? 0) > 0 && (
            <p className="text-xs text-amber-400 mt-1">
              Degradation: {(selectedTile.degradation ?? 0).toFixed(0)} — tile will degrade if not maintained
            </p>
          )}
        </div>
      )}

      {/* Actions: Change biome (if owned) */}
      {isOwned && (
        <div className="mb-3">
          <h4 className="text-xs text-gray-400 uppercase tracking-wider mb-2">
            Transform Landscape
          </h4>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              Object.entries(BIOME_CHANGE_COSTS) as [Biome, number][]
            ).map(([biome, cost]) => {
              const isCurrent = selectedTile.biome === biome;
              const cantAfford = vol < cost;
              const disabled = isCurrent || cantAfford;
              let whyDisabled = "";
              if (disabled) {
                if (isCurrent) whyDisabled = "Already this biome";
                else if (cantAfford) whyDisabled = `Need ${cost} volunteer hours (have ${vol.toFixed(0)})`;
              }
              return (
                <button
                  key={biome}
                  title={whyDisabled || undefined}
                  disabled={disabled}
                  onClick={() =>
                    changeBiome(selectedTile.x, selectedTile.y, biome)
                  }
                  className={`text-xs rounded px-2 py-1.5 text-left transition-colors ${
                    disabled
                      ? "bg-gray-700 text-gray-500 cursor-not-allowed"
                      : "bg-gray-700 hover:bg-gray-600 text-white"
                  }`}
                >
                  {BIOME_DISPLAY[biome] ?? biome}
                  <span className="block text-gray-400 text-[10px]">
                    🤝 {cost} hrs
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Actions: Improvements (if owned) */}
      {isOwned && (
        <div>
          <h4 className="text-xs text-gray-400 uppercase tracking-wider mb-2">
            Improvements
          </h4>
          <div className="grid grid-cols-2 gap-1.5">
            {Object.entries(IMPROVEMENT_COSTS).map(([imp, cost]) => {
              const alreadyDone = selectedTile.improvements.includes(imp);
              const isClearCutDisabled = imp === "clear_cut_meadow";
              const disabled = isClearCutDisabled || alreadyDone || vol < cost;
              const title = disabled
                ? isClearCutDisabled
                  ? IMPROVEMENT_TOOLTIPS[imp]
                  : alreadyDone
                    ? "Already applied to this tile"
                    : `Need ${cost} volunteer hours (have ${vol.toFixed(0)})`
                : IMPROVEMENT_TOOLTIPS[imp] ?? imp;
              return (
                <button
                  key={imp}
                  title={title}
                  disabled={disabled}
                  onClick={() =>
                    !isClearCutDisabled && improveTile(selectedTile.x, selectedTile.y, imp)
                  }
                  className={`text-xs rounded px-2 py-1.5 text-left transition-colors ${
                    disabled
                      ? "bg-gray-700 text-gray-500 cursor-not-allowed"
                      : "bg-gray-700 hover:bg-gray-600 text-white"
                  }`}
                >
                  {IMPROVEMENT_NAMES[imp] ?? imp}
                  <span className="block text-gray-400 text-[10px]">
                    🤝 {cost} hrs
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
