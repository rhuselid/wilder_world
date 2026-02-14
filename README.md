## Wilder World

### Concept
A grid-based, cozy-core browser game where the objective of the game is to re-wild a suburban area.

At the game start, the world is a grid made up of suburban houses, parking lots, malls, and vacant lots. The user starts with a park that is a single tile. The user has control over any land that is incorporated into their parkland.

### Gameplay Loop
The game should play like a cookie clicker. Progression is incremental: currencies and ecosystem state tick forward over time, and the player spends resources on discrete actions (land changes, species reintroductions, lot purchases).

The core gameplay loop is that the user makes changes to their parkland, which impacts the ecosystem. The more impressive and diverse the ecosystem is, the more visitors it will get and the more that houses will convert into houses of birders (with a visible change on the tile). Houses represent the local population; as the park thrives, more of them become birders.

When a house converts to a house of birders, the player can control that house's lawn composition (e.g. turn it into a meadow or plant a garden). These lawn patches act as a soft extension of incorporated parkland—they support habitat and species without being full park tiles.

The amount of birders drives the user's two currencies:
- volunteer hours (driven by birders)
- donations (driven by visitors and birders)

Volunteer hours can be used to change the landscape (e.g. detrashing, weeding invasive plants, clear cutting a meadow, planting natives, converting house lawns into gardens, etc.). Donations can be used to purchase adjacent lots or to re-introduce species into the ecosystem (e.g. a breeding pair of coyotes).

### Ecosystem Model

The ecosystem in your parkland should be modeled like a food web. Each species has certain requirements to be a part of the ecosystem and will migrate out if those conditions are not met. These include size of the parkland, variety of prey items, biome, etc.

Each tile has a biome. Biome determines which species can live on that tile. Some species require contiguous tiles of acceptable biomes to be viable (e.g. a Wolf needs a range of at least 4 tiles of woods or grasslands).

**Species entry and exit:**
- **Birds:** Most birds (e.g. Barred Owl, Red-tailed Hawk, Cedar Waxwing) can migrate in when conditions are right. Uncommon or endangered birds must be manually introduced.
- **Mammals:** Common mammals (e.g. Opossums) can migrate in; by and large, mammals must be manually introduced.
- **Plants:** All plant species must be introduced by the player (no natural colonization).
- **Fish & Amphibians** Need to be introduced by the player if not in the ecosystem at the start of the game.

### Winning the game

The player "wins" the game when they get their park declared a national park. This has size, ecosystem, and local support criteria. Local support reflects how many birders and visitors the park has attracted.

### Region

To start, we should assume that the player is in the northeast US. Example starting species may include American Robins, European Starlings, Earthworms, Oak Trees, Maple Trees, Autumn Olive, Raccoon, Eastern Gray Squirrel, etc.

---

## Getting Started

### Prerequisites
- Python 3.11+
- Node.js 18+

### Setup

From the repo root, run the setup script to create the virtual environment and install all dependencies:

```powershell
.\scripts\ensure-venv.ps1
```

For subsequent sessions, just activate the environment:

```powershell
.\scripts\activate.ps1
```

### Running the Game

Start the backend and frontend in **two separate terminals**:

```powershell
# Terminal 1 — Backend (FastAPI)
.\scripts\start-backend.ps1

# Terminal 2 — Frontend (Vite + React)
.\scripts\start-frontend.ps1
```Then open **http://localhost:5173** in your browser.

### Project Structure

```
wilder_world/
├── backend/                  # Python FastAPI backend
│   ├── app/
│   │   ├── main.py           # FastAPI entry point
│   │   ├── config.py         # Game balance constants
│   │   ├── models/           # Pydantic data models
│   │   ├── engine/           # Core simulation (tick, ecosystem, economy)
│   │   ├── data/             # Static data (species, biomes, food web)
│   │   └── routes/           # API endpoints
│   ├── tests/
│   └── requirements.txt
├── frontend/                 # React + TypeScript + PixiJS frontend
│   ├── src/
│   │   ├── App.tsx           # Main app component
│   │   ├── game/             # PixiJS grid rendering
│   │   ├── components/       # React UI (HUD, panels, journal, field guide)
│   │   ├── store/            # Zustand state management
│   │   ├── api/              # Backend API client
│   │   └── types/            # Shared TypeScript types
│   └── package.json
├── scripts/                  # Setup and launch scripts
│   ├── ensure-venv.ps1       # Create venv + install deps
│   ├── activate.ps1          # Activate existing venv
│   ├── start-backend.ps1     # Launch backend server
│   └── start-frontend.ps1    # Launch frontend dev server
└── README.md
```
