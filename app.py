import datetime
import hashlib
import hmac
import json
import os
import random
import re
import threading
import time
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HOST = os.environ.get("HOST", "0.0.0.0")
try:
    PORT = int(os.environ.get("PORT", "8000"))
except ValueError:
    PORT = 8000
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
USERS_FILE = os.path.join(BASE_DIR, "users.json")
SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
PASSWORD_ITERATIONS = 100000
LEGACY_PASSWORD_ITERATIONS = 120000

DEFS = {
    "classic": {
        "moves": ["Rock", "Paper", "Scissors"],
        "beats": {
            "Rock": ["Scissors"],
            "Paper": ["Rock"],
            "Scissors": ["Paper"],
        },
    },
    "extended": {
        "moves": ["Rock", "Paper", "Scissors", "Lizard", "Spock"],
        "beats": {
            "Rock": ["Scissors", "Lizard"],
            "Paper": ["Rock", "Spock"],
            "Scissors": ["Paper", "Lizard"],
            "Lizard": ["Spock", "Paper"],
            "Spock": ["Scissors", "Rock"],
        },
    },
}

BOT_NAMES = [
    "PulseNova",
    "ByteRider",
    "NeonEcho",
    "ZeroFrame",
    "CipherRush",
    "VectorWolf",
    "RapidMint",
    "AeroShard",
    "SyncBlade",
    "DriftCore",
    "PatchKing",
    "VibeStrike",
    "CoreFlux",
    "MetaKite",
    "IonRogue",
    "ArcPilot",
]

CHALLENGE_TEMPLATES = [
    {"type": "wins", "title": "Win rounds", "target": 5, "reward_xp": 120},
    {"type": "play", "title": "Play rounds", "target": 9, "reward_xp": 100},
    {"type": "streak", "title": "Reach streak", "target": 3, "reward_xp": 130},
    {"type": "ties", "title": "Force ties", "target": 3, "reward_xp": 95},
]

ALLOWED_EMOTES = {"GG", "LOL", "FIRE", "NICE", "RIP", "WOW", "CLAP", "EZ"}

MATCH_LOCK = threading.Lock()
AUTH_LOCK = threading.Lock()
WAITING_BY_MODE = {"classic": [], "extended": []}
ROOM_WAITING = {}
PVP_TICKETS = {}
PVP_MATCHES = {}
SESSIONS = {}


def now_ts():
    return int(time.time())


def random_pick(items):
    return random.choice(items)


def normalize_username(username):
    return (username or "").strip().lower()


def normalize_email(email):
    return (email or "").strip().lower()


def normalize_room_code(room_code):
    cleaned = re.sub(r"[^A-Za-z0-9]", "", room_code or "").upper()
    return cleaned[:10]


def generate_room_code(length=6):
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(random.choice(alphabet) for _ in range(length))


def is_valid_username(username):
    return bool(re.fullmatch(r"[a-zA-Z0-9_-]{3,18}", username or ""))


def is_valid_email(email):
    return bool(re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email or ""))


