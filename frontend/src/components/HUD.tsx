/**
 * Heads-up display showing resources, season, biodiversity score,
 * and progress toward the national park win condition.
 */

import { useGameStore } from "../store/gameStore";

const SEASON_ICONS: Record<string, string> = {
  spring: "🌱",
  summer: "☀️",
  fall: "🍂",
  winter: "❄️",
};

export function HUD() {
  const gameState = useGameStore((s) => s.gameState);

  if (!gameState) return null;

  const { player, biodiversity_score, park_size, season, year, tick, national_park_progress, ecosystem_health, last_event } =
    gameState;
  const { volunteer_hours, donations } = player.resources;

  return (
    <div className="absolute top-0 left-0 right-0 pointer-events-none z-10">
      {last_event === "establishment_failed" && (
        <div className="pointer-events-auto mx-3 mb-2 rounded-lg bg-amber-900/90 px-4 py-2 text-amber-200 text-sm">
          Species failed to establish (donations were spent). Try improving habitat first.
        </div>
      )}
      <div className="flex items-start justify-between p-3 gap-3">
        {/* Left: Resources */}
        <div className="pointer-events-auto bg-gray-900/85 backdrop-blur rounded-lg px-4 py-3 text-white shadow-lg border border-gray-700/50">
          <div className="text-xs text-gray-400 mb-2 font-semibold tracking-wider uppercase">
            Resources
          </div>
          <div className="flex gap-5 text-sm">
            <div title="Volunteer hours accrue each week up to 2.5× weekly budget. Spend on improvements and land changes.">
              <span className="text-green-400">🤝</span>{" "}
              <span className="font-mono">{volunteer_hours.toFixed(1)}</span>
              <span className="text-xs text-gray-500 ml-1">hrs</span>
            </div>
            <div title="Donations">
              <span className="text-yellow-400">💰</span>{" "}
              <span className="font-mono">${donations.toFixed(1)}</span>
            </div>
          </div>
          <div className="flex gap-5 text-sm mt-2">
            <div title="Birders">
              <span>🔭</span>{" "}
              <span className="font-mono">{player.birder_count}</span>
              <span className="text-xs text-gray-500 ml-1">birders</span>
            </div>
            <div title="Visitors">
              <span>👥</span>{" "}
              <span className="font-mono">{player.visitor_count}</span>
              <span className="text-xs text-gray-500 ml-1">visitors</span>
            </div>
          </div>
        </div>

        {/* Center: Season & Year */}
        <div className="pointer-events-auto bg-gray-900/85 backdrop-blur rounded-lg px-4 py-3 text-white shadow-lg border border-gray-700/50 text-center">
          <div className="text-lg">
            {SEASON_ICONS[season] ?? "🌍"}{" "}
            <span className="capitalize">{season}</span>, Year {year}
          </div>
          <div className="text-xs text-gray-400 mt-1">Tick {tick}</div>
        </div>

        {/* Right: Scores */}
        <div className="pointer-events-auto bg-gray-900/85 backdrop-blur rounded-lg px-4 py-3 text-white shadow-lg border border-gray-700/50 text-right">
          <div className="text-xs text-gray-400 mb-2 font-semibold tracking-wider uppercase">
            Ecosystem
          </div>
          <div className="text-sm">
            <span className="text-green-300">🌿</span> Biodiversity:{" "}
            <span className="font-mono">{biodiversity_score.toFixed(1)}</span>
          </div>
          <div className="text-sm mt-1">
            <span className="text-emerald-300">🏞️</span> Park Size:{" "}
            <span className="font-mono">{park_size}</span> tiles
          </div>
          <div className="text-sm mt-1">
            <span>❤️</span> Health:{" "}
            <span className="font-mono">
              {(ecosystem_health * 100).toFixed(0)}%
            </span>
          </div>
          {/* National Park progress bar */}
          <div className="mt-2">
            <div className="text-xs text-gray-400 mb-1">
              National Park: {(national_park_progress * 100).toFixed(1)}%
            </div>
            <div className="w-full bg-gray-700 rounded-full h-2">
              <div
                className="bg-gradient-to-r from-green-500 to-emerald-400 h-2 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(national_park_progress * 100, 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
