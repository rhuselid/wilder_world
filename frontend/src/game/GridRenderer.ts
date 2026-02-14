/**
 * PixiJS grid renderer -- pixelized top-down (ceiling) map view.
 *
 * Tiles are drawn as pixel-style patterns with variants per biome. Rivers run
 * through part of a tile; ocean and beach use dedicated patterns. Park
 * boundaries are emphasized with a shaded overlay on non-park tiles.
 */

import {
  Application,
  Container,
  Graphics,
  Text,
  TextStyle,
  FederatedPointerEvent,
} from "pixi.js";
import type { Tile, Grid, Biome } from "../types";
import { BIOME_COLORS } from "../types";

export const TILE_SIZE = 48;
/** Pixelized sub-cell size (TILE_SIZE must be divisible). */
const PIXEL_CELL = 6;
const GRID_LINE_WIDTH = 0.5;
const GRID_LINE_COLOR = 0x333333;
const GRID_LINE_ALPHA = 0.2;

// Park boundary: shade over non-park tiles so park reads clearly
const NON_PARK_SHADE = 0x1a1a2e;
const NON_PARK_SHADE_ALPHA = 0.55;

// Distinct base colors for house vs birder house
const HOUSE_FILL = 0x7ec850;
const BIRDER_HOUSE_FILL = 0x2eccaa;

// River (through tile): narrow band color
const RIVER_COLOR = 0x2a7cb8;
const RIVER_BAND_RATIO = 0.22; // fraction of tile width/height

// Tile variant offsets (brightness) per biome — 3 variants for variety
const VARIANT_OFFSETS = [-8, 0, 6];

function hexLighten(hex: number, delta: number): number {
  const r = Math.min(255, Math.max(0, ((hex >> 16) & 0xff) + delta));
  const g = Math.min(255, Math.max(0, ((hex >> 8) & 0xff) + delta));
  const b = Math.min(255, Math.max(0, (hex & 0xff) + delta));
  return (r << 16) | (g << 8) | b;
}

/** Deterministic "noise" for pixel variation (0..1). */
function tileNoise(x: number, y: number, seed: number): number {
  const n = (x * 73 + y * 31 + seed * 17) % 97;
  return n / 97;
}

const TILE_ICONS: Partial<Record<string, string>> = {
  house: "🏠",
  birder_house: "🏡",
  park_woods: "🌲",
  park_meadow: "🌿",
  park_wetland: "💧",
  park_pond: "🐟",
  park_garden: "🌻",
  park_native_garden: "🌼",
  park_ocean: "🌊",
  park_beach: "🏖️",
  parking_lot: "🅿️",
  mall: "🏬",
  vacant_lot: "📦",
};

export type TileClickHandler = (tile: Tile) => void;

export class GridRenderer {
  private app: Application;
  private gridContainer: Container;
  private parkBoundaryOverlay: Graphics;
  private tileGraphics: Map<string, Graphics> = new Map();
  private tileTexts: Map<string, Text> = new Map();
  private highlightGraphics: Graphics;
  private purchasableOverlays: Map<string, Graphics> = new Map();
  private onTileClick: TileClickHandler | null = null;

  // Camera state
  private cameraX = 0;
  private cameraY = 0;
  private zoom = 1;
  private isDragging = false;
  private lastGridWidth = 0;
  private lastGridHeight = 0;
  private resizeListener: (() => void) | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartCamX = 0;
  private dragStartCamY = 0;

  // Tile click state (stored on instance so it survives renderGrid re-creates)
  private tilePointerDownX = 0;
  private tilePointerDownY = 0;

  constructor(app: Application) {
    this.app = app;
    this.gridContainer = new Container();
    this.parkBoundaryOverlay = new Graphics();
    this.parkBoundaryOverlay.eventMode = "none";
    this.highlightGraphics = new Graphics();
    this.app.stage.addChild(this.gridContainer);
    this.app.stage.addChild(this.highlightGraphics);

    this._setupInput();
  }

  setTileClickHandler(handler: TileClickHandler) {
    this.onTileClick = handler;
  }

  destroy() {
    if (this.resizeListener) {
      window.removeEventListener("resize", this.resizeListener);
      this.resizeListener = null;
    }
  }

