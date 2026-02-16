const defs = {
  classic: {
    moves: ["Rock", "Paper", "Scissors"],
    hotkeys: { r: "Rock", p: "Paper", s: "Scissors" }
  },
  extended: {
    moves: ["Rock", "Paper", "Scissors", "Lizard", "Spock"],
    hotkeys: { r: "Rock", p: "Paper", s: "Scissors", l: "Lizard", k: "Spock" }
  }
};

const moveEmojis = {
  Rock: "🪨",
  Paper: "📄",
  Scissors: "✂️",
  Lizard: "🦎",
  Spock: "🖖"
};

const emoteList = ["GG", "LOL", "FIRE", "NICE", "RIP", "WOW", "CLAP", "EZ"];

const profileDefaults = {
  playerName: "Guest",
  rating: 1000,
  totalWins: 0,
  totalLosses: 0,
  totalTies: 0,
  xp: 0,
  level: 1,
  dailyId: "",
  dailyProgress: 0,
  dailyClaimed: false
};

const state = {
  auth: {
    token: localStorage.getItem("rpsAuthToken") || "",
    username: "",
    loggedIn: false
  },
  opponentType: "cpu",
  queue: "casual",
  mode: "classic",
  difficulty: "pro",
  target: 10,
  timerSeconds: 8,
  timerLeft: 8,
  timerId: null,
  playerScore: 0,
  cpuScore: 0,
  streak: 0,
  history: [],
  playerHistory: [],
  busy: false,
  matchOver: false,
  ratingDelta: 0,
  daily: null,
  profile: { ...profileDefaults },
  online: {
    ticket: "",
    matchId: "",
    queueType: "public",
    roomCode: "",
    pollId: null,
    opponentName: "Opponent",
    opponentRating: 1000,
    lastHistoryRound: 0,
    lastEmoteSeq: 0,
    moveLocked: false,
    waiting: false,
    myId: ""
  }
};

const authUserEl = document.getElementById("authUser");
const authEmailEl = document.getElementById("authEmail");
const authPassEl = document.getElementById("authPass");
const registerBtnEl = document.getElementById("registerBtn");
const loginBtnEl = document.getElementById("loginBtn");
const openAuthBtnEl = document.getElementById("openAuthBtn");
const closeAuthBtnEl = document.getElementById("closeAuthBtn");
const authModalEl = document.getElementById("authModal");
const authBackdropEl = document.getElementById("authBackdrop");
const logoutBtnEl = document.getElementById("logoutBtn");
const authStatusEl = document.getElementById("authStatus");
const authModalStatusEl = document.getElementById("authModalStatus");

const playerNameEl = document.getElementById("playerName");
const opponentTypeEl = document.getElementById("opponentType");
const onlineQueueTypeEl = document.getElementById("onlineQueueType");
const roomCodeEl = document.getElementById("roomCode");
const genRoomBtnEl = document.getElementById("genRoomBtn");
const queueEl = document.getElementById("queue");
const modeEl = document.getElementById("mode");
const difficultyEl = document.getElementById("difficulty");
const targetEl = document.getElementById("target");
const timerEl = document.getElementById("timer");
const choicesEl = document.getElementById("choices");
const leftLabelEl = document.getElementById("leftLabel");
const rightLabelEl = document.getElementById("rightLabel");
const playerScoreEl = document.getElementById("playerScore");
const cpuScoreEl = document.getElementById("cpuScore");
const roundTextEl = document.getElementById("roundText");
const streakTextEl = document.getElementById("streakText");
const timerTextEl = document.getElementById("timerText");
const playerMoveEl = document.getElementById("playerMove");
const cpuMoveEl = document.getElementById("cpuMove");
const outcomeEl = document.getElementById("outcome");
const historyListEl = document.getElementById("historyList");
const divisionTextEl = document.getElementById("divisionText");
const ratingTextEl = document.getElementById("ratingText");
const ratingDeltaEl = document.getElementById("ratingDelta");
const totalWinsEl = document.getElementById("totalWins");
const totalLossesEl = document.getElementById("totalLosses");
const totalTiesEl = document.getElementById("totalTies");
const winRateEl = document.getElementById("winRate");
const levelTextEl = document.getElementById("levelText");
const xpFillEl = document.getElementById("xpFill");
const xpTextEl = document.getElementById("xpText");
const dailyTitleEl = document.getElementById("dailyTitle");
const dailyProgressEl = document.getElementById("dailyProgress");
const dailyRewardEl = document.getElementById("dailyReward");
const dailyStateEl = document.getElementById("dailyState");
const yourRankEl = document.getElementById("yourRank");
const leaderboardListEl = document.getElementById("leaderboardList");
const emotePanelEl = document.getElementById("emotePanel");
const emoteButtonsEl = document.getElementById("emoteButtons");
const emoteFeedEl = document.getElementById("emoteFeed");
const newMatchEl = document.getElementById("newMatch");

