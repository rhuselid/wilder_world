/**
 * Educational field guide showing all species with real ecological info.
 * Eco tips teach the player what they can do in real life.
 */

import { useState } from "react";
import { useGameStore } from "../store/gameStore";
import type { Species } from "../types";
import { getSpeciesSurvivalSnippet } from "../utils/species";

export function FieldGuide() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedSpecies, setSelectedSpecies] = useState<Species | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const speciesCatalog = useGameStore((s) => s.speciesCatalog);
  const gameState = useGameStore((s) => s.gameState);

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

  const allSpecies = Object.values(speciesCatalog);
  const filtered =
    filter === "all"
      ? allSpecies
      : allSpecies.filter((s) => s.type === filter);

  const activeIds = gameState
    ? new Set(Object.keys(gameState.active_species))
    : new Set<string>();

  return (
    <>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="absolute bottom-4 right-52 z-20 bg-gray-900/90 backdrop-blur rounded-lg px-4 py-3 text-white shadow-xl border border-gray-700/50 hover:bg-gray-800/90 transition-colors"
      >
        📖 Field Guide
      </button>

      {isOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-gray-900 rounded-xl p-6 w-[700px] max-h-[85vh] overflow-hidden shadow-2xl border border-gray-700 flex flex-col">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-white">📖 Field Guide</h2>
              <button
                onClick={() => {
                  setIsOpen(false);
                  setSelectedSpecies(null);
                }}
                className="text-gray-400 hover:text-white text-xl"
              >
                ✕
              </button>
            </div>

            {/* Filters */}
            <div className="flex gap-2 mb-4 flex-wrap">
              {["all", "plant", "insect", "fish", "amphibian", "reptile", "bird", "mammal"].map(
                (type) => (
                  <button
                    key={type}
                    onClick={() => {
                      setFilter(type);
                      setSelectedSpecies(null);
                    }}
                    className={`text-xs rounded-full px-3 py-1 transition-colors ${
                      filter === type
                        ? "bg-green-700 text-white"
                        : "bg-gray-700 text-gray-300 hover:bg-gray-600"
                    }`}
                  >
                    {type === "all" ? "🌍 All" : `${typeIcons[type]} ${type}`}
                  </button>
                )
              )}
            </div>

            <div className="flex gap-4 flex-1 min-h-0">
              {/* Species list */}
              <div className="w-1/3 overflow-y-auto space-y-1 pr-2">
                {filtered.map((sp) => (
                  <button
                    key={sp.id}
                    title={getSpeciesSurvivalSnippet(sp)}
                    onClick={() => setSelectedSpecies(sp)}
                    className={`w-full text-left rounded px-2 py-1.5 text-xs transition-colors cursor-help ${
                      selectedSpecies?.id === sp.id
                        ? "bg-green-800 text-white"
                        : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                    }`}
                  >
                    <span>{typeIcons[sp.type]} </span>
                    <span>{sp.name}</span>
                    {activeIds.has(sp.id) && (
                      <span className="ml-1 text-green-400">●</span>
                    )}
                    {sp.is_invasive && (
                      <span className="ml-1 text-red-400">⚠</span>
                    )}
                  </button>
                ))}
              </div>

              {/* Detail pane */}
              <div className="w-2/3 overflow-y-auto">
                {selectedSpecies ? (
                  <SpeciesDetail
                    species={selectedSpecies}
                    isActive={activeIds.has(selectedSpecies.id)}
                    population={
                      gameState?.active_species[selectedSpecies.id]?.population
                    }
                  />
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-500 text-sm">
                    Select a species to learn more
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function SpeciesDetail({
  species,
  isActive,
  population,
}: {
  species: Species;
  isActive: boolean;
  population?: number;
}) {
  const statusLabels: Record<string, { label: string; color: string }> = {
    least_concern: { label: "Least Concern", color: "text-green-400" },
    near_threatened: { label: "Near Threatened", color: "text-yellow-400" },
    vulnerable: { label: "Vulnerable", color: "text-orange-400" },
    endangered: { label: "Endangered", color: "text-red-400" },
    invasive: { label: "Invasive", color: "text-purple-400" },
  };

  const status = statusLabels[species.conservation_status] ?? {
    label: species.conservation_status,
    color: "text-gray-400",
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-lg font-bold text-white">{species.name}</h3>
        <p className="text-sm italic text-gray-400">{species.scientific_name}</p>
        <div className="flex gap-2 mt-1">
          <span className={`text-xs ${status.color} bg-gray-800 rounded-full px-2 py-0.5`}>
            {status.label}
          </span>
          {species.is_keystone && (
            <span className="text-xs text-amber-400 bg-gray-800 rounded-full px-2 py-0.5">
              ⭐ Keystone
            </span>
          )}
          {isActive && (
            <span className="text-xs text-green-400 bg-gray-800 rounded-full px-2 py-0.5">
              Active (pop: {population})
            </span>
          )}
        </div>
      </div>

      <p className="text-sm text-gray-300">{species.description}</p>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-gray-800 rounded p-2">
          <span className="text-gray-400 block">Diet</span>
          <span className="text-gray-200">{species.diet}</span>
        </div>
        <div className="bg-gray-800 rounded p-2">
          <span className="text-gray-400 block">Habitat</span>
          <span className="text-gray-200">
            {species.required_biomes.join(", ") || "Any"}
          </span>
        </div>
        <div className="bg-gray-800 rounded p-2">
          <span className="text-gray-400 block">Min Habitat</span>
          <span className="text-gray-200">
            {species.min_contiguous_tiles} contiguous /{" "}
            {species.min_total_habitat_tiles} total tiles
          </span>
        </div>
        <div className="bg-gray-800 rounded p-2">
          <span className="text-gray-400 block">Introduction</span>
          <span className="text-gray-200">
            {species.migration_type === "auto_common"
              ? "Migrates naturally"
              : species.migration_type === "invasive_present"
              ? "Already present (invasive)"
              : `$${species.introduction_cost}`}
          </span>
        </div>
      </div>

      {species.fun_fact && (
        <div className="bg-blue-900/30 border border-blue-800/50 rounded-lg p-3">
          <span className="text-xs text-blue-300 font-semibold">💡 Fun Fact</span>
          <p className="text-sm text-blue-200 mt-1">{species.fun_fact}</p>
        </div>
      )}

      {species.eco_tip && (
        <div className="bg-green-900/30 border border-green-800/50 rounded-lg p-3">
          <span className="text-xs text-green-300 font-semibold">
            🌍 What You Can Do
          </span>
          <p className="text-sm text-green-200 mt-1">{species.eco_tip}</p>
        </div>
      )}
    </div>
  );
}
