/**
 * Food web visualization: predator–prey connections and trophic levels.
 * Interactive: hover/click a species for population, trend, reason, and range.
 */

import { useEffect, useState, useCallback } from "react";
import { getFoodWeb, type FoodWebData, type FoodWebEdge } from "../api/client";
import { useGameStore } from "../store/gameStore";
import type { Grid, SpeciesInsight } from "../types";

const SVG_WIDTH = 640;
const SVG_HEIGHT = 420;
const NODE_R = 20;
const ROW_PADDING = 80;
const COL_PADDING = 24;
const TREND_EMOJI: Record<string, string> = {
  growing: "📈",
  stable: "➡️",
  declining: "📉",
};

/** Tiles where species appears (species_ids or ground_cover), grouped by biome. */
function getSpeciesDistribution(
  grid: Grid | undefined,
  speciesId: string
): { tileCount: number; byBiome: Record<string, number> } {
  if (!grid) return { tileCount: 0, byBiome: {} };
  const byBiome: Record<string, number> = {};
  let tileCount = 0;
  for (const tile of grid.tiles) {
    const onTile =
      tile.species_ids?.includes(speciesId) ||
      tile.ground_cover_species_ids?.includes(speciesId);
    if (!onTile) continue;
    tileCount += 1;
    const b = tile.biome;
    byBiome[b] = (byBiome[b] ?? 0) + 1;
  }
  return { tileCount, byBiome };
}