function profileStorageKey(username) {
  const id = (username || "guest").toLowerCase();
  return `rpsProfileV5:${id}`;
}

function normalizeRoomCode(value) {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
}

function loadProfileForUser(username) {
  try {
    const raw = localStorage.getItem(profileStorageKey(username));
    if (!raw) {
      const base = { ...profileDefaults };
      base.playerName = username || "Guest";
      return base;
    }

    const parsed = JSON.parse(raw);
    return {
      playerName: username || "Guest",
      rating: Number(parsed.rating) || profileDefaults.rating,
      totalWins: Number(parsed.totalWins) || 0,
      totalLosses: Number(parsed.totalLosses) || 0,
      totalTies: Number(parsed.totalTies) || 0,
      xp: Number(parsed.xp) || 0,
      level: Number(parsed.level) || 1,
      dailyId: String(parsed.dailyId || ""),
      dailyProgress: Number(parsed.dailyProgress) || 0,
      dailyClaimed: Boolean(parsed.dailyClaimed)
    };
  } catch {
    const base = { ...profileDefaults };
    base.playerName = username || "Guest";
    return base;
  }
}

function saveProfile() {
  localStorage.setItem(profileStorageKey(state.auth.username), JSON.stringify(state.profile));
}

function setAuthStatus(text) {
  authStatusEl.textContent = text;
  if (authModalStatusEl) authModalStatusEl.textContent = text;
}

function openAuthModal() {
  if (authModalEl) authModalEl.classList.remove("hidden");
}

function closeAuthModal() {
  if (authModalEl) authModalEl.classList.add("hidden");
}

function updateOnlineControls() {
  const logged = state.auth.loggedIn;
  const privateRoom = onlineQueueTypeEl.value === "private";
  const online = state.opponentType === "online";

  onlineQueueTypeEl.disabled = !logged;
  roomCodeEl.disabled = !logged || !privateRoom;
  genRoomBtnEl.disabled = !logged || !privateRoom;
  difficultyEl.disabled = online;
  timerEl.disabled = online;
}

function updateAuthUI() {
  if (state.auth.loggedIn) {
    setAuthStatus(`Logged in as ${state.auth.username}`);
    openAuthBtnEl.style.display = "none";
    logoutBtnEl.style.display = "inline-flex";
    logoutBtnEl.disabled = false;
    closeAuthModal();
  } else {
    setAuthStatus("Guest mode. Login required for Online PvP.");
    openAuthBtnEl.style.display = "inline-flex";
    logoutBtnEl.style.display = "none";
    logoutBtnEl.disabled = true;
    openAuthModal();
  }

  playerNameEl.value = state.profile.playerName;
  leftLabelEl.textContent = state.profile.playerName;
}

function getDivision(rating) {
  if (rating >= 1600) return "Diamond";
  if (rating >= 1400) return "Platinum";
  if (rating >= 1250) return "Gold";
  if (rating >= 1100) return "Silver";
  return "Bronze";
}

function getCpuRating() {
  const baseByDifficulty = { random: 900, adaptive: 1125, pro: 1300 };
  const modeBonus = state.mode === "extended" ? 40 : 0;
  return baseByDifficulty[state.difficulty] + modeBonus;
}

function calculateEloDelta(playerRating, enemyRating, matchScore) {
  const expected = 1 / (1 + Math.pow(10, (enemyRating - playerRating) / 400));
  const kFactor = 24;
  return Math.round(kFactor * (matchScore - expected));
}

function xpNeededForLevel(level) {
  return 100 + (level - 1) * 20;
}

function grantXp(amount) {
  state.profile.xp += amount;
  while (state.profile.xp >= xpNeededForLevel(state.profile.level)) {
    state.profile.xp -= xpNeededForLevel(state.profile.level);
    state.profile.level += 1;
  }
  saveProfile();
  updatePassUI();
}

function updatePassUI() {
  const need = xpNeededForLevel(state.profile.level);
  const pct = Math.max(0, Math.min(100, (state.profile.xp / need) * 100));
  levelTextEl.textContent = `Level ${state.profile.level}`;
  xpTextEl.textContent = `${state.profile.xp} / ${need} XP`;
  xpFillEl.style.width = `${pct}%`;
}

