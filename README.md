# Rock Paper Scissors - Competitive Arena (Python + Web)

## Run

```bash
python app.py
```

Open:

```text
http://127.0.0.1:8000
```

## Online PvP modes

- `Public Match`: joins open queue, matched with any waiting player in same mode.
- `Private Room`: join by room code to play with friends directly.

## Play with friends (room code)

1. Both players login.
2. Set `Opponent = Online PvP`.
3. Set `Online Queue = Private Room`.
4. One player clicks `Get Code` and shares the code.
5. Both players enter the same code and click `New Match`.
6. Match starts when both are in that room.

## Existing systems

- Account register/login
- Ranked + ELO divisions
- Battle pass XP + daily quest
- Emotes in online matches

## API endpoints

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/me`
- `POST /api/play`
- `GET /api/daily`
- `GET /api/leaderboard?name=You&rating=1000`
- `GET /api/pvp/room-code`
- `POST /api/pvp/join` (`queue_type`: `public`/`private`, optional `room_code`)
- `GET /api/pvp/status?ticket=...`
- `POST /api/pvp/move`
- `POST /api/pvp/emote`

## Deploy on Render

1. Push this project to GitHub.
2. In Render, create a new `Web Service` from your repo.
3. Render will detect `render.yaml` and use:
   - `startCommand: python app.py`
4. Deploy and open your Render URL.

Notes:
- `app.py` now reads `PORT`/`HOST` env vars automatically.
- Current storage is local file + memory (`users.json`, in-memory matches), so restarts reset active match queues.
