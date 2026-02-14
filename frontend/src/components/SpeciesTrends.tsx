/**
 * Compact widget showing per-species trend (emoji) and reason on hover.
 * Helps players understand why populations are growing or declining.
 */

import { useGameStore } from "../store/gameStore";
import type { SpeciesInsight } from "../types";

const TREND_EMOJI: Record<string, string> = {
  growing: "📈",
  stable: "➡️",
  declining: "📉",
};

export function SpeciesTrends() {
  const gameState = useGameStore((s) => s.gameState);

  if (!gameState?.active_species || Object.keys(gameState.active_species).length === 0) {
    return null;
  }

  const insights = gameState.species_insights ?? {};
  const speciesList = Object.entries(gameState.active_species)
    .filter(([, s]) => s.population > 0)
    .sort(([, a], [, b]) => b.population - a.population);

  if (speciesList.length === 0) return null;

  return (
    <div className="absolute bottom-4 right-72 z-20 bg-gray-900/90 backdrop-blur rounded-lg px-3 py-2 shadow-xl border border-gray-700/50 max-w-[260px]">
      <div className="text-xs text-gray-400 font-semibold tracking-wider uppercase mb-1.5">
        Species trends
      </div>
      <ul className="space-y-1 max-h-[200px] overflow-y-auto">
        {speciesList.map(([id, species]) => {
          const insight: SpeciesInsight | undefined = insights[id];
          const trend = insight?.trend ?? "stable";
          const reason = insight?.reason ?? "—";
          const emoji = TREND_EMOJI[trend] ?? "➡️";
          return (
            <li
              key={id}
              className="flex items-center gap-2 text-sm text-white truncate"
              title={reason}
            >
              <span className="flex-shrink-0" aria-hidden>
                {emoji}
              </span>
              <span className="truncate font-medium">{species.name}</span>
              <span className="flex-shrink-0 text-gray-500 text-xs">
                {species.population}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-[10px] text-gray-500 mt-1.5">
        Hover a species for reason
      </p>
    </div>
  );
}