function applyDailyRoundProgress(result) {
  if (!state.daily || state.profile.dailyClaimed) return;

  if (state.daily.type === "wins" && result === "win") state.profile.dailyProgress += 1;
  if (state.daily.type === "play") state.profile.dailyProgress += 1;
  if (state.daily.type === "ties" && result === "tie") state.profile.dailyProgress += 1;

  checkDailyClaim();
}

function applyDailyStreakProgress() {
  if (!state.daily || state.profile.dailyClaimed) return;
  if (state.daily.type !== "streak") return;

  state.profile.dailyProgress = Math.max(state.profile.dailyProgress, state.streak);
  checkDailyClaim();
}

function checkDailyClaim() {
  if (!state.daily) return;

  const done = state.profile.dailyProgress >= state.daily.target;
  if (done && !state.profile.dailyClaimed) {
    state.profile.dailyClaimed = true;
    grantXp(state.daily.reward_xp);
    dailyStateEl.textContent = `Completed +${state.daily.reward_xp} XP`;
  }

  saveProfile();
  updateDailyUI();
}

function updateDailyUI() {
  if (!state.daily) {
    dailyTitleEl.textContent = "Daily unavailable";
    dailyProgressEl.textContent = "0 / 0";
    dailyRewardEl.textContent = "Reward: 0 XP";
    dailyStateEl.textContent = "Offline";
    return;
  }

  dailyTitleEl.textContent = state.daily.title;
  dailyProgressEl.textContent = `${Math.min(state.profile.dailyProgress, state.daily.target)} / ${state.daily.target}`;
  dailyRewardEl.textContent = `Reward: ${state.daily.reward_xp} XP`;
  dailyStateEl.textContent = state.profile.dailyClaimed ? "Completed" : "In progress";
}

async function apiPost(path, payload) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

async function loadDailyChallenge() {
  try {
    const response = await fetch("/api/daily");
    if (!response.ok) throw new Error("daily failed");
    state.daily = await response.json();

    if (state.profile.dailyId !== state.daily.id) {
      state.profile.dailyId = state.daily.id;
      state.profile.dailyProgress = 0;
      state.profile.dailyClaimed = false;
      saveProfile();
    }

    updateDailyUI();
  } catch {
    state.daily = null;
    updateDailyUI();
  }
}

async function refreshLeaderboard() {
  try {
    const params = new URLSearchParams({ name: state.profile.playerName, rating: String(state.profile.rating) });
    const response = await fetch(`/api/leaderboard?${params.toString()}`);
    if (!response.ok) throw new Error("leaderboard failed");
    const data = await response.json();

    yourRankEl.textContent = `Your rank: #${data.user_rank} / ${data.pool_size}`;
    leaderboardListEl.innerHTML = "";
    data.top.forEach((row, index) => {
      const li = document.createElement("li");
      li.textContent = `${index + 1}. ${row.name} - ${row.rating}`;
      leaderboardListEl.appendChild(li);
    });
  } catch {
    yourRankEl.textContent = "Your rank: unavailable";
    leaderboardListEl.innerHTML = "<li>Leaderboard offline</li>";
  }
}

function updateRankUI() {
  const rating = state.profile.rating;
  divisionTextEl.textContent = getDivision(rating);
  ratingTextEl.textContent = `ELO ${rating}`;

  if (state.queue !== "ranked") {
    ratingDeltaEl.textContent = "Ranked updates only in Ranked queue";
    return;
  }

  if (state.ratingDelta === 0) ratingDeltaEl.textContent = "No ranked result yet";
  else if (state.ratingDelta > 0) ratingDeltaEl.textContent = `+${state.ratingDelta} ELO this match`;
  else ratingDeltaEl.textContent = `${state.ratingDelta} ELO this match`;
}

function updateProfileStatsUI() {
  const { totalWins, totalLosses, totalTies } = state.profile;
  const totalGames = totalWins + totalLosses + totalTies;
  const winRate = totalGames ? ((totalWins / totalGames) * 100).toFixed(1) : "0.0";

  totalWinsEl.textContent = String(totalWins);
  totalLossesEl.textContent = String(totalLosses);
  totalTiesEl.textContent = String(totalTies);
  winRateEl.textContent = `${winRate}%`;
}

