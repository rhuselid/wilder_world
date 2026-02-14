/**
 * eBird-inspired species journal / life list.
 * Shows every species the player has seen, with details.
 */

import { useState } from "react";
import { useGameStore } from "../store/gameStore";
import { getSpeciesSurvivalSnippet } from "../utils/species";

export function SpeciesJournal() {
  const [isOpen, setIsOpen] = useState(false);
  const gameState = useGameStore((s) => s.gameState);
  const speciesCatalog = useGameStore((s) => s.speciesCatalog);

  if (!gameState) return null;

  const journalIds = gameState.player.species_journal;
  const activeIds = new Set(Object.keys(gameState.active_species));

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

  const statusColors: Record<string, string> = {
    least_concern: "text-green-400",
    near_threatened: "text-yellow-400",
    vulnerable: "text-orange-400",
    endangered: "text-red-400",
    invasive: "text-purple-400",
  };

  return (
    <>
      {/* Toggle button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="absolute bottom-4 right-4 z-20 bg-gray-900/90 backdrop-blur rounded-lg px-4 py-3 text-white shadow-xl border border-gray-700/50 hover:bg-gray-800/90 transition-colors"
      >
        📋 Species Journal ({journalIds.length})
      </button>

      {/* Full panel */}
      {isOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-gray-900 rounded-xl p-6 w-[600px] max-h-[80vh] overflow-y-auto shadow-2xl border border-gray-700">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-white">
                📋 Species Journal
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-white text-xl"
              >
                ✕
              </button>
            </div>

            <p className="text-sm text-gray-400 mb-4">
              Your life list of species observed in and around the park.
              {journalIds.length} species recorded.
            </p>

            {journalIds.length === 0 ? (
              <p className="text-gray-500 text-sm">
                No species observed yet. Build some habitat to attract wildlife!
              </p>
            ) : (
              <div className="space-y-2">
                {journalIds.map((id) => {
                  const sp =
                    gameState.active_species[id] ?? speciesCatalog[id];
                  if (!sp) return null;
                  const isActive = activeIds.has(id);

                  return (
                    <div
                      key={id}
                      title={getSpeciesSurvivalSnippet(sp)}
                      className={`rounded-lg p-3 border cursor-help ${
                        isActive
                          ? "bg-gray-800 border-gray-600"
                          : "bg-gray-850 border-gray-700 opacity-60"
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-lg mr-2">
                            {typeIcons[sp.type] ?? "❓"}
                          </span>
                          <span className="text-white font-semibold">
                            {sp.name}
                          </span>
                          <span className="text-gray-400 text-xs ml-2 italic">
                            {sp.scientific_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {isActive ? (
                            <span className="text-xs bg-green-900/50 text-green-400 px-2 py-0.5 rounded">
                              Active (pop: {gameState.active_species[id]?.population})
                            </span>
                          ) : (
                            <span className="text-xs bg-gray-700 text-gray-400 px-2 py-0.5 rounded">
                              Departed
                            </span>
                          )}
                          <span
                            className={`text-xs ${
                              statusColors[sp.conservation_status] ?? "text-gray-400"
                            }`}
                          >
                            {sp.conservation_status.replace(/_/g, " ")}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-gray-400 mt-1">
                        {sp.description}
                      </p>

                      {sp.fun_fact && (
                        <p className="text-xs text-blue-300/80 mt-1 italic">
                          💡 {sp.fun_fact}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
