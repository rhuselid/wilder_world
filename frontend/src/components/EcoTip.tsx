/**
 * Eco-tip notification that appears when the player performs certain actions.
 * Teaches real-world conservation actions they can take in their own neighborhood.
 */

import { useState, useEffect, useCallback } from "react";
import { useGameStore } from "../store/gameStore";

// Tips keyed by action type or biome change
const ECO_TIPS: Record<string, string> = {
  woods:
    "Dead trees (snags) are vital habitat! Woodpeckers, owls, and bats all depend on them. Leave standing dead trees when safe to do so.",
  meadow:
    "Native meadows need occasional mowing to prevent succession to forest. Mow in late fall to protect nesting birds and butterflies.",
  wetland:
    "Wetlands filter pollution, reduce flooding, and support incredible biodiversity. Even a rain garden counts!",
  garden:
    "Choose native plants for your garden! They support 10-50x more caterpillar species than non-natives, feeding the birds.",
  native_garden:
    "Doug Tallamy's research shows that native oak trees alone support over 500 species of caterpillars. That's a buffet for baby birds!",
  pond:
    "Even a small backyard pond can support frogs, dragonflies, and visiting birds. No fish needed -- they eat the amphibian eggs!",
  detrash:
    "Litter in natural areas harms wildlife and leaches chemicals. Organizing neighborhood cleanups makes a real difference!",
  remove_invasives:
    "Invasive plants are one of the biggest threats to native ecosystems. Learn to identify common invasives in your area at invasive.org.",
  plant_natives:
    "Visit your local native plant nursery to find species suited to your soil and light conditions. Wild Ones (wildones.org) has local chapters!",
  install_birdhouse:
    "Birdhouse hole size matters! 1.5\" for bluebirds and wrens, 1.25\" for chickadees. Place them 5-10 feet high on a pole with a predator baffle.",
  install_bat_box:
    "A single bat can eat 1,000 mosquitoes per hour! Mount bat boxes 15+ feet high on the south side of a building for best results.",
  buy_lot:
    "Land conservation is one of the most impactful actions for wildlife. Support your local land trust!",
};

export function EcoTip() {
  const [tip, setTip] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const gameState = useGameStore((s) => s.gameState);

  // Expose a way to show tips -- we'll watch for state changes
  const showTip = useCallback((text: string) => {
    setTip(text);
    setVisible(true);
    setTimeout(() => setVisible(false), 6000);
  }, []);

  // Store the showTip function globally so other components can trigger it
  useEffect(() => {
    (window as any).__showEcoTip = showTip;
    return () => {
      delete (window as any).__showEcoTip;
    };
  }, [showTip]);

  if (!visible || !tip) return null;

  return (
    <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 max-w-lg animate-fade-in">
      <div className="bg-green-900/90 border border-green-600/50 rounded-lg px-5 py-3 text-white shadow-xl backdrop-blur">
        <div className="flex items-start gap-3">
          <span className="text-2xl flex-shrink-0">🌍</span>
          <div>
            <p className="text-xs font-semibold text-green-300 mb-1">
              Real-World Eco Tip
            </p>
            <p className="text-sm text-green-100">{tip}</p>
          </div>
          <button
            onClick={() => setVisible(false)}
            className="text-green-400 hover:text-white flex-shrink-0 ml-2"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}

/** Trigger an eco-tip from anywhere in the app. */
export function triggerEcoTip(key: string) {
  const tip = ECO_TIPS[key];
  if (tip && (window as any).__showEcoTip) {
    (window as any).__showEcoTip(tip);
  }
}