function addHistory(line, outcome) {
  state.history.unshift({ line, outcome });
  state.history = state.history.slice(0, 10);
  historyListEl.innerHTML = "";
  state.history.forEach(item => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="${item.outcome}">${item.line}</span>`;
    historyListEl.appendChild(li);
  });
}

function formatMove(move) {
  if (moveEmojis[move]) return moveEmojis[move];
  if (move === "No Move") return "⏳";
  if (move === "Auto-Point") return "🤖";
  return "❔";
}

function addEmoteFeed(line) {
  const li = document.createElement("li");
  li.textContent = line;
  emoteFeedEl.prepend(li);
  while (emoteFeedEl.children.length > 16) {
    emoteFeedEl.removeChild(emoteFeedEl.lastChild);
  }
}

function updateScores() {
  playerScoreEl.textContent = String(state.playerScore);
  cpuScoreEl.textContent = String(state.cpuScore);
  streakTextEl.textContent = `Streak: ${state.streak}`;
}

function setChoicesDisabled(disabled) {
  document.querySelectorAll(".choice-btn").forEach(btn => {
    btn.disabled = disabled;
  });
}

function setEmoteEnabled(enabled) {
  document.querySelectorAll(".emote-btn").forEach(btn => {
    btn.disabled = !enabled;
  });
}

function setTimerLabel() {
  if (state.opponentType === "online") {
    timerTextEl.textContent = "Online mode: no timeout";
    timerTextEl.classList.remove("urgent");
    return;
  }

  timerTextEl.textContent = `Time Left: ${state.timerLeft}s`;
  timerTextEl.classList.toggle("urgent", state.timerLeft <= 2);
}

function clearRoundTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function startRoundTimer() {
  clearRoundTimer();
  if (state.opponentType === "online") {
    setTimerLabel();
    return;
  }

  state.timerLeft = state.timerSeconds;
  setTimerLabel();
  if (state.matchOver) return;

  state.timerId = setInterval(() => {
    state.timerLeft -= 1;
    setTimerLabel();
    if (state.timerLeft > 0) return;
    clearRoundTimer();
    if (state.busy || state.matchOver) return;
    handleTimeoutLoss();
  }, 1000);
}

function applyStatsFromResult(result, reason = "") {
  if (result === "win") {
    state.playerScore += state.streak >= 2 ? 2 : 1;
    state.streak += 1;
    state.profile.totalWins += 1;
    outcomeEl.textContent = "You win this round";
    outcomeEl.className = "win";
    roundTextEl.textContent = "Point secured";
    grantXp(18);
  } else if (result === "lose") {
    state.cpuScore += 1;
    state.streak = 0;
    state.profile.totalLosses += 1;
    outcomeEl.textContent = reason ? `Opponent wins (${reason})` : "Opponent wins this round";
    outcomeEl.className = "lose";
    roundTextEl.textContent = reason ? "You ran out of time" : "Opponent answered back";
    grantXp(8);
  } else {
    state.profile.totalTies += 1;
    outcomeEl.textContent = "Tie";
    outcomeEl.className = "tie";
    roundTextEl.textContent = "Deadlock";
    grantXp(10);
  }

  applyDailyRoundProgress(result);
  applyDailyStreakProgress();
  saveProfile();
  updateProfileStatsUI();
  updateScores();
}

function applyOnlineProfileResult(result, reason = "") {
  if (result === "win") {
    state.streak += 1;
    state.profile.totalWins += 1;
    outcomeEl.textContent = "You win this round";
    outcomeEl.className = "win";
    roundTextEl.textContent = "Point secured";
    grantXp(18);
  } else if (result === "lose") {
    state.streak = 0;
    state.profile.totalLosses += 1;
    outcomeEl.textContent = reason ? `Opponent wins (${reason})` : "Opponent wins this round";
    outcomeEl.className = "lose";
    roundTextEl.textContent = reason ? "You ran out of time" : "Opponent answered back";
    grantXp(8);
  } else {
    state.profile.totalTies += 1;
    outcomeEl.textContent = "Tie";
    outcomeEl.className = "tie";
    roundTextEl.textContent = "Deadlock";
    grantXp(10);
  }

  applyDailyRoundProgress(result);
  applyDailyStreakProgress();
  saveProfile();
  updateProfileStatsUI();
  updateScores();
}

function finishCpuMatchIfNeeded() {
  if (state.playerScore < state.target && state.cpuScore < state.target) return false;
  if (state.matchOver) return true;

  state.matchOver = true;
  clearRoundTimer();
  setChoicesDisabled(true);

  const playerWonMatch = state.playerScore > state.cpuScore;
  roundTextEl.textContent = playerWonMatch ? "Match won. Strong performance." : "CPU took the match.";

  if (state.queue === "ranked") {
    const enemy = getCpuRating();
    const score = playerWonMatch ? 1 : 0;
    const delta = calculateEloDelta(state.profile.rating, enemy, score);
    state.profile.rating = Math.max(100, state.profile.rating + delta);
    state.ratingDelta = delta;
    saveProfile();
  } else {
    state.ratingDelta = 0;
  }

  grantXp(playerWonMatch ? 50 : 20);
  updateRankUI();
  refreshLeaderboard();
  return true;
}

function handleTimeoutLoss() {
  if (state.matchOver) return;
  playerMoveEl.textContent = "No Move";
  cpuMoveEl.textContent = "Auto-Point";
  applyStatsFromResult("lose", "timeout");
  addHistory("TIMEOUT -> LOSE", "lose");
  if (!finishCpuMatchIfNeeded()) {
    roundTextEl.textContent = "Round timed out. Make a move to continue.";
    setChoicesDisabled(false);
  }
}

async function playCpuRound(playerMove) {
  if (state.busy || state.matchOver) return;

  state.busy = true;
  setChoicesDisabled(true);
  clearRoundTimer();
  roundTextEl.textContent = "CPU is thinking...";

  try {
    const { ok, data } = await apiPost("/api/play", {
      mode: state.mode,
      difficulty: state.difficulty,
      player_move: playerMove,
      player_history: state.playerHistory
    });

    if (!ok) throw new Error("backend");

    state.playerHistory.push(playerMove);
    state.playerHistory = state.playerHistory.slice(-24);

    playerMoveEl.textContent = formatMove(playerMove);
    cpuMoveEl.textContent = formatMove(data.cpu_move);
    applyStatsFromResult(data.result);
    addHistory(`${formatMove(playerMove)} vs ${formatMove(data.cpu_move)} -> ${data.result.toUpperCase()}`, data.result);
    if (!finishCpuMatchIfNeeded()) startRoundTimer();
  } catch {
    roundTextEl.textContent = "Backend offline. Start Python server.";
    outcomeEl.textContent = "Error";
    outcomeEl.className = "lose";
  } finally {
    state.busy = false;
    if (!state.matchOver) setChoicesDisabled(false);
  }
}

function clearOnlinePolling() {
  if (state.online.pollId) {
    clearInterval(state.online.pollId);
    state.online.pollId = null;
  }
}

function processEmotes(emotes) {
  emotes.forEach(entry => {
    if (entry.seq <= state.online.lastEmoteSeq) return;
    const label = entry.player_id === state.online.myId ? "You" : entry.name;
    addEmoteFeed(`${label}: ${entry.emote}`);
    state.online.lastEmoteSeq = entry.seq;
  });
}

async function joinOnlineQueue() {
  clearOnlinePolling();
  state.online.ticket = "";
  state.online.matchId = "";
  state.online.lastHistoryRound = 0;
  state.online.lastEmoteSeq = 0;
  state.online.moveLocked = false;
  state.online.waiting = true;
  emoteFeedEl.innerHTML = "";

  roundTextEl.textContent = "Searching for online opponent...";
  setChoicesDisabled(true);
  setEmoteEnabled(false);

  if (!state.auth.loggedIn) {
    roundTextEl.textContent = "Login required for Online PvP";
    return;
  }

  if (state.online.queueType === "private" && state.online.roomCode.length < 4) {
    roundTextEl.textContent = "Enter room code (4-10 chars)";
    return;
  }

  const { ok, data } = await apiPost("/api/pvp/join", {
    auth_token: state.auth.token,
    mode: state.mode,
    target: state.target,
    rating: state.profile.rating,
    queue_type: state.online.queueType,
    room_code: state.online.roomCode
  });

  if (!ok) {
    roundTextEl.textContent = data.error || "Online queue unavailable";
    return;
  }

  state.online.ticket = data.ticket;
  startOnlinePolling();

  if (data.status === "waiting" && data.queue_type === "private") {
    roundTextEl.textContent = `Waiting in room ${data.room_code}...`;
  }

  if (data.status === "matched" && data.match) {
    handleOnlineMatchSnapshot(data.match);
  }
}

function startOnlinePolling() {
  clearOnlinePolling();
  state.online.pollId = setInterval(pollOnlineStatus, 1000);
  pollOnlineStatus();
}

function applyOnlineRoundResult(result, myMove, oppMove) {
  playerMoveEl.textContent = formatMove(myMove);
  cpuMoveEl.textContent = formatMove(oppMove);
  applyOnlineProfileResult(result);
  addHistory(`${formatMove(myMove)} vs ${formatMove(oppMove)} -> ${result.toUpperCase()}`, result);
}

function handleOnlineMatchSnapshot(match) {
  state.online.matchId = match.match_id;
  state.online.opponentName = match.opponent.name;
  state.online.opponentRating = match.opponent.rating;
  state.online.myId = match.my_id;
  state.online.waiting = false;

  leftLabelEl.textContent = state.profile.playerName;
  rightLabelEl.textContent = match.opponent.name;

  processEmotes(match.emotes || []);

  const newEntries = match.history.filter(entry => entry.round > state.online.lastHistoryRound);
  newEntries.forEach(entry => {
    const myId = match.my_id;
    const myMove = entry.p1_id === myId ? entry.p1_move : entry.p2_move;
    const oppMove = entry.p1_id === myId ? entry.p2_move : entry.p1_move;

    let result = "tie";
    if (entry.winner_id === myId) result = "win";
    else if (entry.winner_id) result = "lose";

    applyOnlineRoundResult(result, myMove, oppMove);
    state.online.lastHistoryRound = Math.max(state.online.lastHistoryRound, entry.round);
  });

  state.playerScore = match.my.score;
  state.cpuScore = match.opponent.score;
  updateScores();

  if (match.winner_id) {
    state.matchOver = true;
    setChoicesDisabled(true);
    setEmoteEnabled(false);

    const won = match.winner_id === match.my_id;
    roundTextEl.textContent = won ? "Online match won." : "Online match lost.";

    if (state.queue === "ranked") {
      const score = won ? 1 : 0;
      const delta = calculateEloDelta(state.profile.rating, match.opponent.rating, score);
      state.profile.rating = Math.max(100, state.profile.rating + delta);
      state.ratingDelta = delta;
      saveProfile();
    } else {
      state.ratingDelta = 0;
    }

    grantXp(won ? 60 : 24);
    updateRankUI();
    refreshLeaderboard();
    clearOnlinePolling();
  } else {
    roundTextEl.textContent = state.online.moveLocked ? "Move locked. Waiting for opponent." : "Pick your move";
    setChoicesDisabled(state.online.moveLocked);
    setEmoteEnabled(true);
  }
}

async function pollOnlineStatus() {
  if (!state.online.ticket) return;

  try {
    const response = await fetch(`/api/pvp/status?ticket=${encodeURIComponent(state.online.ticket)}`);
    if (!response.ok) throw new Error("status failed");
    const data = await response.json();

    if (data.status === "waiting") {
      if (data.queue_type === "private" && data.room_code) {
        roundTextEl.textContent = `Room ${data.room_code}: waiting ${data.elapsed}s`;
      } else {
        roundTextEl.textContent = `Matchmaking... ${data.elapsed}s`;
      }
      rightLabelEl.textContent = "Searching";
      return;
    }

    if (data.status === "matched" && data.match) {
      handleOnlineMatchSnapshot(data.match);
    }
  } catch {
    roundTextEl.textContent = "Online sync lost";
  }
}

async function submitOnlineMove(move) {
  if (state.matchOver || state.online.moveLocked || !state.online.ticket) return;

  state.online.moveLocked = true;
  setChoicesDisabled(true);
  roundTextEl.textContent = "Move locked. Waiting for opponent.";

  const { ok } = await apiPost("/api/pvp/move", {
    ticket: state.online.ticket,
    move,
    auth_token: state.auth.token
  });

  if (!ok) {
    state.online.moveLocked = false;
    setChoicesDisabled(false);
    roundTextEl.textContent = "Move failed, try again";
    return;
  }

  await pollOnlineStatus();
  if (!state.matchOver && state.online.moveLocked) {
    setTimeout(async () => {
      await pollOnlineStatus();
      if (!state.matchOver) {
        state.online.moveLocked = false;
        setChoicesDisabled(false);
        roundTextEl.textContent = "Pick your move";
      }
    }, 1200);
  }
}

async function sendEmote(emote) {
  if (!state.online.ticket || !state.auth.loggedIn || state.opponentType !== "online") return;
  await apiPost("/api/pvp/emote", {
    ticket: state.online.ticket,
    emote,
    auth_token: state.auth.token
  });
  await pollOnlineStatus();
}

async function playRound(move) {
  if (state.opponentType === "online") {
    await submitOnlineMove(move);
    return;
  }
  await playCpuRound(move);
}

function renderChoices() {
  const moves = defs[state.mode].moves;
  choicesEl.innerHTML = "";

  moves.forEach(move => {
    const btn = document.createElement("button");
    btn.className = "choice-btn";
    btn.textContent = formatMove(move);
    btn.addEventListener("click", () => playRound(move));
    choicesEl.appendChild(btn);
  });
}

function renderEmoteButtons() {
  emoteButtonsEl.innerHTML = "";
  emoteList.forEach(em => {
    const btn = document.createElement("button");
    btn.className = "emote-btn";
    btn.textContent = em;
    btn.addEventListener("click", () => sendEmote(em));
    emoteButtonsEl.appendChild(btn);
  });
  setEmoteEnabled(false);
}

function resetSharedVisuals() {
  playerMoveEl.textContent = "-";
  cpuMoveEl.textContent = "-";
  outcomeEl.textContent = "-";
  outcomeEl.className = "";
  historyListEl.innerHTML = "";
  state.history = [];
  emoteFeedEl.innerHTML = "";
}

function resetMatch() {
  clearRoundTimer();
  clearOnlinePolling();

  state.playerScore = 0;
  state.cpuScore = 0;
  state.streak = 0;
  state.playerHistory = [];
  state.busy = false;
  state.matchOver = false;
  state.ratingDelta = 0;

  state.online.ticket = "";
  state.online.matchId = "";
  state.online.queueType = onlineQueueTypeEl.value;
  state.online.roomCode = normalizeRoomCode(roomCodeEl.value);
  state.online.opponentName = "Opponent";
  state.online.opponentRating = 1000;
  state.online.lastHistoryRound = 0;
  state.online.lastEmoteSeq = 0;
  state.online.moveLocked = false;
  state.online.waiting = false;
  state.online.myId = "";

  resetSharedVisuals();
  renderChoices();
  updateScores();
  updateRankUI();
  updateProfileStatsUI();
  updatePassUI();
  updateDailyUI();
  refreshLeaderboard();

  leftLabelEl.textContent = state.profile.playerName;

  if (state.opponentType === "online") {
    rightLabelEl.textContent = "Searching";
    emotePanelEl.style.display = "grid";
    setTimerLabel();
    joinOnlineQueue();
  } else {
    rightLabelEl.textContent = "CPU";
    emotePanelEl.style.display = "none";
    setChoicesDisabled(false);
    roundTextEl.textContent = "Choose your move";
    state.timerLeft = state.timerSeconds;
    setTimerLabel();
  }
}

function loadActiveProfile() {
  const username = state.auth.loggedIn ? state.auth.username : "guest";
  state.profile = loadProfileForUser(username);
  state.profile.playerName = state.auth.loggedIn ? state.auth.username : "Guest";
  saveProfile();
}

async function handleRegister() {
  const username = authUserEl.value.trim().toLowerCase();
  const email = (authEmailEl?.value || "").trim().toLowerCase();
  const password = authPassEl.value;
  if (!/^[a-z0-9_-]{3,18}$/.test(username)) {
    setAuthStatus("Username: 3-18 chars, letters/numbers/_/-");
    return;
  }
  if (authEmailEl && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setAuthStatus("Enter a valid email address");
    return;
  }
  if (password.length < 6) {
    setAuthStatus("Password must be at least 6 characters");
    return;
  }
  registerBtnEl.disabled = true;
  try {
    const { ok, data } = await apiPost("/api/auth/register", { username, email, password });
    setAuthStatus(ok ? "Registered. Now login." : (data.error || "Register failed"));
  } catch {
    setAuthStatus("Register failed: server unreachable");
  } finally {
    registerBtnEl.disabled = false;
  }
}

async function handleLogin() {
  const username = authUserEl.value.trim().toLowerCase();
  const email = (authEmailEl?.value || "").trim().toLowerCase();
  const password = authPassEl.value;
  const identifier = username || email;
  if (!identifier || !password) {
    setAuthStatus("Enter username/email and password");
    return;
  }
  loginBtnEl.disabled = true;
  try {
    const { ok, data } = await apiPost("/api/auth/login", { username: identifier, password });

    if (!ok) {
      setAuthStatus(data.error || "Login failed");
      return;
    }

    state.auth.token = data.token;
    state.auth.username = data.username;
    state.auth.loggedIn = true;
    localStorage.setItem("rpsAuthToken", data.token);

    loadActiveProfile();
    updateAuthUI();
    resetMatch();
    closeAuthModal();
  } catch {
    setAuthStatus("Login failed: server unreachable");
  } finally {
    loginBtnEl.disabled = false;
  }
}

function handleLogout() {
  state.auth.token = "";
  state.auth.username = "";
  state.auth.loggedIn = false;
  localStorage.removeItem("rpsAuthToken");

  if (state.opponentType === "online") {
    state.opponentType = "cpu";
    opponentTypeEl.value = "cpu";
  }

  loadActiveProfile();
  updateAuthUI();
  updateOnlineControls();
  resetMatch();
}

async function tryRestoreSession() {
  if (!state.auth.token) {
    state.auth.loggedIn = false;
    return;
  }

  const { ok, data } = await apiPost("/api/auth/me", { token: state.auth.token });
  if (!ok) {
    state.auth.token = "";
    state.auth.username = "";
    state.auth.loggedIn = false;
    localStorage.removeItem("rpsAuthToken");
    return;
  }

  state.auth.loggedIn = true;
  state.auth.username = data.username;
}

function bindSettings() {
  registerBtnEl.addEventListener("click", handleRegister);
  loginBtnEl.addEventListener("click", handleLogin);
  logoutBtnEl.addEventListener("click", handleLogout);
  openAuthBtnEl.addEventListener("click", openAuthModal);
  closeAuthBtnEl.addEventListener("click", closeAuthModal);
  authBackdropEl.addEventListener("click", closeAuthModal);
  authUserEl.addEventListener("keydown", event => {
    if (event.key === "Enter") handleLogin();
  });
  if (authEmailEl) {
    authEmailEl.addEventListener("keydown", event => {
      if (event.key === "Enter") handleLogin();
    });
  }
  authPassEl.addEventListener("keydown", event => {
    if (event.key === "Enter") handleLogin();
  });

  roomCodeEl.addEventListener("input", () => {
    roomCodeEl.value = normalizeRoomCode(roomCodeEl.value);
    state.online.roomCode = roomCodeEl.value;
  });

  onlineQueueTypeEl.addEventListener("change", () => {
    state.online.queueType = onlineQueueTypeEl.value;
    updateOnlineControls();
    resetMatch();
  });

  genRoomBtnEl.addEventListener("click", async () => {
    if (!state.auth.loggedIn) {
      setAuthStatus("Login first, then generate room code");
      return;
    }
    if (onlineQueueTypeEl.value !== "private") {
      setAuthStatus("Set Online Queue to Private Room first");
      return;
    }
    try {
      const response = await fetch("/api/pvp/room-code");
      if (!response.ok) throw new Error("room code unavailable");
      const data = await response.json();
      roomCodeEl.value = normalizeRoomCode(data.room_code || "");
      state.online.roomCode = roomCodeEl.value;
      if (state.online.roomCode) {
        setAuthStatus(`Room code ready: ${state.online.roomCode}`);
      }
    } catch {
      setAuthStatus("Could not generate room code");
    }
  });

  opponentTypeEl.addEventListener("change", () => {
    state.opponentType = opponentTypeEl.value;
    if (state.opponentType === "online" && !state.auth.loggedIn) {
      state.opponentType = "cpu";
      opponentTypeEl.value = "cpu";
      setAuthStatus("Login first to play Online PvP");
    }

    updateOnlineControls();
    resetMatch();
  });

  queueEl.addEventListener("change", () => {
    state.queue = queueEl.value;
    resetMatch();
  });

  modeEl.addEventListener("change", () => {
    state.mode = modeEl.value;
    resetMatch();
  });

  difficultyEl.addEventListener("change", () => {
    state.difficulty = difficultyEl.value;
    resetMatch();
  });

  targetEl.addEventListener("change", () => {
    state.target = Number(targetEl.value);
    resetMatch();
  });

  timerEl.addEventListener("change", () => {
    state.timerSeconds = Number(timerEl.value);
    resetMatch();
  });

  newMatchEl.addEventListener("click", resetMatch);
}

function bindHotkeys() {
  document.addEventListener("keydown", event => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    const move = defs[state.mode].hotkeys[key];
    if (!move) return;
    playRound(move);
  });
}

async function init() {
  bindSettings();
  bindHotkeys();
  renderEmoteButtons();

  await tryRestoreSession();
  loadActiveProfile();

  updateAuthUI();
  updateOnlineControls();
  updateRankUI();
  updateProfileStatsUI();
  updatePassUI();
  await loadDailyChallenge();
  resetMatch();
}

init();
