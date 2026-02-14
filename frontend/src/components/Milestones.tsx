/**
 * Milestone tracker panel showing progress toward conservation achievements.
 * Milestones are named after real conservation designations.
 */

import { useEffect, useState } from "react";
import { useGameStore } from "../store/gameStore";
import * as api from "../api/client";
import type { Milestone } from "../types";

export function Milestones() {
  const [isOpen, setIsOpen] = useState(false);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [justAchieved, setJustAchieved] = useState<string | null>(null);
  const gameState = useGameStore((s) => s.gameState);

  // Fetch milestones whenever game state changes
  useEffect(() => {
    if (!gameState) return;
    api.getMilestones(gameState.game_id).then((ms) => {
      // Check if any new milestone was just achieved
      const newlyAchieved = ms.find(
        (m) => m.achieved && !milestones.find((old) => old.id === m.id)?.achieved
      );
      if (newlyAchieved && milestones.length > 0) {
        setJustAchieved(newlyAchieved.name);
        setTimeout(() => setJustAchieved(null), 4000);
      }
      setMilestones(ms);
    }).catch(() => {});
  }, [gameState?.tick]);

  const achievedCount = milestones.filter((m) => m.achieved).length;

  return (
    <>
      {/* Achievement toast notification */}
      {justAchieved && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 animate-bounce">
          <div className="bg-yellow-900/90 border-2 border-yellow-500 rounded-lg px-6 py-3 text-white shadow-2xl">
            <div className="text-center">
              <span className="text-2xl">🏆</span>
              <p className="font-bold text-yellow-300 mt-1">
                Milestone Achieved!
              </p>
              <p className="text-sm text-yellow-100">{justAchieved}</p>
            </div>
          </div>
        </div>
      )}

      {/* Toggle button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="absolute bottom-4 right-[22rem] z-20 bg-gray-900/90 backdrop-blur rounded-lg px-4 py-3 text-white shadow-xl border border-gray-700/50 hover:bg-gray-800/90 transition-colors"
      >
        🏆 Milestones ({achievedCount}/{milestones.length})
      </button>

      {isOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-gray-900 rounded-xl p-6 w-[500px] max-h-[80vh] overflow-y-auto shadow-2xl border border-gray-700">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-white">
                🏆 Conservation Milestones
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-white text-xl"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {milestones.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg p-4 border transition-all ${
                    m.achieved
                      ? "bg-green-900/30 border-green-700/50"
                      : "bg-gray-800/50 border-gray-700/30"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">
                        {m.achieved ? "✅" : "⬜"}
                      </span>
                      <div>
                        <h3
                          className={`font-semibold ${
                            m.achieved ? "text-green-300" : "text-gray-400"
                          }`}
                        >
                          {m.name}
                        </h3>
                        <p className="text-xs text-gray-500">
                          {m.description}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-gray-500">
                      {m.requirement}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