def load_users():
    if not os.path.exists(USERS_FILE):
        return {}

    try:
        with open(USERS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            return data
    except Exception:
        pass

    return {}


def save_users(users):
    tmp = USERS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(users, f)
    os.replace(tmp, USERS_FILE)


def hash_password(password, salt_hex=None, iterations=PASSWORD_ITERATIONS):
    salt = bytes.fromhex(salt_hex) if salt_hex else os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return f"{salt.hex()}:{digest.hex()}"


def verify_password(password, stored_hash):
    try:
        salt_hex, expected_hex = stored_hash.split(":", 1)
    except ValueError:
        return False

    current = hash_password(password, salt_hex, PASSWORD_ITERATIONS)
    if hmac.compare_digest(current, f"{salt_hex}:{expected_hex}"):
        return True

    legacy = hash_password(password, salt_hex, LEGACY_PASSWORD_ITERATIONS)
    return hmac.compare_digest(legacy, f"{salt_hex}:{expected_hex}")


def create_session(username):
    token = uuid.uuid4().hex
    SESSIONS[token] = {"username": username, "created_at": now_ts()}
    return token


def cleanup_sessions():
    cutoff = now_ts() - SESSION_TTL_SECONDS
    stale = [token for token, entry in SESSIONS.items() if entry["created_at"] < cutoff]
    for token in stale:
        SESSIONS.pop(token, None)


def username_from_token(token):
    cleanup_sessions()
    if not token:
        return None
    entry = SESSIONS.get(token)
    return entry["username"] if entry else None


def get_winner(mode, player, cpu):
    if player == cpu:
        return "tie"
    return "win" if cpu in DEFS[mode]["beats"][player] else "lose"


def predict_player_move(mode, player_history):
    moves = DEFS[mode]["moves"]
    if len(player_history) < 3:
        return random_pick(moves)

    counts = {m: 0 for m in moves}
    for move in player_history[-10:]:
        if move in counts:
            counts[move] += 1

    return max(moves, key=lambda m: counts[m])


def predict_transition_move(mode, player_history):
    moves = DEFS[mode]["moves"]
    if len(player_history) < 3:
        return None

    last_move = player_history[-1]
    counts = {m: 0 for m in moves}

    for i in range(len(player_history) - 1):
        if player_history[i] == last_move and player_history[i + 1] in counts:
            counts[player_history[i + 1]] += 1

    top_move = max(moves, key=lambda m: counts[m])
    return top_move if counts[top_move] > 0 else None


def choose_counter(mode, predicted_move):
    moves = DEFS[mode]["moves"]
    counters = [m for m in moves if predicted_move in DEFS[mode]["beats"][m]]
    return random_pick(counters) if counters else random_pick(moves)


def cpu_move(mode, difficulty, player_history):
    moves = DEFS[mode]["moves"]

    if difficulty == "random":
        return random_pick(moves)

    if difficulty == "adaptive":
        predicted = predict_player_move(mode, player_history)
        return choose_counter(mode, predicted)

    if difficulty == "pro":
        if random.random() < 0.15:
            return random_pick(moves)

        transition_pick = predict_transition_move(mode, player_history)
        if transition_pick and random.random() < 0.65:
            return choose_counter(mode, transition_pick)

        predicted = predict_player_move(mode, player_history)
        return choose_counter(mode, predicted)

    return random_pick(moves)


def make_daily_challenge():
    today = datetime.date.today()
    seed = int(today.strftime("%Y%m%d"))
    rng = random.Random(seed)
    template = CHALLENGE_TEMPLATES[seed % len(CHALLENGE_TEMPLATES)].copy()

    if template["type"] == "wins":
        template["target"] = rng.choice([4, 5, 6])
    elif template["type"] == "play":
        template["target"] = rng.choice([8, 9, 10])
    elif template["type"] == "streak":
        template["target"] = rng.choice([3, 4])
    elif template["type"] == "ties":
        template["target"] = rng.choice([2, 3, 4])

    template["id"] = today.isoformat()
    return template


def build_leaderboard(user_name, user_rating):
    today = datetime.date.today()
    rng = random.Random(int(today.strftime("%Y%m%d")) + 77)

    bot_rows = []
    for name in BOT_NAMES:
        base = rng.randint(900, 1800)
        drift = rng.randint(-40, 40)
        bot_rows.append({"name": name, "rating": max(700, base + drift)})

    user_row = {"name": user_name[:18] or "You", "rating": max(100, user_rating)}
    all_rows = bot_rows + [user_row]
    all_rows.sort(key=lambda x: x["rating"], reverse=True)

    top = all_rows[:10]
    user_rank = next((i + 1 for i, row in enumerate(all_rows) if row["name"] == user_row["name"]), len(all_rows))

    return {"top": top, "user_rank": user_rank, "pool_size": len(all_rows)}


def prune_stale_data():
    cutoff_waiting = now_ts() - 120
    cutoff_matches = now_ts() - 3600

    for mode in WAITING_BY_MODE:
        WAITING_BY_MODE[mode] = [
            tid for tid in WAITING_BY_MODE[mode]
            if tid in PVP_TICKETS and PVP_TICKETS[tid]["created_at"] >= cutoff_waiting
        ]

    stale_tickets = [tid for tid, tk in PVP_TICKETS.items() if tk["created_at"] < cutoff_waiting and not tk.get("match_id")]
    for tid in stale_tickets:
        PVP_TICKETS.pop(tid, None)

    stale_rooms = []
    for room_code, ticket_id in ROOM_WAITING.items():
        if ticket_id not in PVP_TICKETS:
            stale_rooms.append(room_code)
            continue

        t = PVP_TICKETS[ticket_id]
        if t.get("match_id") or t["created_at"] < cutoff_waiting:
            stale_rooms.append(room_code)

    for room_code in stale_rooms:
        ROOM_WAITING.pop(room_code, None)

    stale_matches = [mid for mid, m in PVP_MATCHES.items() if m["updated_at"] < cutoff_matches]
    for mid in stale_matches:
        PVP_MATCHES.pop(mid, None)


def make_match(player_a, player_b):
    match_id = uuid.uuid4().hex[:12]
    match = {
        "id": match_id,
        "mode": player_a["mode"],
        "target": min(player_a["target"], player_b["target"]),
        "players": {
            player_a["player_id"]: {
                "name": player_a["name"],
                "rating": player_a["rating"],
                "score": 0,
                "username": player_a["username"],
            },
            player_b["player_id"]: {
                "name": player_b["name"],
                "rating": player_b["rating"],
                "score": 0,
                "username": player_b["username"],
            },
        },
        "moves": {},
        "round": 1,
        "winner_id": None,
        "history": [],
        "emotes": [],
        "emote_seq": 0,
        "updated_at": now_ts(),
    }
    PVP_MATCHES[match_id] = match
    return match


def get_opponent_id(match, my_id):
    for pid in match["players"]:
        if pid != my_id:
            return pid
    return None


def serialize_match_for_ticket(ticket):
    match_id = ticket.get("match_id")
    if not match_id or match_id not in PVP_MATCHES:
        return None

    match = PVP_MATCHES[match_id]
    my_id = ticket["player_id"]
    if my_id not in match["players"]:
        return None

    opp_id = get_opponent_id(match, my_id)
    my_player = match["players"][my_id]
    opp_player = match["players"][opp_id]

    return {
        "match_id": match["id"],
        "mode": match["mode"],
        "target": match["target"],
        "round": match["round"],
        "winner_id": match["winner_id"],
        "my_id": my_id,
        "opponent_id": opp_id,
        "my": {
            "id": my_id,
            "name": my_player["name"],
            "rating": my_player["rating"],
            "score": my_player["score"],
        },
        "opponent": {
            "id": opp_id,
            "name": opp_player["name"],
            "rating": opp_player["rating"],
            "score": opp_player["score"],
        },
        "moves_submitted": len(match["moves"]),
        "history": match["history"][-16:],
        "emotes": match["emotes"][-25:],
    }


def join_pvp(username, rating, mode, target, queue_type="public", room_code=""):
    prune_stale_data()

    ticket_id = uuid.uuid4().hex[:12]
    player_id = uuid.uuid4().hex[:10]
    ticket = {
        "ticket_id": ticket_id,
        "player_id": player_id,
        "username": username,
        "name": username[:18] or "You",
        "rating": max(100, int(rating)),
        "mode": mode,
        "target": target,
        "queue_type": queue_type,
        "room_code": room_code,
        "created_at": now_ts(),
        "match_id": None,
    }
    PVP_TICKETS[ticket_id] = ticket

    if queue_type == "private":
        if not room_code or len(room_code) < 4:
            return {"error": "Room code must be 4-10 characters"}

        other_ticket_id = ROOM_WAITING.get(room_code)
        if not other_ticket_id:
            ROOM_WAITING[room_code] = ticket_id
            return {
                "status": "waiting",
                "ticket": ticket_id,
                "player_id": player_id,
                "queue_type": "private",
                "room_code": room_code,
            }

        if other_ticket_id not in PVP_TICKETS:
            ROOM_WAITING[room_code] = ticket_id
            return {
                "status": "waiting",
                "ticket": ticket_id,
                "player_id": player_id,
                "queue_type": "private",
                "room_code": room_code,
            }

        other = PVP_TICKETS[other_ticket_id]
        if other.get("match_id") is not None or other.get("mode") != mode:
            ROOM_WAITING[room_code] = ticket_id
            return {
                "status": "waiting",
                "ticket": ticket_id,
                "player_id": player_id,
                "queue_type": "private",
                "room_code": room_code,
            }

        match = make_match(ticket, other)
        ticket["match_id"] = match["id"]
        other["match_id"] = match["id"]
        ROOM_WAITING.pop(room_code, None)
        return {
            "status": "matched",
            "ticket": ticket_id,
            "player_id": player_id,
            "queue_type": "private",
            "room_code": room_code,
            "match": serialize_match_for_ticket(ticket),
        }

    queue = WAITING_BY_MODE[mode]
    other_ticket_id = None
    while queue:
        cand = queue.pop(0)
        if cand in PVP_TICKETS and PVP_TICKETS[cand].get("match_id") is None and cand != ticket_id:
            other_ticket_id = cand
            break

    if not other_ticket_id:
        queue.append(ticket_id)
        return {"status": "waiting", "ticket": ticket_id, "player_id": player_id, "queue_type": "public"}

    other = PVP_TICKETS[other_ticket_id]
    match = make_match(ticket, other)
    ticket["match_id"] = match["id"]
    other["match_id"] = match["id"]

    return {
        "status": "matched",
        "ticket": ticket_id,
        "player_id": player_id,
        "queue_type": "public",
        "match": serialize_match_for_ticket(ticket),
    }


def pvp_status(ticket_id):
    prune_stale_data()

    ticket = PVP_TICKETS.get(ticket_id)
    if not ticket:
        return {"status": "expired"}, 404

    if not ticket.get("match_id"):
        elapsed = max(0, now_ts() - ticket["created_at"])
        return {
            "status": "waiting",
            "ticket": ticket_id,
            "elapsed": elapsed,
            "queue_type": ticket.get("queue_type", "public"),
            "room_code": ticket.get("room_code", ""),
        }, 200

    serialized = serialize_match_for_ticket(ticket)
    if not serialized:
        return {"status": "expired"}, 404

    return {"status": "matched", "ticket": ticket_id, "match": serialized}, 200


def authorize_ticket(ticket_id, auth_token):
    ticket = PVP_TICKETS.get(ticket_id)
    if not ticket:
        return None, ("Invalid ticket", 404)

    username = username_from_token(auth_token)
    if not username:
        return None, ("Unauthorized", 401)

    if username != ticket.get("username"):
        return None, ("Forbidden", 403)

    return ticket, None


def pvp_move(ticket_id, move, auth_token):
    ticket, error = authorize_ticket(ticket_id, auth_token)
    if error:
        return {"error": error[0]}, error[1]

    match_id = ticket.get("match_id")
    if not match_id or match_id not in PVP_MATCHES:
        return {"error": "No active match"}, 400

    match = PVP_MATCHES[match_id]
    player_id = ticket["player_id"]

    if match["winner_id"] is not None:
        return {"error": "Match finished"}, 400

    if move not in DEFS[match["mode"]]["moves"]:
        return {"error": "Invalid move"}, 400

    match["moves"][player_id] = move
    match["updated_at"] = now_ts()

    if len(match["moves"]) < 2:
        return {"status": "locked", "message": "Move received. Waiting for opponent."}, 200

    ids = list(match["players"].keys())
    p1, p2 = ids[0], ids[1]
    m1 = match["moves"].get(p1)
    m2 = match["moves"].get(p2)

    r1 = get_winner(match["mode"], m1, m2)
    r2 = "tie" if r1 == "tie" else ("lose" if r1 == "win" else "win")

    if r1 == "win":
        match["players"][p1]["score"] += 1
        round_winner = p1
    elif r2 == "win":
        match["players"][p2]["score"] += 1
        round_winner = p2
    else:
        round_winner = None

    match["history"].append(
        {
            "round": match["round"],
            "p1_id": p1,
            "p2_id": p2,
            "p1_move": m1,
            "p2_move": m2,
            "winner_id": round_winner,
        }
    )

    if match["players"][p1]["score"] >= match["target"]:
        match["winner_id"] = p1
    elif match["players"][p2]["score"] >= match["target"]:
        match["winner_id"] = p2

    match["round"] += 1
    match["moves"] = {}
    match["updated_at"] = now_ts()

    return {"status": "resolved"}, 200


def pvp_emote(ticket_id, emote, auth_token):
    ticket, error = authorize_ticket(ticket_id, auth_token)
    if error:
        return {"error": error[0]}, error[1]

    match_id = ticket.get("match_id")
    if not match_id or match_id not in PVP_MATCHES:
        return {"error": "No active match"}, 400

    if emote not in ALLOWED_EMOTES:
        return {"error": "Invalid emote"}, 400

    match = PVP_MATCHES[match_id]
    player_id = ticket["player_id"]

    match["emote_seq"] += 1
    match["emotes"].append(
        {
            "seq": match["emote_seq"],
            "player_id": player_id,
            "name": ticket["name"],
            "emote": emote,
            "ts": now_ts(),
        }
    )
    match["emotes"] = match["emotes"][-80:]
    match["updated_at"] = now_ts()

    return {"status": "ok"}, 200


USERS = load_users()


class Handler(SimpleHTTPRequestHandler):
    def _send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)

        if parsed.path == "/api/daily":
            self._send_json(make_daily_challenge())
            return

        if parsed.path == "/api/leaderboard":
            query = parse_qs(parsed.query)
            user_name = query.get("name", ["You"])[0]
            try:
                user_rating = int(query.get("rating", ["1000"])[0])
            except ValueError:
                user_rating = 1000

            self._send_json(build_leaderboard(user_name, user_rating))
            return

        if parsed.path == "/api/pvp/status":
            query = parse_qs(parsed.query)
            ticket_id = query.get("ticket", [""])[0]
            with MATCH_LOCK:
                payload, status = pvp_status(ticket_id)
            self._send_json(payload, status)
            return

        if parsed.path == "/api/pvp/room-code":
            self._send_json({"room_code": generate_room_code()})
            return

        super().do_GET()

    def do_POST(self):
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(content_length).decode("utf-8") if content_length else "{}"
            data = json.loads(raw)
        except json.JSONDecodeError:
            self._send_json({"error": "Invalid JSON"}, 400)
            return

        if self.path == "/api/auth/register":
            username = normalize_username(str(data.get("username", "")))
            email = normalize_email(str(data.get("email", "")))
            password = str(data.get("password", ""))

            if not is_valid_username(username):
                self._send_json({"error": "Username must be 3-18 chars: letters, numbers, _ or -"}, 400)
                return

            if len(password) < 6:
                self._send_json({"error": "Password must be at least 6 characters"}, 400)
                return

            # Backward compatibility for older clients that don't send email.
            if not email:
                email = f"{username}@local.game"
            elif not is_valid_email(email):
                self._send_json({"error": "Enter a valid email address"}, 400)
                return

            with AUTH_LOCK:
                if username in USERS:
                    self._send_json({"error": "Username already exists"}, 409)
                    return

                for existing in USERS.values():
                    if existing.get("email", "") == email:
                        self._send_json({"error": "Email already exists"}, 409)
                        return

                USERS[username] = {
                    "password_hash": hash_password(password),
                    "email": email,
                    "created_at": now_ts(),
                }
                save_users(USERS)

            self._send_json({"status": "ok"})
            return

        if self.path == "/api/auth/login":
            identifier = str(data.get("username", ""))
            password = str(data.get("password", ""))
            username = normalize_username(identifier)

            with AUTH_LOCK:
                user = USERS.get(username)
                if not user:
                    ident_email = normalize_email(identifier)
                    for name, entry in USERS.items():
                        if entry.get("email", "") == ident_email:
                            user = entry
                            username = name
                            break

            if not user or not verify_password(password, user.get("password_hash", "")):
                self._send_json({"error": "Invalid username or password"}, 401)
                return

            with AUTH_LOCK:
                token = create_session(username)

            self._send_json({"status": "ok", "token": token, "username": username})
            return

        if self.path == "/api/auth/me":
            token = str(data.get("token", ""))
            with AUTH_LOCK:
                username = username_from_token(token)

            if not username:
                self._send_json({"error": "Invalid session"}, 401)
                return

            self._send_json({"status": "ok", "username": username})
            return

        if self.path == "/api/play":
            try:
                mode = data.get("mode", "classic")
                difficulty = data.get("difficulty", "random")
                player_move = data.get("player_move")
                player_history = data.get("player_history", [])

                if mode not in DEFS:
                    self._send_json({"error": "Invalid mode"}, 400)
                    return

                if difficulty not in {"random", "adaptive", "pro"}:
                    self._send_json({"error": "Invalid difficulty"}, 400)
                    return

                if player_move not in DEFS[mode]["moves"]:
                    self._send_json({"error": "Invalid player move"}, 400)
                    return

                cpu = cpu_move(mode, difficulty, player_history)
                result = get_winner(mode, player_move, cpu)
                self._send_json({"cpu_move": cpu, "result": result})
            except Exception:
                self._send_json({"error": "Server error"}, 500)
            return

        if self.path == "/api/pvp/join":
            token = str(data.get("auth_token", ""))
            mode = str(data.get("mode", "classic"))
            target = int(data.get("target", 5))
            rating = int(data.get("rating", 1000))
            queue_type = str(data.get("queue_type", "public")).lower()
            room_code = normalize_room_code(str(data.get("room_code", "")))

            with AUTH_LOCK:
                username = username_from_token(token)

            if not username:
                self._send_json({"error": "Login required"}, 401)
                return

            if mode not in DEFS:
                self._send_json({"error": "Invalid mode"}, 400)
                return

            if queue_type not in {"public", "private"}:
                self._send_json({"error": "Invalid queue type"}, 400)
                return

            target = min(max(target, 3), 15)
            with MATCH_LOCK:
                payload = join_pvp(username, rating, mode, target, queue_type, room_code)
            if payload.get("error"):
                self._send_json(payload, 400)
                return
            self._send_json(payload)
            return

        if self.path == "/api/pvp/move":
            ticket = str(data.get("ticket", ""))
            move = str(data.get("move", ""))
            token = str(data.get("auth_token", ""))
            with MATCH_LOCK:
                payload, status = pvp_move(ticket, move, token)
            self._send_json(payload, status)
            return

        if self.path == "/api/pvp/emote":
            ticket = str(data.get("ticket", ""))
            emote = str(data.get("emote", ""))
            token = str(data.get("auth_token", ""))
            with MATCH_LOCK:
                payload, status = pvp_emote(ticket, emote, token)
            self._send_json(payload, status)
            return

        self._send_json({"error": "Not found"}, 404)


def run():
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Server running at http://{HOST}:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    run()