  /** Render the full grid from game state. */
  renderGrid(grid: Grid) {
    // Clear old graphics
    this.gridContainer.removeChildren();
    this.tileGraphics.clear();
    this.tileTexts.clear();
    this.purchasableOverlays.clear();

    for (const tile of grid.tiles) {
      this._drawTile(tile);
    }

    // Park boundary: shade non-park tiles so park stands out (ceiling-view clarity)
    this._drawParkBoundaryOverlay(grid);
    this.gridContainer.addChild(this.parkBoundaryOverlay);

    this._applyCamera();
  }

  private _drawParkBoundaryOverlay(grid: Grid) {
    this.parkBoundaryOverlay.clear();
    for (const tile of grid.tiles) {
      if (tile.ownership !== "park" && tile.ownership !== "birder_lawn") {
        const px = tile.x * TILE_SIZE;
        const py = tile.y * TILE_SIZE;
        this.parkBoundaryOverlay.rect(px, py, TILE_SIZE, TILE_SIZE);
        this.parkBoundaryOverlay.fill({
          color: NON_PARK_SHADE,
          alpha: NON_PARK_SHADE_ALPHA,
        });
      }
    }
  }

  /** Efficiently update only changed tiles. */
  updateTiles(tiles: Tile[]) {
    for (const tile of tiles) {
      const key = `${tile.x},${tile.y}`;
      const existing = this.tileGraphics.get(key);
      if (existing) {
        this.gridContainer.removeChild(existing);
        const oldText = this.tileTexts.get(key);
        if (oldText) this.gridContainer.removeChild(oldText);
        const oldOverlay = this.purchasableOverlays.get(key);
        if (oldOverlay) this.gridContainer.removeChild(oldOverlay);
      }
      this._drawTile(tile);
    }
  }

  /** Highlight a selected tile. */
  highlightTile(tile: Tile | null) {
    this.highlightGraphics.clear();
    if (!tile) return;

    const x = tile.x * TILE_SIZE;
    const y = tile.y * TILE_SIZE;

    this.highlightGraphics.rect(x - 2, y - 2, TILE_SIZE + 4, TILE_SIZE + 4);
    this.highlightGraphics.stroke({ width: 3, color: 0xffffff });

    // Apply same camera transform
    this.highlightGraphics.x = this.gridContainer.x;
    this.highlightGraphics.y = this.gridContainer.y;
    this.highlightGraphics.scale = this.gridContainer.scale;
  }

  /** Show purchasable overlay on tiles adjacent to owned tiles. */
  showPurchasable(grid: Grid) {
    // Clear old overlays
    for (const [, overlay] of this.purchasableOverlays) {
      this.gridContainer.removeChild(overlay);
    }
    this.purchasableOverlays.clear();

    const ownedSet = new Set<string>();
    for (const tile of grid.tiles) {
      if (tile.ownership === "park" || tile.ownership === "birder_lawn") {
        ownedSet.add(`${tile.x},${tile.y}`);
      }
    }

    for (const tile of grid.tiles) {
      if (tile.ownership !== "unowned") continue;

      // Check adjacency
      const adjacent = [
        `${tile.x - 1},${tile.y}`,
        `${tile.x + 1},${tile.y}`,
        `${tile.x},${tile.y - 1}`,
        `${tile.x},${tile.y + 1}`,
      ];
      const isAdjacentToOwned = adjacent.some((k) => ownedSet.has(k));
      if (!isAdjacentToOwned) continue;

      const g = new Graphics();
      const px = tile.x * TILE_SIZE;
      const py = tile.y * TILE_SIZE;

      g.rect(px, py, TILE_SIZE, TILE_SIZE);
      g.fill({ color: 0xffffff, alpha: 0.08 });
      g.rect(px, py, TILE_SIZE, TILE_SIZE);
      g.stroke({ width: 1, color: 0xffd700, alpha: 0.5 });

      // Ensure overlay doesn't intercept pointer events meant for tiles below
      g.eventMode = "none";

      this.gridContainer.addChild(g);
      this.purchasableOverlays.set(`${tile.x},${tile.y}`, g);
    }
  }

  /** Camera controls. Use window size when canvas not yet laid out (e.g. right after init). */
  centerOn(gridWidth: number, gridHeight: number) {
    this.lastGridWidth = gridWidth;
    this.lastGridHeight = gridHeight;
    if (!this.resizeListener) {
      this.resizeListener = () => this._centerWithLastGrid();
      window.addEventListener("resize", this.resizeListener);
    }
    this._centerWithLastGrid();
  }

