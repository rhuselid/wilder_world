"""Tests for game creation and basic mechanics."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest.mark.asyncio
async def test_root(client):
    resp = await client.get("/")
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "Wilder World"


@pytest.mark.asyncio
async def test_new_game(client):
    resp = await client.post("/game/new?seed=42")
    assert resp.status_code == 200
    data = resp.json()
    assert "game_id" in data
    assert len(data["grid"]["tiles"]) == 12 * 12

    # Should have a park tile
    park_tiles = [t for t in data["grid"]["tiles"] if t["ownership"] == "park"]
    assert len(park_tiles) == 1

    # Should have starting invasive species
    assert len(data["active_species"]) > 0


@pytest.mark.asyncio
async def test_get_game(client):
    # Create a game
    resp = await client.post("/game/new?seed=42")
    game_id = resp.json()["game_id"]

    # Retrieve it
    resp = await client.get(f"/game/{game_id}")
    assert resp.status_code == 200
    assert resp.json()["game_id"] == game_id


@pytest.mark.asyncio
async def test_tick(client):
    resp = await client.post("/game/new?seed=42")
    game_id = resp.json()["game_id"]

    # Run a tick
    resp = await client.post("/action/tick", json={"game_id": game_id, "num_ticks": 1})
    assert resp.status_code == 200
    data = resp.json()
    assert data["tick"] == 1


@pytest.mark.asyncio
async def test_buy_lot(client):
    resp = await client.post("/game/new?seed=42")
    data = resp.json()
    game_id = data["game_id"]

    # Find the park tile
    park_tile = next(t for t in data["grid"]["tiles"] if t["ownership"] == "park")
    px, py = park_tile["x"], park_tile["y"]

    # Try to buy an adjacent tile
    # Find an adjacent unowned tile
    adjacent_coords = [(px - 1, py), (px + 1, py), (px, py - 1), (px, py + 1)]
    for ax, ay in adjacent_coords:
        tile = next(
            (t for t in data["grid"]["tiles"] if t["x"] == ax and t["y"] == ay),
            None,
        )
        if tile and tile["ownership"] == "unowned":
            resp = await client.post(
                "/action/buy-lot",
                json={"game_id": game_id, "x": ax, "y": ay},
            )
            assert resp.status_code == 200
            new_data = resp.json()
            bought_tile = next(
                t
                for t in new_data["grid"]["tiles"]
                if t["x"] == ax and t["y"] == ay
            )
            assert bought_tile["ownership"] == "park"
            break


@pytest.mark.asyncio
async def test_change_biome(client):
    resp = await client.post("/game/new?seed=42")
    data = resp.json()
    game_id = data["game_id"]

    # Find the park tile
    park_tile = next(t for t in data["grid"]["tiles"] if t["ownership"] == "park")

    # Change it to woods
    resp = await client.post(
        "/action/change-biome",
        json={
            "game_id": game_id,
            "x": park_tile["x"],
            "y": park_tile["y"],
            "new_biome": "woods",
        },
    )
    assert resp.status_code == 200
    new_data = resp.json()
    changed = next(
        t
        for t in new_data["grid"]["tiles"]
        if t["x"] == park_tile["x"] and t["y"] == park_tile["y"]
    )
    assert changed["biome"] == "woods"