function formatLabel(id: string, nameFromCatalog?: string): string {
  if (nameFromCatalog) return nameFromCatalog;
  return id
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/** Compute trophic level: 0 = producer/base prey only, 1+ = consumer. */
function computeTrophicLevels(edges: FoodWebEdge[]): Map<string, number> {
  const levels = new Map<string, number>();
  const preyOf = new Map<string, string[]>();
  const isPredator = new Set<string>();

  for (const e of edges) {
    isPredator.add(e.predator_id);
    if (!preyOf.has(e.predator_id)) preyOf.set(e.predator_id, []);
    preyOf.get(e.predator_id)!.push(e.prey_id);
  }

  function level(id: string): number {
    if (levels.has(id)) return levels.get(id)!;
    const prey = preyOf.get(id);
    if (!prey || prey.length === 0) {
      levels.set(id, 0);
      return 0;
    }
    const l = 1 + Math.max(...prey.map(level));
    levels.set(id, l);
    return l;
  }

  const allIds = new Set<string>();
  for (const e of edges) {
    allIds.add(e.prey_id);
    allIds.add(e.predator_id);
  }
  for (const id of allIds) level(id);
  return levels;
}

interface NodeLayout {
  id: string;
  x: number;
  y: number;
  tier: number;
}

function layoutNodes(
  nodeIds: string[],
  levels: Map<string, number>
): NodeLayout[] {
  const byTier = new Map<number, string[]>();
  for (const id of nodeIds) {
    const tier = levels.get(id) ?? 0;
    if (!byTier.has(tier)) byTier.set(tier, []);
    byTier.get(tier)!.push(id);
  }
  const tiers = [...byTier.keys()].sort((a, b) => a - b);
  const nodes: NodeLayout[] = [];
  const marginX = 80;
  for (const tier of tiers) {
    const ids = byTier.get(tier)!;
    const y = ROW_PADDING + tier * ROW_PADDING;
    const span = SVG_WIDTH - 2 * marginX;
    const step = ids.length > 1 ? span / (ids.length - 1) : 0;
    ids.forEach((id, i) => {
      nodes.push({
        id,
        x: marginX + i * step,
        y,
        tier,
      });
    });
  }
  return nodes;
}

/** Edges where both prey and predator are in the active set. */
function filterToActiveEdges(
  edges: FoodWebEdge[],
  activeIds: Set<string>
): FoodWebEdge[] {
  if (activeIds.size === 0) return [];
  return edges.filter(
    (e) => activeIds.has(e.prey_id) && activeIds.has(e.predator_id)
  );
}

/** Trophic level for every active species: from graph edges, or catalog for nodes with no edges. */
function levelsForAllActive(
  activeIds: Set<string>,
  currentEdges: FoodWebEdge[],
  speciesCatalog: Record<string, { trophic_level?: number }>
): Map<string, number> {
  const fromGraph = currentEdges.length
    ? computeTrophicLevels(currentEdges)
    : new Map<string, number>();
  const levels = new Map<string, number>();
  for (const id of activeIds) {
    const tier =
      fromGraph.get(id) ??
      Math.max(0, (speciesCatalog[id]?.trophic_level ?? 1) - 1);
    levels.set(id, tier);
  }
  return levels;
}

/** Side panel: population, capacity, trend, reason, range for selected species. */
function SpeciesDetailPanel({
  speciesId,
  species,
  catalogSpecies,
  insight,
  grid,
  onClose,
}: {
  speciesId: string;
  species: { name: string; population: number; max_population: number } | undefined;
  catalogSpecies: { name: string; diet?: string } | undefined;
  insight: SpeciesInsight | undefined;
  grid: Grid;
  onClose: () => void;
}) {
  const name = species?.name ?? catalogSpecies?.name ?? formatLabel(speciesId);
  const population = species?.population ?? 0;
  const capacity = species?.max_population ?? 10;
  const trend = insight?.trend ?? "stable";
  const reason = insight?.reason ?? "—";
  const { tileCount, byBiome } = getSpeciesDistribution(grid, speciesId);
  const trendEmoji = TREND_EMOJI[trend] ?? "➡️";

  return (
    <div className="w-64 flex-shrink-0 flex flex-col rounded-lg bg-gray-800/90 border border-gray-600 overflow-hidden">
      <div className="flex justify-between items-center p-3 border-b border-gray-600">
        <h3 className="font-semibold text-white truncate pr-2">{name}</h3>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-white flex-shrink-0"
          aria-label="Close"
        >
          ✕
        </button>
      </div>
      <div className="p-3 space-y-3 text-sm overflow-y-auto">
        <div>
          <span className="text-gray-500 block text-xs uppercase tracking-wider mb-0.5">
            Population
          </span>
          <p className="text-white">
            {population} / {capacity}
          </p>
          <div className="mt-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 rounded-full transition-all"
              style={{
                width: `${capacity > 0 ? Math.min(100, (population / capacity) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
        <div>
          <span className="text-gray-500 block text-xs uppercase tracking-wider mb-0.5">
            Trend
          </span>
          <p className="text-white flex items-center gap-2">
            <span aria-hidden>{trendEmoji}</span>
            <span className="capitalize">{trend}</span>
          </p>
        </div>
        <div>
          <span className="text-gray-500 block text-xs uppercase tracking-wider mb-0.5">
            Reason
          </span>
          <p className="text-gray-300 text-xs leading-relaxed">{reason}</p>
        </div>
        <div>
          <span className="text-gray-500 block text-xs uppercase tracking-wider mb-0.5">
            Range (distribution)
          </span>
          <p className="text-white">
            Present on <strong>{tileCount}</strong> tile{tileCount !== 1 ? "s" : ""}
          </p>
          {Object.keys(byBiome).length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-xs text-gray-400">
              {Object.entries(byBiome)
                .sort(([, a], [, b]) => b - a)
                .map(([biome, count]) => (
                  <li key={biome}>
                    {biome.replace(/_/g, " ")}: {count}
                  </li>
                ))}
            </ul>
          )}
        </div>
        {catalogSpecies?.diet && (
          <div>
            <span className="text-gray-500 block text-xs uppercase tracking-wider mb-0.5">
              Diet
            </span>
            <p className="text-gray-300 text-xs">{catalogSpecies.diet}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export function FoodWebViz() {
  const [isOpen, setIsOpen] = useState(false);
  const [data, setData] = useState<FoodWebData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const speciesCatalog = useGameStore((s) => s.speciesCatalog);
  const gameState = useGameStore((s) => s.gameState);

  const activeIds = new Set(
    gameState ? Object.keys(gameState.active_species) : []
  );

  useEffect(() => {
    if (!isOpen) return;
    getFoodWeb()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, [isOpen]);

  const currentEdges = data ? filterToActiveEdges(data.edges, activeIds) : [];
  const levels = levelsForAllActive(activeIds, currentEdges, speciesCatalog);
  const activeList = [...activeIds];
  const nodeLayouts =
    activeList.length > 0 ? layoutNodes(activeList, levels) : [];
  const nodeById = new Map(nodeLayouts.map((n) => [n.id, n]));
  const maxTier = nodeLayouts.length
    ? Math.max(...nodeLayouts.map((n) => n.tier))
    : 0;
  const svgHeight = Math.max(
    SVG_HEIGHT,
    ROW_PADDING + (maxTier + 1) * ROW_PADDING + 36
  );

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="absolute bottom-4 right-36 z-20 bg-gray-900/90 backdrop-blur rounded-lg px-4 py-3 text-white shadow-xl border border-gray-700/50 hover:bg-gray-800/90 transition-colors"
      >
        🕸️ Food Web
      </button>

      {isOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div
            className="bg-gray-900 rounded-xl p-6 max-h-[90vh] overflow-hidden shadow-2xl border border-gray-700 flex flex-col"
            style={{
              width: selectedSpeciesId ? 920 : 800,
            }}
          >
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-xl font-bold text-white">🕸️ Current Food Web</h2>
              <button
                onClick={() => {
                  setIsOpen(false);
                  setSelectedSpeciesId(null);
                  setHoveredNodeId(null);
                }}
                className="text-gray-400 hover:text-white text-xl"
              >
                ✕
              </button>
            </div>

            {/* Explanation (collapsible / short when panel open) */}
            <div className="mb-4 p-4 bg-gray-800/80 rounded-lg text-sm text-gray-300 space-y-3 border border-gray-700/50">
              <h3 className="font-semibold text-green-400">Predator–prey relationships</h3>
              <p>
                Each arrow points from <strong className="text-white">prey → predator</strong> (who eats whom).
                <strong className="text-white"> Hover or click a species</strong> to see population, trend, reason, and range.
              </p>
              <h3 className="font-semibold text-green-400">Prey substitution</h3>
              <p>
                A predator can survive if <strong className="text-white">at least one</strong> of its prey species
                is present. More diverse prey gives a growth bonus.
              </p>
            </div>

            <div className="flex-1 min-h-0 flex gap-4 overflow-hidden">
              {/* Graph */}
              <div className="flex-shrink-0 flex flex-col min-w-0">
                <div className="rounded-lg bg-gray-950 border border-gray-700/50 overflow-auto flex-1 min-h-0">
                  {error && (
                    <div className="p-4 text-red-400 text-sm">{error}</div>
                  )}
                  {data && !error && activeIds.size === 0 && (
                    <div className="p-8 text-center text-gray-500 text-sm">
                      Your current food web is empty. Introduce species to see them
                      and their predator–prey connections here.
                    </div>
                  )}
                  {data && !error && activeIds.size > 0 && (
                    <svg
                      width={SVG_WIDTH}
                      height={svgHeight}
                      className="block"
                      style={{ minWidth: SVG_WIDTH, minHeight: svgHeight }}
                    >
                      <defs>
                        <marker
                          id="arrow"
                          markerWidth="8"
                          markerHeight="8"
                          refX="7"
                          refY="4"
                          orient="auto"
                        >
                          <path d="M0,0 L8,4 L0,8 Z" fill="#6b7280" />
                        </marker>
                      </defs>
                      {/* Edges: dim when a node is selected and edge not connected to it */}
                      {currentEdges.map((e, i) => {
                        const from = nodeById.get(e.prey_id);
                        const to = nodeById.get(e.predator_id);
                        if (!from || !to) return null;
                        const strokeW = 0.5 + e.strength * 2;
                        const baseOpacity = 0.4 + e.strength * 0.5;
                        const dimmed =
                          selectedSpeciesId &&
                          selectedSpeciesId !== e.prey_id &&
                          selectedSpeciesId !== e.predator_id;
                        return (
                          <line
                            key={`${e.prey_id}-${e.predator_id}-${i}`}
                            x1={from.x}
                            y1={from.y}
                            x2={to.x}
                            y2={to.y}
                            stroke="#6b7280"
                            strokeWidth={strokeW}
                            opacity={dimmed ? 0.2 : baseOpacity}
                            markerEnd="url(#arrow)"
                          />
                        );
                      })}
                      {/* Nodes: interactive */}
                      {nodeLayouts.map((n) => {
                        const isHighlighted =
                          n.id === selectedSpeciesId || n.id === hoveredNodeId;
                        const dimmed =
                          selectedSpeciesId &&
                          selectedSpeciesId !== n.id &&
                          !hoveredNodeId;
                        return (
                          <g
                            key={n.id}
                            cursor="pointer"
                            onMouseEnter={() => setHoveredNodeId(n.id)}
                            onMouseLeave={() => setHoveredNodeId(null)}
                            onClick={() =>
                              setSelectedSpeciesId((prev) =>
                                prev === n.id ? null : n.id
                              )
                            }
                            title={`${formatLabel(n.id, speciesCatalog[n.id]?.name)} — Click for details`}
                          >
                            <circle
                              cx={n.x}
                              cy={n.y}
                              r={NODE_R}
                              fill={n.tier === 0 ? "#166534" : "#1e40af"}
                              stroke={isHighlighted ? "#fbbf24" : "#9ca3af"}
                              strokeWidth={isHighlighted ? 3 : 1.5}
                              opacity={dimmed ? 0.5 : 1}
                            />
                            <text
                              x={n.x}
                              y={n.y + NODE_R + 14}
                              textAnchor="middle"
                              fill={dimmed ? "#9ca3af" : "#e5e7eb"}
                              fontSize="9"
                              className="pointer-events-none"
                            >
                              {formatLabel(n.id, speciesCatalog[n.id]?.name)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  )}
                </div>
                {data && activeIds.size > 0 && (
                  <p className="text-xs text-gray-500 mt-2">
                    Click a species for details · Green = producers · Blue = consumers
                  </p>
                )}
              </div>

              {/* Species detail panel */}
              {selectedSpeciesId && gameState && (
                <SpeciesDetailPanel
                  speciesId={selectedSpeciesId}
                  species={gameState.active_species[selectedSpeciesId]}
                  catalogSpecies={speciesCatalog[selectedSpeciesId]}
                  insight={gameState.species_insights?.[selectedSpeciesId]}
                  grid={gameState.grid}
                  onClose={() => setSelectedSpeciesId(null)}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