  private _centerWithLastGrid() {
    const screenW = this.app.screen.width || window.innerWidth;
    const screenH = this.app.screen.height || window.innerHeight;
    this.cameraX =
      (screenW - this.lastGridWidth * TILE_SIZE * this.zoom) / 2;
    this.cameraY =
      (screenH - this.lastGridHeight * TILE_SIZE * this.zoom) / 2;
    this._applyCamera();
  }

  private _getTileBaseColor(tile: Tile): number {
    let color = BIOME_COLORS[tile.biome as Biome] ?? 0x444444;
    if (tile.is_birder_house) color = BIRDER_HOUSE_FILL;
    else if (tile.is_house) color = HOUSE_FILL;
    const variant = (tile.x + tile.y) % 3;
    return hexLighten(color, VARIANT_OFFSETS[variant]);
  }

  private _drawTile(tile: Tile) {
    const key = `${tile.x},${tile.y}`;
    const g = new Graphics();
    const x = tile.x * TILE_SIZE;
    const y = tile.y * TILE_SIZE;
    const seed = tile.x * 1000 + tile.y;

    // Pixelized ceiling-view: draw tile as grid of small cells with variation
    const baseColor = this._getTileBaseColor(tile);
    const cells = TILE_SIZE / PIXEL_CELL;

    if (tile.biome === "ocean") {
      for (let cy = 0; cy < cells; cy++) {
        for (let cx = 0; cx < cells; cx++) {
          const wave = (cx + cy + seed) % 4 === 0 ? 12 : -6;
          const c = hexLighten(baseColor, wave);
          g.rect(x + cx * PIXEL_CELL, y + cy * PIXEL_CELL, PIXEL_CELL, PIXEL_CELL);
          g.fill({ color: c, alpha: 0.9 });
        }
      }
    } else if (tile.biome === "beach") {
      for (let cy = 0; cy < cells; cy++) {
        for (let cx = 0; cx < cells; cx++) {
          const speck = tileNoise(cx + 1, cy + 1, seed + 1);
          const c =
            speck > 0.7
              ? hexLighten(baseColor, -15)
              : hexLighten(baseColor, speck * 10);
          g.rect(x + cx * PIXEL_CELL, y + cy * PIXEL_CELL, PIXEL_CELL, PIXEL_CELL);
          g.fill({ color: c, alpha: 1 });
        }
      }
    } else {
      for (let cy = 0; cy < cells; cy++) {
        for (let cx = 0; cx < cells; cx++) {
          const nx = tileNoise(cx, cy, seed);
          const offset = Math.floor((nx - 0.5) * 14);
          const cellColor = hexLighten(baseColor, offset);
          g.rect(x + cx * PIXEL_CELL, y + cy * PIXEL_CELL, PIXEL_CELL, PIXEL_CELL);
          g.fill({ color: cellColor, alpha: 1 });
        }
      }
    }

    // River through tile (part of tile — narrow band)
    const riverEdges = tile.river_edges ?? [];
    if (riverEdges.length > 0) {
      const band = TILE_SIZE * RIVER_BAND_RATIO;
      const hasN = riverEdges.includes("n");
      const hasS = riverEdges.includes("s");
      const hasE = riverEdges.includes("e");
      const hasW = riverEdges.includes("w");
      if (hasN && hasS) {
        g.rect(x + (TILE_SIZE - band) / 2, y, band, TILE_SIZE);
        g.fill({ color: RIVER_COLOR, alpha: 0.92 });
      } else if (hasE && hasW) {
        g.rect(x, y + (TILE_SIZE - band) / 2, TILE_SIZE, band);
        g.fill({ color: RIVER_COLOR, alpha: 0.92 });
      } else if (hasN || hasS) {
        g.rect(x + (TILE_SIZE - band) / 2, y, band, TILE_SIZE);
        g.fill({ color: RIVER_COLOR, alpha: 0.92 });
      } else if (hasE || hasW) {
        g.rect(x, y + (TILE_SIZE - band) / 2, TILE_SIZE, band);
        g.fill({ color: RIVER_COLOR, alpha: 0.92 });
      }
    }

    // Subtle grid line (video-game look, not board-game)
    g.rect(x, y, TILE_SIZE, TILE_SIZE);
    g.stroke({ width: GRID_LINE_WIDTH, color: GRID_LINE_COLOR, alpha: GRID_LINE_ALPHA });

    // Park / birder border
    if (tile.ownership === "park") {
      g.rect(x, y, TILE_SIZE, TILE_SIZE);
      g.fill({ color: 0x00cc66, alpha: 0.28 });
      g.rect(x, y, TILE_SIZE, TILE_SIZE);
      g.stroke({ width: 2.5, color: 0x00ff99, alpha: 0.9 });
    } else if (tile.ownership === "birder_lawn") {
      g.rect(x, y, TILE_SIZE, TILE_SIZE);
      g.fill({ color: 0x44aadd, alpha: 0.22 });
      g.rect(x, y, TILE_SIZE, TILE_SIZE);
      g.stroke({ width: 2.5, color: 0x66ccff, alpha: 0.9 });
    }

    g.eventMode = "static";
    g.cursor = "pointer";
    g.hitArea = {
      contains: (px: number, py: number) =>
        px >= x && px <= x + TILE_SIZE && py >= y && py <= y + TILE_SIZE,
    };
    g.on("pointerdown", (e: FederatedPointerEvent) => {
      this.tilePointerDownX = e.globalX;
      this.tilePointerDownY = e.globalY;
    });
    g.on("pointerup", (e: FederatedPointerEvent) => {
      const dist = Math.sqrt(
        (e.globalX - this.tilePointerDownX) ** 2 +
          (e.globalY - this.tilePointerDownY) ** 2
      );
      if (dist < 5 && this.onTileClick) {
        this.onTileClick(tile);
      }
    });

    this.gridContainer.addChild(g);
    this.tileGraphics.set(key, g);

    const icon = this._getTileIcon(tile);
    if (icon) {
      const style = new TextStyle({ fontSize: 16 });
      const text = new Text({ text: icon, style });
      text.eventMode = "none";
      text.x = x + TILE_SIZE / 2 - text.width / 2;
      text.y = y + TILE_SIZE / 2 - text.height / 2;
      this.gridContainer.addChild(text);
      this.tileTexts.set(key, text);
    }
  }

