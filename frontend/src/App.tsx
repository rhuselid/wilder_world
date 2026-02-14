/**
 * Main application component.
 * Hosts the PixiJS canvas for the grid and React overlays for the UI.
 */

import { useEffect, useRef, useCallback } from "react";
import { Application } from "pixi.js";
import { GridRenderer } from "./game/GridRenderer";
import { useGameStore } from "./store/gameStore";
import { HUD } from "./components/HUD";
import { TileInspector } from "./components/TileInspector";
import { ActionPanel } from "./components/ActionPanel";
import { SpeciesJournal } from "./components/SpeciesJournal";
import { FieldGuide } from "./components/FieldGuide";
import { Milestones } from "./components/Milestones";
import { SpeciesTrends } from "./components/SpeciesTrends";
import { EcoTip } from "./components/EcoTip";
import { FoodWebViz } from "./components/FoodWebViz";

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const appRef = useRef<Application | null>(null);
  const rendererRef = useRef<GridRenderer | null>(null);
  const gameState = useGameStore((s) => s.gameState);
  const selectedTile = useGameStore((s) => s.selectedTile);
  const startNewGame = useGameStore((s) => s.startNewGame);
  const selectTile = useGameStore((s) => s.selectTile);
  const loadSpeciesCatalog = useGameStore((s) => s.loadSpeciesCatalog);
  const isLoading = useGameStore((s) => s.isLoading);

  // Initialize PixiJS (React-owned canvas so reconciliation never removes it)
  useEffect(() => {
    const canvasEl = canvasRef.current;
    if (!canvasEl || appRef.current) return;

    // Local cancelled flag (not shared ref) so React Strict Mode double-mount
    // doesn't let mount 2 reset mount 1's cancellation state.
    let cancelled = false;
    const app = new Application();

    (async () => {
      try {
        await app.init({
          canvas: canvasEl,
          resizeTo: window,
          background: 0x111827,
          antialias: false,
          resolution: window.devicePixelRatio || 1,
          autoDensity: true,
        });
      } catch (err: any) {
        return; // init failed (e.g. destroyed mid-init by Strict Mode cleanup)
      }

      if (cancelled) {
        // Do NOT destroy here -- another app instance may share this canvas's
        // WebGL context (React Strict Mode double-mount). Let GC reclaim it.
        return;
      }

      appRef.current = app;

      const renderer = new GridRenderer(app);
      rendererRef.current = renderer;

      renderer.setTileClickHandler((tile) => {
        selectTile(tile);
      });

      // Grid may have been set before Pixi was ready; render now if we have game state
      const state = useGameStore.getState().gameState;
      if (state?.grid) {
        renderer.renderGrid(state.grid);
        renderer.showPurchasable(state.grid);
        renderer.centerOn(state.grid.width, state.grid.height);
      }
    })();

    return () => {
      cancelled = true;
      // Only destroy if this effect's app was fully initialized.
      // If still initializing, the cancelled flag will handle cleanup when init resolves.
      if (appRef.current === app) {
        rendererRef.current?.destroy();
        try { app.destroy(false); } catch {}
        appRef.current = null;
        rendererRef.current = null;
      }
    };
  }, [selectTile]);

  // Render grid when game state changes
  useEffect(() => {
    if (!rendererRef.current || !gameState) return;
    rendererRef.current.renderGrid(gameState.grid);
    rendererRef.current.showPurchasable(gameState.grid);
    rendererRef.current.centerOn(gameState.grid.width, gameState.grid.height);
  }, [gameState?.game_id]); // Only full re-render on new game

  // Update tiles when state changes (efficient partial update)
  useEffect(() => {
    if (!rendererRef.current || !gameState) return;
    rendererRef.current.renderGrid(gameState.grid);
    rendererRef.current.showPurchasable(gameState.grid);
  }, [gameState]);

  // Update highlight when selection changes
  useEffect(() => {
    if (!rendererRef.current) return;
    rendererRef.current.highlightTile(selectedTile);
  }, [selectedTile]);

  const handleStartGame = useCallback(async () => {
    await startNewGame();
    await loadSpeciesCatalog();
  }, [startNewGame, loadSpeciesCatalog]);

  // Always render the canvas so PixiJS can initialize on first mount.
  // Start/win screens are layered on top of it.
  return (
    <div className="relative w-screen h-screen overflow-hidden">
      {/* PixiJS canvas (always mounted so Pixi init can find it) */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

      {/* Start screen (no game loaded) */}
      {!gameState && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900 text-white z-10">
          <div className="text-center space-y-6">
            <h1 className="text-4xl font-bold">
              <span className="text-green-400">🌿</span> Wilder World
            </h1>
            <p className="text-gray-400 max-w-md">
              Re-wild your neighborhood, one tile at a time. Transform a suburban
              landscape into a thriving ecosystem and earn National Park status.
            </p>
            <button
              onClick={handleStartGame}
              disabled={isLoading}
              className="bg-green-700 hover:bg-green-600 text-white font-bold text-lg rounded-lg px-8 py-4 transition-colors shadow-lg disabled:opacity-50"
            >
              {isLoading ? "Starting..." : "🌱 Start New Game"}
            </button>
            <p className="text-xs text-gray-600">
              Inspired by eBird and real NE US ecology
            </p>
          </div>
        </div>
      )}

      {/* Win screen */}
      {gameState?.has_won && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900 text-white z-10">
          <div className="text-center space-y-6 bg-gray-800 rounded-2xl p-12 border border-green-700 shadow-2xl">
            <h1 className="text-5xl font-bold text-green-400">
              🏞️ National Park Declared!
            </h1>
            <p className="text-xl text-gray-300">
              Your park has been recognized as a National Park!
            </p>
            <div className="text-gray-400 space-y-1">
              <p>🌿 Biodiversity Score: {gameState.biodiversity_score.toFixed(1)}</p>
              <p>🏞️ Park Size: {gameState.park_size} tiles</p>
              <p>🔭 Birders: {gameState.player.birder_count}</p>
              <p>👥 Total Visitors: {gameState.player.total_visitors}</p>
              <p>📋 Species Observed: {gameState.player.species_journal.length}</p>
              <p>📅 Years: {gameState.year}</p>
            </div>
            <button
              onClick={handleStartGame}
              className="bg-green-700 hover:bg-green-600 text-white font-bold text-lg rounded-lg px-8 py-4 transition-colors"
            >
              🌱 Play Again
            </button>
          </div>
        </div>
      )}

      {/* React UI overlays (only when game is active) */}
      {gameState && !gameState.has_won && (
        <>
          <HUD />
          <TileInspector />
          <ActionPanel />
          <SpeciesJournal />
          <FieldGuide />
          <Milestones />
          <SpeciesTrends />
          <EcoTip />
          <FoodWebViz />
        </>
      )}
    </div>
  );
}

export default App;