  private _getTileIcon(tile: Tile): string | null {
    if (tile.is_birder_house) return TILE_ICONS.birder_house ?? null;
    if (tile.is_house) return TILE_ICONS.house ?? null;
    if (tile.biome === "parking_lot") return TILE_ICONS.parking_lot ?? null;
    if (tile.biome === "mall") return TILE_ICONS.mall ?? null;
    if (tile.biome === "vacant_lot") return TILE_ICONS.vacant_lot ?? null;

    if (tile.ownership === "park" || tile.ownership === "birder_lawn") {
      const parkKey = `park_${tile.biome}`;
      return TILE_ICONS[parkKey] ?? null;
    }
    return null;
  }

  private _setupInput() {
    const stage = this.app.stage;
    stage.eventMode = "static";
    stage.hitArea = this.app.screen;

    // Pan with right-click or middle-click drag
    stage.on("pointerdown", (e: FederatedPointerEvent) => {
      if (e.button === 1 || e.button === 2) {
        this.isDragging = true;
        this.dragStartX = e.globalX;
        this.dragStartY = e.globalY;
        this.dragStartCamX = this.cameraX;
        this.dragStartCamY = this.cameraY;
      }
    });

    stage.on("pointermove", (e: FederatedPointerEvent) => {
      if (this.isDragging) {
        this.cameraX = this.dragStartCamX + (e.globalX - this.dragStartX);
        this.cameraY = this.dragStartCamY + (e.globalY - this.dragStartY);
        this._applyCamera();
      }
    });

    stage.on("pointerup", () => {
      this.isDragging = false;
    });
    stage.on("pointerupoutside", () => {
      this.isDragging = false;
    });

    // Zoom with scroll wheel
    this.app.canvas.addEventListener("wheel", (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
      const newZoom = Math.max(0.3, Math.min(3, this.zoom * zoomFactor));

      // Zoom toward mouse position
      const mouseX = e.offsetX;
      const mouseY = e.offsetY;
      this.cameraX = mouseX - (mouseX - this.cameraX) * (newZoom / this.zoom);
      this.cameraY = mouseY - (mouseY - this.cameraY) * (newZoom / this.zoom);
      this.zoom = newZoom;

      this._applyCamera();
    });

    // Prevent context menu on right-click
    this.app.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  private _applyCamera() {
    this.gridContainer.x = this.cameraX;
    this.gridContainer.y = this.cameraY;
    this.gridContainer.scale.set(this.zoom);

    this.highlightGraphics.x = this.cameraX;
    this.highlightGraphics.y = this.cameraY;
    this.highlightGraphics.scale.set(this.zoom);
  }
}
