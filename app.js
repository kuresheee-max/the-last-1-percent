import { ADS, PHOTOS, MESSAGES } from "./catalog.js";
import {
  archiveBody,
  mailBody,
  callBody,
  disconnectBody,
} from "./archive-ui.js";
import { playEffect, muteEffects } from "./sound.js";
import { StationScreen } from "./receiver.js";
import { MediaDeck, SKINS, TRACKS, skinHTML } from "./player.js";
import {
  newGame,
  step,
  act,
  HARD,
  needsFix,
  STEP_MS,
  tierName,
  percent,
} from "./engine.js";

const $ = (id) => document.getElementById(id);
const icon = (name) => `<img src="art/${name}.png" alt="">`;
const seconds = (ticks) => Math.floor(ticks / 10);
const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
function store(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
let sound = read("lastpct-sound") !== "off",
  audio,
  run,
  session,
  starting = false,
  paused = false,
  dialog = "",
  lastFocus;
let history = [],
  batchStart = 0,
  uploads = [],
  syncing = false,
  syncError = "",
  saved = false,
  front = 3;
let dayBoard = { day: "", rows: [] },
  boardState = "connecting",
  lastBoard = 0,
  boardRequest;
let frame = 0,
  lastFrame = 0,
  carry = 0,
  albumIndex = 0,
  drag = null;
let selectedObstacle = null;
const popupNodes = new Map(),
  positions = new Map();
let musicPlayer = null,
  lastSkin,
  lastTrack;
StationScreen.signal = () => (musicPlayer?.source ? musicPlayer.freq : null);
function audioContext() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    return audio;
  } catch {
    return null;
  }
}
const playerWindow = $("standalone-player");
let playerLocation = { x: 0.94, y: 0.13 },
  playerDrag = null,
  playerOpener = null;
const obstacleDecks = new Map();
function syncPlayers() {
  musicPlayer?.setSuspended(document.hidden);
  for (const deck of obstacleDecks.values()) {
    deck.setMuted(!sound || Boolean(musicPlayer));
    deck.setSuspended(document.hidden || paused);
  }
}
function clearDecks() {
  for (const deck of obstacleDecks.values()) deck.destroy();
  obstacleDecks.clear();
}
function gameSound(name) {
  if (sound && !document.hidden) playEffect(name, audioContext());
}
function awayFromTitle() {
  $("title-screen").hidden = true;
  $("title-screen").inert = true;
  $("glass").classList.remove("title-mode");
}
function endIntro() {
  $("cold-boot").hidden = true;
  $("glass").classList.remove("booting");
  $("title-screen").inert = false;
  if (!$("title-screen").hidden)
    $("title-start").focus({ preventScroll: true });
}
$("skip-intro").onclick = endIntro;
setTimeout(
  () => {
    if (!$("cold-boot").hidden) endIntro();
  },
  matchMedia("(prefers-reduced-motion: reduce)").matches ? 100 : 2800,
);
$("glass").classList.toggle("lake", read("odo-wallpaper") === "lake");
function positionPlayer(x, y) {
  const glass = $("glass");
  const maxX = Math.max(0, glass.clientWidth - playerWindow.offsetWidth);
  const maxY = Math.max(
    0,
    glass.clientHeight -
      document.querySelector(".taskbar").offsetHeight -
      playerWindow.offsetHeight,
  );
  const left = clamp(x ?? playerLocation.x * maxX, 0, maxX),
    top = clamp(y ?? playerLocation.y * maxY, 0, maxY);
  playerWindow.style.left = left + "px";
  playerWindow.style.top = top + "px";
  playerLocation = { x: maxX ? left / maxX : 0, y: maxY ? top / maxY : 0 };
}
function openPlayer() {
  $("glass").classList.remove("obstacle-selected");
  if (!musicPlayer) {
    playerOpener = document.activeElement;
    lastSkin ??= Math.floor(Math.random() * SKINS.length);
    lastTrack ??= Math.floor(Math.random() * TRACKS.length);
    playerWindow.innerHTML = skinHTML(lastSkin);
    playerWindow.hidden = false;
    playerWindow.tabIndex = 0;
    musicPlayer = new MediaDeck(playerWindow.querySelector(".skin"), {
      skin: lastSkin,
      track: lastTrack,
      context: audioContext(),
      muted: !sound,
      onEject: closePlayer,
    });
    positionPlayer();
  }
  syncPlayers();
  playerWindow.focus({ preventScroll: true });
}
function closePlayer() {
  if (!musicPlayer) return;
  lastSkin = musicPlayer.skin;
  lastTrack = musicPlayer.track;
  musicPlayer.destroy();
  musicPlayer = null;
  syncPlayers();
  playerDrag = null;
  playerWindow.hidden = true;
  playerWindow.replaceChildren();
  if (playerOpener?.isConnected && playerOpener.offsetHeight)
    playerOpener.focus({ preventScroll: true });
}
playerWindow.onpointerdown = (e) => {
  $("glass").classList.remove("obstacle-selected");
  if (!e.isPrimary || e.button !== 0 || e.target.closest("button")) return;
  e.preventDefault();
  playerWindow.focus({ preventScroll: true });
  playerWindow.setPointerCapture(e.pointerId);
  playerDrag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    left: playerWindow.offsetLeft,
    top: playerWindow.offsetTop,
  };
};
playerWindow.onpointermove = (e) => {
  if (playerDrag?.id !== e.pointerId) return;
  positionPlayer(
    playerDrag.left + e.clientX - playerDrag.x,
    playerDrag.top + e.clientY - playerDrag.y,
  );
};
playerWindow.onlostpointercapture = () => {
  playerDrag = null;
};
playerWindow.onkeydown = (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    closePlayer();
    return;
  }
  if (e.target !== playerWindow) return;
  const dirs = {
    ArrowLeft: [-20, 0],
    ArrowRight: [20, 0],
    ArrowUp: [0, -20],
    ArrowDown: [0, 20],
  };
  if (dirs[e.key]) {
    e.preventDefault();
    positionPlayer(
      playerWindow.offsetLeft + dirs[e.key][0],
      playerWindow.offsetTop + dirs[e.key][1],
    );
  }
};
new ResizeObserver(() => {
  if (musicPlayer) positionPlayer();
}).observe($("glass"));
async function api() {
  throw Error("Leaderboard is not included in this practice edition.");
}
function boardTable(limit) {
  const wrap = document.createElement("div"),
    t = document.createElement("table");
  t.innerHTML =
    "<thead><tr><th>#</th><th>Player</th><th>Time</th></tr></thead>";
  const tb = t.createTBody();
  for (const [i, row] of dayBoard.rows.slice(0, limit).entries()) {
    const tr = tb.insertRow();
    for (const val of [
      String(i + 1).padStart(2, "0"),
      row.name,
      row.seconds + " s",
    ])
      tr.insertCell().textContent = val;
  }
  if (!tb.rows.length) {
    for (let i = 0; i < (limit === 3 ? 3 : 1); i++) {
      const tr = tb.insertRow();
      for (const val of [String(i + 1).padStart(2, "0"), "—", "—"])
        tr.insertCell().textContent = val;
    }
  }
  wrap.append(t);
  if (!dayBoard.rows.length || boardState === "offline") {
    const msg = document.createElement("p");
    msg.className = "empty-msg";
    msg.textContent =
      boardState === "offline"
        ? "Online scores are not included in this edition"
        : boardState === "connecting"
          ? "Dialing score server…"
          : "No times recorded yet.";
    wrap.append(msg);
  }
  return wrap;
}
function drawBoard() {
  $("mini-board").replaceChildren(boardTable(3));
  if (dialog === "board" && $("board-list")) {
    $("board-list").replaceChildren(boardTable(100));
    $("board-day").textContent =
      (dayBoard.day || new Date().toISOString().slice(0, 10)) +
      " · resets at 00:00 UTC";
  }
}
async function getBoard(force = false) {
  if (boardRequest) return boardRequest;
  if (!force && Date.now() - lastBoard < 15000) return;
  boardRequest = (async () => {
    try {
      const data = await api("leaderboard");
      if (!Array.isArray(data.rows)) throw Error();
      dayBoard = data;
      boardState = "live";
    } catch {
      boardState = "offline";
      if (dayBoard.day !== new Date().toISOString().slice(0, 10))
        dayBoard = { day: "", rows: [] };
    } finally {
      drawBoard();
      lastBoard = Date.now();
      boardRequest = null;
    }
  })();
  return boardRequest;
}
drawBoard();
void getBoard();
setInterval(() => {
  if (
    !document.hidden &&
    (!run || run.dead || dialog === "board") &&
    (dialog === "board" || Date.now() - lastBoard >= 60000)
  )
    void getBoard(dialog === "board");
}, 15000);
function clock() {
  $("clock").textContent = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}
clock();
setInterval(clock, 15000);
const wave = $("wave").getContext("2d");
function drawScope() {
  const pts = [
    0, 0, 1, 0, -1, 0, 1, 0, 0, 0, -1, 1, 0, 0, 0, 2, -2, 1, 0, 0, -2, -3, 2,
    -9, 12, -21, 5, -3, 1, 0, 1, 0, 0, 0, -2, 0, 1, 0, 0,
  ];
  wave.clearRect(0, 0, 260, 36);
  wave.beginPath();
  for (let x = 0; x <= 260; x += 3) {
    const v = pts[(x / 3) % pts.length];
    if (!x) wave.moveTo(x, 22 + v);
    else wave.lineTo(x, 22 + v);
  }
  wave.strokeStyle = "#77df83";
  wave.lineWidth = 1.8;
  wave.stroke();
}
drawScope();
document
  .querySelector(".tray button")
  .setAttribute("aria-pressed", String(sound));
document.querySelector(".tray button").style.opacity = sound ? "1" : ".45";
function closeMenu() {
  $("menu").hidden = true;
}
function showMenu(kind, anchor) {
  if (!$("menu").hidden && $("menu").dataset.kind === kind) {
    closeMenu();
    return;
  }
  const items =
    kind === "options"
      ? [
          ["name", "Player name…"],
          ["sound", sound ? "Turn sound off" : "Turn sound on"],
          ["wallpaper", "Change wallpaper"],
          ["power", "Standby"],
        ]
      : kind === "game"
        ? [
            ["play", "Start Game"],
            ["title", "Title screen"],
            ["board", "Daily Top 100"],
          ]
        : [
            ["play", run && !run.dead ? "Return to game" : "Start Game"],
            ["board", "Daily Top 100"],
            ["jukebox", "Media Player"],
            ["about", "OLD DOMAIN ONLINE"],
            ["help", "Read Me"],
            ["sound", sound ? "Turn sound off" : "Turn sound on"],
          ];
  $("menu").replaceChildren(
    ...items.map(([v, label]) => {
      const b = document.createElement("button");
      b.dataset.view = v;
      b.textContent = label;
      return b;
    }),
  );
  const a = anchor.getBoundingClientRect(),
    g = $("glass").getBoundingClientRect();
  $("menu").hidden = false;
  $("menu").dataset.kind = kind;
  $("menu").style.left =
    Math.min(a.left - g.left, g.width - $("menu").offsetWidth - 3) + "px";
  $("menu").style.top =
    (kind === "start"
      ? a.top - g.top - $("menu").offsetHeight
      : a.bottom - g.top) + "px";
}
function showDialog(id, title, ico, body) {
  closeMenu();
  if (!dialog) lastFocus = document.activeElement;
  if (run && !run.dead) {
    paused = true;
    if (drag) {
      const p = run.items.find((i) => i.id === drag.id),
        el = popupNodes.get(drag.id);
      drag = null;
      if (p && el) place(p, el);
    }
  }
  syncPlayers();
  dialog = id;
  $("dialog-title").textContent = title;
  $("dialog-icon").src = "art/" + ico + ".png";
  $("dialog-body").innerHTML = body;
  $("overlay").hidden = false;
  $("dismiss").hidden = id === "over" && !saved;
  $("glass")
    .querySelectorAll(
      ":scope > .desktop,:scope > .taskbar,:scope > #standalone-player,:scope > #title-screen",
    )
    .forEach((n) => (n.inert = true));
  requestAnimationFrame(() => {
    if (!dialog) return;
    (
      $("dialog-body").querySelector("[autofocus]") ||
      $("dialog-body").querySelector("button") ||
      $("dismiss")
    ).focus({ preventScroll: true });
  });
}
function dismiss() {
  if (dialog === "over") {
    if (saved || !session) home();
    return;
  }
  if (dialog && run?.dead) {
    renderOver();
    return;
  }
  dialog = "";
  $("overlay").hidden = true;
  $("glass")
    .querySelectorAll(
      ":scope > .desktop,:scope > .taskbar,:scope > #standalone-player,:scope > #title-screen",
    )
    .forEach((n) => (n.inert = false));
  paused = false;
  syncPlayers();
  lastFrame = performance.now();
  if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
}
const button = (action, label, primary = false) =>
  `<button class="btn ${primary ? "primary" : ""}" data-view="${action}">${label}</button>`;
function photoDialog() {
  showDialog(
    "photos",
    "My Pictures — Family Album",
    "photos",
    `<img class="album" src="art/grandma-${albumIndex}.jpg" alt="${PHOTOS[albumIndex]}"><p class="meta">DCP_000${albumIndex + 1}.JPG · ${PHOTOS[albumIndex]} · ${albumIndex + 1}/${PHOTOS.length}</p><div class="dialog-actions">${button("next-photo", "Next picture ▸")}${button("dismiss", "Close")}</div>`,
  );
}
function openView(id) {
  closeMenu();
  if ($("glass").classList.contains("sleeping") && id !== "power") return;
  switch (id) {
    case "play":
      if (run && !run.dead) {
        dismiss();
        return;
      }
      void startGame();
      return;
    case "dismiss":
      dismiss();
      return;
    case "help":
      showDialog(
        "help",
        "Read Me — How to Play",
        "readme",
        `<h2>Keep the family PC alive.</h2><p>Drag or swipe a pop-up aside to free the download. An open transfer restores PC health.</p><ul><li>Traffic rises every 10 seconds. Select any open window along the bottom to bring it forward.</li><li>Red title bars mean trouble. You have five seconds to work out the fix. Look closely at the controls.</li><li>The × closes a smiley. Its free offer makes copies. Reply to mail and use Send to clear it.</li></ul><p class="meta">Mouse or touch. Keyboard: Tab to a title bar and press an arrow to park it. Esc pauses. Your longest active time counts.</p><div class="dialog-actions">${button("dismiss", "OK", true)}</div>`,
      );
      return;
    case "board":
      showDialog(
        "board",
        "Leaderboard — Daily Top 100",
        "trophy",
        `<h2>Daily Top 100</h2><p>Longest survival times worldwide.</p><p id="board-day" class="meta"></p><div class="full-list" id="board-list"></div><div class="dialog-actions">${button("refresh", "Refresh")}${button("dismiss", "Close")}</div>`,
      );
      drawBoard();
      void getBoard(true);
      return;
    case "refresh":
      void getBoard(true);
      return;
    case "about":
      showDialog(
        "about",
        "OLD DOMAIN ONLINE",
        "brand-icon",
        `<station-screen aria-label="OLD DOMAIN ONLINE station identification"></station-screen><p class="meta">Personal Computer System OD-98 · Dial-up arcade</p><div class="dialog-actions">${button("dismiss", "Close")}</div>`,
      );
      return;
    case "title":
      if (run && !run.dead) return;
      $("title-screen").hidden = false;
      $("title-screen").inert = false;
      $("glass").classList.add("title-mode");
      $("title-start").focus({ preventScroll: true });
      return;
    case "desktop":
      awayFromTitle();
      $("play").focus({ preventScroll: true });
      return;
    case "wallpaper":
      store(
        "odo-wallpaper",
        $("glass").classList.toggle("lake") ? "lake" : "field",
      );
      return;
    case "jukebox":
      openPlayer();
      return;
    case "photos":
      photoDialog();
      return;
    case "next-photo":
      albumIndex = (albumIndex + 1) % PHOTOS.length;
      photoDialog();
      return;
    case "computer":
      showDialog(
        "computer",
        "My Computer",
        "computer",
        `<h2>OLD DOMAIN ONLINE</h2><p>OD-98 Multimedia Computer</p><p class="meta">Pentium-class processor · 64 MB RAM<br>3½-inch floppy (A:)<br>Local Disk (C:) · 2.1 GB<br>56K dial-up modem</p><div class="dialog-actions">${button("play", "Launch LastPercent")}</div>`,
      );
      return;
    case "bin":
      showDialog(
        "bin",
        "Recycle Bin",
        "bin",
        `<h2>Recycle Bin</h2><p>${run?.fixes ? run.fixes + " nuisance windows cleared this session." : "The Recycle Bin is empty."}</p><div class="dialog-actions">${button("dismiss", "Close")}</div>`,
      );
      return;
    case "pause":
      if (run && !run.dead)
        showDialog(
          "pause",
          "LastPercent.exe — Paused",
          "disk",
          `<h2>Connection on hold.</h2><p>Survival clock paused at ${seconds(run.tick)} seconds.</p><div class="dialog-actions">${button("quit", "Disconnect…")}${button("dismiss", "Resume", true)}</div>`,
        );
      return;
    case "quit":
      showDialog(
        "quit",
        "Disconnect from modem?",
        "warn",
        `<p>Disconnecting abandons this run. Only a PC crash records a survival time.</p><div class="dialog-actions">${button("home", "Disconnect")}${button("dismiss", "Keep playing", true)}</div>`,
      );
      return;
    case "home":
      home();
      return;
    case "sound":
      sound = !sound;
      musicPlayer?.setMuted(!sound);
      store("lastpct-sound", sound ? "on" : "off");
      if (sound) gameSound("click");
      else muteEffects();
      syncPlayers();
      document
        .querySelector(".tray button")
        .setAttribute("aria-pressed", String(sound));
      document.querySelector(".tray button").style.opacity = sound
        ? "1"
        : ".45";
      note(sound ? "Sound on." : "Sound off.");
      return;
    case "floppy":
      if (run && !run.dead && !paused) {
        const disk = run.items.find((p) => p.type === "disk");
        if (disk) action(disk.id, "eject");
        else note("Drive A: is empty.");
      } else if (!dialog)
        showDialog(
          "floppy",
          "3½ Floppy (A:)",
          "drive",
          `<p>There is no disk in drive A:</p><div class="dialog-actions">${button("dismiss", "OK")}</div>`,
        );
      return;
    case "power":
      if (run && !run.dead) {
        if (dialog === "pause") dismiss();
        else openView("pause");
      } else if (!dialog) $("glass").classList.toggle("sleeping");
      return;
    case "minimize":
      $("desktop").classList.add("minimized");
      $("task-app").style.fontWeight = "400";
      return;
    case "maximize":
      $("desktop").classList.toggle("maximized");
      return;
    case "save":
      if (syncError) {
        syncError = "";
        renderOver();
        void flush();
      }
      return;
    case "name":
      nameDialog();
      return;
    case "set-name":
      void setName();
      return;
  }
}
document.addEventListener("click", (e) => {
  const v = e.target.closest("[data-view]"),
    m = e.target.closest("[data-menu]");
  if (v) {
    openView(v.dataset.view);
    return;
  }
  if (m) {
    showMenu(m.dataset.menu, m);
    return;
  }
  if (!e.target.closest("#menu")) closeMenu();
});
$("dismiss").onclick = dismiss;
$("play").onclick = () => void startGame();
$("task-app").onclick = () => {
  if (run && !run.dead) openView("pause");
  else {
    $("desktop").classList.remove("minimized");
    $("task-app").style.fontWeight = "600";
  }
};
document.querySelectorAll(".collapse").forEach(
  (b) =>
    (b.onclick = () => {
      const p = b.closest("section").querySelector(".panel-content");
      p.hidden = !p.hidden;
      b.textContent = p.hidden ? "+" : "_";
      b.setAttribute("aria-expanded", String(!p.hidden));
      b.setAttribute(
        "aria-label",
        (p.hidden ? "Expand " : "Collapse ") +
          b.parentNode.querySelector("b").textContent,
      );
    }),
);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (dialog) dismiss();
    else if (!$("menu").hidden) closeMenu();
    else if (run && !run.dead) openView("pause");
    return;
  }
  if (e.key === "Tab" && dialog) {
    const focusable = [
      ...$("overlay").querySelectorAll("button:not(:disabled),input"),
    ].filter((n) => !n.hidden && n.offsetHeight);
    if (!focusable.length) return;
    const first = focusable[0],
      last = focusable.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});
document.addEventListener("visibilitychange", () => {
  syncPlayers();
  if (document.hidden && run && !run.dead && !dialog) openView("pause");
  else if (!document.hidden && !run) void getBoard();
});
let noteTimer;
function note(text) {
  if (run && !run.dead) {
    $("game-line").textContent = text;
    return;
  }
  $("launch-status").textContent = text;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => {
    $("launch-status").textContent = "Ready";
  }, 2200);
}
async function startGame() {
  if (starting || (run && !run.dead)) return;
  starting = true;
  if (run?.dead) home();
  else dismiss();
  $("play").disabled = true;
  $("launch-status").textContent = "Dialing…";
  awayFromTitle();
  gameSound("boot");
  try {
    session = await api("run?rules=3", {});
  } catch {
    session = null;
  }
  if (!session?.id) session = null;
  run = newGame(session?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]);
  history = [];
  batchStart = 0;
  uploads = [];
  syncError = "";
  saved = false;
  syncing = false;
  clearDecks();
  $("window-strip").replaceChildren();
  selectedObstacle = null;
  $("glass").classList.remove("obstacle-selected");
  popupNodes.clear();
  positions.clear();
  $("popups").replaceChildren();
  front = 3;
  $("glass").classList.add("playing");
  $("game").hidden = false;
  $("game-line").textContent = session
    ? "Connected at 56K. Keep the progress window clear."
    : "Practice mode · no online leaderboard.";
  $("play").disabled = false;
  starting = false;
  paused = false;
  carry = 0;
  lastFrame = performance.now();
  renderRun();
  $("game").querySelector(".hud button").focus({ preventScroll: true });
  window.scrollTo(0, 0);
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(loop);
  if (document.hidden) openView("pause");
}
function home() {
  cancelAnimationFrame(frame);
  run = null;
  session = null;
  drag = null;
  uploads = [];
  history = [];
  clearDecks();
  $("window-strip").replaceChildren();
  selectedObstacle = null;
  $("glass").classList.remove("obstacle-selected");
  popupNodes.clear();
  positions.clear();
  $("popups").replaceChildren();
  saved = false;
  dialog = "";
  dismiss();
  $("glass").classList.remove("playing");
  $("game").hidden = true;
  $("desktop").classList.remove("minimized");
  $("launch-status").textContent = "Ready";
  $("play").focus({ preventScroll: true });
  void getBoard(true);
}
function sendBatch(final = false, name = "") {
  if (!session) return;
  uploads.push({
    id: session.id,
    from: batchStart,
    to: run.tick,
    actions: history,
    final,
    name,
  });
  history = [];
  batchStart = run.tick;
  if (final)
    store(
      "lastpct-pending-" + session.id,
      JSON.stringify({ created: Date.now(), uploads }),
    );
  void flush();
}
async function flush() {
  if (syncing || !session || !uploads.length) return;
  syncing = true;
  const id = session.id;
  try {
    while (uploads.length && session?.id === id) {
      const head = uploads[0],
        answer = await api("checkpoint", head);
      if (session?.id !== id) return;
      if (answer.tick < head.to) throw Error("Checkpoint was not received.");
      uploads.shift();
      syncError = "";
      if (head.final) {
        if (!answer.saved) throw Error("Score not saved.");
        forgetPending(id);
        saved = true;
        store("lastpct-name", head.name);
        renderOver();
        void getBoard(true);
      }
    }
  } catch (err) {
    if (session?.id === id) {
      syncError = err.message || "Connection failed.";
      if (dialog === "over") renderOver();
    }
  } finally {
    if (session?.id === id) syncing = false;
  }
}
function forgetPending(id) {
  try {
    localStorage.removeItem("lastpct-pending-" + id);
  } catch {}
}
let recovering = false;
async function recoverScores() {
  if (recovering) return;
  recovering = true;
  try {
    const keys = Object.keys(localStorage).filter((k) =>
      k.startsWith("lastpct-pending-"),
    );
    for (const key of keys) {
      const id = key.slice("lastpct-pending-".length);
      if (id === session?.id) continue;
      try {
        const item = JSON.parse(read(key));
        if (!item || Date.now() - item.created > 172800000) {
          forgetPending(id);
          continue;
        }
        for (const batch of item.uploads) await api("checkpoint", batch);
        forgetPending(id);
        void getBoard(true);
      } catch (err) {
        if (err.status === 404) forgetPending(id);
      }
    }
  } catch {
  } finally {
    recovering = false;
  }
}
window.addEventListener("online", () => {
  void recoverScores();
  void flush();
  void getBoard(true);
});
void recoverScores();
function loop(now) {
  if (!run || run.dead) return;
  if (!paused) {
    const priorTick = run.tick;
    carry += Math.min(1000, Math.max(0, now - lastFrame));
    while (carry >= STEP_MS && !run.dead) {
      carry -= STEP_MS;
      const old = run.level,
        previousHP = run.hp;
      step(run);
      if (previousHP - run.hp > 12 && !run.dead) {
        note(
          "Critical request timed out. PC health " + Math.ceil(run.hp) + "%.",
        );
        gameSound("critical");
      }
      if (run.level !== old) {
        levelUp();
        gameSound("level");
      }
      if (!run.dead && run.tick % 300 === 0) sendBatch();
    }
    if (run.tick !== priorTick) renderRun();
    if (run.dead) {
      endGame();
      return;
    }
  }
  lastFrame = now;
  frame = requestAnimationFrame(loop);
}
function levelUp() {
  const toast = document.createElement("div");
  toast.className = "level-notice";
  toast.textContent =
    "LEVEL " +
    String(run.level).padStart(2, "0") +
    " · " +
    tierName(run.level).toUpperCase();
  $("arena").append(toast);
  setTimeout(() => toast.remove(), 1800);
  note(
    "Level " +
      run.level +
      " · " +
      tierName(run.level) +
      ". Incoming traffic increased.",
  );
}
function action(id, op) {
  if (!run || paused || !act(run, id, op)) return false;
  if (session) history.push([run.tick, id, op]);
  if (!run.items.some((p) => p.id === id)) {
    gameSound(
      op === "tell-mom"
        ? "mom"
        : op === "decline"
          ? "hangup"
          : op === "redial"
            ? "dial"
            : "clear",
    );
    if (op === "tell-mom") note("“MOM! GET OFF THE PHONE!” — line restored.");
    if (run.level === 1 && !run.blocked)
      note("Transfer resumed. The PC is recovering.");
  }
  renderRun();
  return true;
}
const TITLES = {
  ...Object.fromEntries(Object.entries(ADS).map(([id, a]) => [id, a[0]])),
  music: "Domain Amp",
  reply: "Postbox Express",
  call: "DeskMeeting",
  offline: "Dial-Up Networking",
  smiley: "FREE Smileys!!!",
  grandma: "My Pictures",
  adult: "After Hours — Pop-up",
  mail: "You have mail!",
  update: "Toolbar Setup",
  scan: "VirusScan 2001",
  horse: "Trojan Horse Alert",
  lime: "LimeWire Downloads",
  modem: "Dial-Up Networking",
  disk: "Drive A: Not Ready",
};
const ICONS = {
  ...Object.fromEntries(Object.entries(ADS).map(([id, a]) => [id, a[5]])),
  music: "cd",
  reply: "mail",
  call: "computer",
  offline: "warn",
  smiley: "folder",
  grandma: "photos",
  adult: "warn",
  mail: "mail",
  update: "disk",
  scan: "monitor",
  horse: "warn",
  lime: "folder",
  modem: "computer",
  disk: "drive",
};
const opButton = (op, label, extra = "") =>
  `<button class="btn ${extra}" data-op="${op}">${label}</button>`;
function popupBody(p) {
  if (ADS[p.type]) return archiveBody(p.type, p.variant);
  switch (p.type) {
    case "reply":
      return mailBody(p);
    case "call":
      return callBody(p);
    case "offline":
      return disconnectBody();
    case "smiley":
      return '<button data-op="offer" class="smiley-banner"><img src="art/archive/emoticons.png" alt=""><strong>FREE<br>Smileys!</strong><small>GET YOURS NOW »</small></button>';
    case "grandma":
      return `<img class="family-photo" src="art/grandma-${p.variant % PHOTOS.length}.jpg" alt="Grandma’s family snapshot"><div class="photo-date">DCP_000${(p.variant % PHOTOS.length) + 1}.JPG</div>`;
    case "adult":
      return '<div class="after-hours">AFTER//DARK <small>members lounge</small></div><div class="adult-ad" aria-label="Heavily blurred adults-only advertisement"><b>18+</b></div>';
    case "mail":
      return `<div class="pop-row">${icon("mail")}<b>Fwd: Fwd: Fwd: READ THIS!</b></div><div class="pop-actions">${opButton("close", "Delete mail")}</div>`;
    case "update":
      return `<div class="pop-row">${icon("disk")}<span><b>SuperSearch Setup Wizard</b><br>Install the SuperSearch toolbar?</span></div><div class="pop-actions">${opButton("close", "Not now")}</div>`;
    case "scan":
      return `<div class="scan-mast"><b>GuardDog</b> AntiVirus <small>2001</small></div><div class="pop-row">${icon("monitor")}<b>${p.stage ? (run.tick >= p.ready ? "Infected file found." : "Scanning memory…") : "Memory scan requested."}</b></div><div class="pop-actions">${p.stage ? (run.tick >= p.ready ? opButton("isolate", "Isolate file") : "<span>Checking sectors…</span>") : opButton("scan", "Run scan")}</div>`;
    case "horse":
      return `<p>Unverified attachment</p><div class="file-choices"><button data-op="inspect" class="${p.stage ? "selected" : ""}"><img class="file-icon" src="art/archive/file-${p.stage ? "exe" : "jpg"}.png" alt="">${p.stage ? "PONY.JPG.EXE" : "PONY.JPG"}</button></div>${p.stage ? '<button class="quarantine" data-op="quarantine">' + icon("bin") + " Move to quarantine</button>" : ""}`;
    case "lime":
      return `<div class="lime-head"><img src="art/archive/lime.png" alt=""><b>LimeWire <small>Library | Transfers</small></b></div><div class="queue-line">Name &nbsp; · &nbsp; Sources &nbsp; · &nbsp; Status</div><div class="file-choices"><div><img class="file-icon" src="art/archive/file-mp3.png" alt=""> summer_mix.mp3</div><button data-op="uncheck" aria-pressed="${!p.stage}">${p.stage ? "☐" : "☑"} summer_mix.mp3.exe</button></div><div class="pop-actions">${opButton("cancel-file", "Apply changes")}</div>`;
    case "disk":
      return `<p><b>Invalid system disk.</b> Remove media from drive A:</p><div class="mini-floppy"><i></i><button class="btn" data-op="eject" aria-label="Eject disk">⏏</button></div>`;
    case "modem":
      return `<div class="connection-error"><img src="art/archive/modem.png" alt=""><b>Line stuck off-hook.</b></div><button class="btn hook" data-hook aria-label="Hold hook switch">${p.stage ? "Holding line…" : "Hold hook switch"}</button>`;
  }
}
function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function bounds(el) {
  const a = $("arena");
  return {
    w: a.clientWidth,
    h: a.clientHeight,
    pw: el.offsetWidth,
    ph: el.offsetHeight,
  };
}
function move(el, x, y) {
  const b = bounds(el);
  x = clamp(x, Math.min(0, b.w - b.pw), Math.max(0, b.w - b.pw));
  y = clamp(y, Math.min(0, b.h - b.ph), Math.max(0, b.h - b.ph));
  el.style.left = x + "px";
  el.style.top = y + "px";
  return { x, y };
}
function intersects(el) {
  const a = el.getBoundingClientRect(),
    b = $("target").getBoundingClientRect();
  return (
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
  );
}
function place(p, el) {
  const b = bounds(el),
    pos = positions.get(p.id);
  if (pos) {
    move(el, pos.x * (b.w - b.pw), pos.y * (b.h - b.ph));
    return;
  }
  move(
    el,
    (b.w - b.pw) / 2 + (p.x - 0.5) * Math.min(210, b.w * 0.29),
    (b.h - b.ph) / 2 + (p.y - 0.5) * Math.min(110, b.h * 0.22),
  );
}
function rememberPos(p, el) {
  const b = bounds(el);
  positions.set(p.id, {
    x: el.offsetLeft / Math.max(1, b.w - b.pw),
    y: el.offsetTop / Math.max(1, b.h - b.ph),
  });
}
function parkWindow(p, el, key) {
  const b = bounds(el);
  const corners = [
    [0, 0],
    [b.w - b.pw, 0],
    [0, b.h - b.ph],
    [b.w - b.pw, b.h - b.ph],
  ];
  if (key === "ArrowRight" || key === "ArrowDown") corners.reverse();
  for (const [x, y] of corners) {
    move(el, x, y);
    if (!intersects(el)) {
      rememberPos(p, el);
      action(p.id, "park");
      return true;
    }
  }
  if (!needsFix(p.type)) return action(p.id, "park");
  place(p, el);
  return false;
}
function raiseObstacle(id, el) {
  selectedObstacle = id;
  $("glass").classList.add("obstacle-selected");
  el.style.zIndex = ++front;
}
function makePopup(p) {
  const el = document.createElement("section");
  el.className = "window incident" + (HARD.has(p.type) ? " hard" : "");
  el.dataset.id = p.id;
  el.dataset.type = p.type;
  el.innerHTML = `<div class="titlebar" tabindex="0" aria-label="${TITLES[p.type]}, draggable title bar">${icon(ICONS[p.type])}<b>${TITLES[p.type]}</b>${p.expires ? '<span class="timer"></span>' : p.type === "reply" ? '<span class="reply-tag" title="Reply requested">↩</span>' : '<button data-op="close" aria-label="Close ' + TITLES[p.type] + '">×</button>'}</div><div class="pop-body"></div>`;
  if (p.type === "music") {
    el.className = "incident media-obstacle";
    el.innerHTML = skinHTML(p.variant % SKINS.length);
    const skin = el.firstElementChild;
    skin.tabIndex = 0;
    const deck = new MediaDeck(skin, {
      skin: p.variant % SKINS.length,
      track: p.variant % TRACKS.length,
      context: audioContext(),
      muted: !sound || Boolean(musicPlayer),
      onEject: () => action(p.id, "close"),
    });
    obstacleDecks.set(p.id, deck);
  }
  $("popups").append(el);
  const tab = document.createElement("button");
  tab.className = "switch-window";
  tab.dataset.window = p.id;
  tab.innerHTML = icon(ICONS[p.type]);
  tab.append(document.createTextNode(TITLES[p.type]));
  tab.title = "Bring " + TITLES[p.type] + " to front";
  tab.onclick = () => {
    raiseObstacle(p.id, el);
    (el.querySelector(".titlebar") || el.querySelector(".skin")).focus({
      preventScroll: true,
    });
  };
  $("window-strip").append(tab);
  el.style.zIndex = ++front;
  // Allow a player to finish the selected window while later arrivals queue behind it.
  const selected = popupNodes.get(selectedObstacle);
  if (selected) selected.style.zIndex = ++front;
  el.addEventListener("pointerdown", () => raiseObstacle(p.id, el));
  const bar = el.querySelector(".titlebar") || el.querySelector(".skin");
  el.addEventListener("focusin", () => raiseObstacle(p.id, el));
  const handle = needsFix(p.type) || p.type === "music" ? bar : el;
  let ignoreTap = false;
  handle.onpointerdown = (e) => {
    if (paused || !e.isPrimary || e.button !== 0) return;
    const control = e.target.closest("button");
    if (control && !control.classList.contains("smiley-banner")) return;
    // Capture a banner press on the banner so a stationary tap still activates it.
    const capture = control || handle;
    if (!control) e.preventDefault();
    bar.focus({ preventScroll: true });
    capture.setPointerCapture(e.pointerId);
    drag = {
      id: p.id,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: el.offsetLeft,
      top: el.offsetTop,
      onBanner: Boolean(control),
      threshold: clamp(
        Math.min($("arena").clientWidth, $("arena").clientHeight) * 0.16,
        44,
        74,
      ),
    };
    ignoreTap = false;
  };
  handle.onpointermove = (e) => {
    if (drag?.id !== p.id || drag.pointer !== e.pointerId || paused) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    move(el, drag.left + dx, drag.top + dy);
    el.classList.toggle(
      "park-ready",
      Math.hypot(dx, dy) >= drag.threshold || !intersects(el),
    );
  };
  handle.onpointerup = (e) => {
    if (drag?.id !== p.id || drag.pointer !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y,
      dist = Math.hypot(dx, dy),
      snap = dist >= drag.threshold,
      wasBanner = drag.onBanner;
    drag = null;
    el.classList.remove("park-ready");
    if (dist <= 5) return;
    ignoreTap = wasBanner;
    rememberPos(p, el);
    if (!intersects(el)) {
      action(p.id, "park");
      return;
    }
    if (snap) {
      const dir =
        Math.abs(dx) > Math.abs(dy)
          ? dx < 0
            ? "ArrowLeft"
            : "ArrowRight"
          : dy < 0
            ? "ArrowUp"
            : "ArrowDown";
      if (parkWindow(p, el, dir)) return;
    }
    action(p.id, "block");
    if (run.level === 1)
      note("A little farther. Swipe the window toward an edge.");
  };
  handle.onpointercancel = () => {
    if (drag?.id === p.id) {
      drag = null;
      el.classList.remove("park-ready");
      place(p, el);
    }
  };
  bar.onkeydown = (e) => {
    if (e.target === bar && e.key.startsWith("Arrow")) {
      e.preventDefault();
      parkWindow(p, el, e.key);
    }
  };
  el.onclick = (e) => {
    if (ignoreTap && e.detail) {
      ignoreTap = false;
      return;
    }
    const b = e.target.closest("[data-op]");
    if (!b) return;
    if (b.dataset.op === "offer" && !p.copy)
      note("The free offer made copies. Use × to dismiss them.");
    if (
      b.dataset.op === "send" &&
      !el.querySelector(".reply-text")?.value.trim()
    )
      return;
    action(p.id, b.dataset.op);
  };
  if (p.type === "reply") {
    el.addEventListener("input", () => {
      const field = el.querySelector(".reply-text");
      if (field)
        el.querySelector('[data-op="send"]').disabled = !field.value.trim();
    });
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-draft]")) {
        el.querySelector(".reply-text").value =
          MESSAGES[p.variant % MESSAGES.length][2];
        el.querySelector('[data-op="send"]').disabled = false;
      }
    });
    el.addEventListener("keydown", (e) => {
      if (
        e.key === "Enter" &&
        e.target.matches(".reply-text") &&
        e.target.value.trim()
      )
        action(p.id, "send");
    });
  }
  if (p.type === "horse") {
    let fileDrag = null;
    el.addEventListener("pointerdown", (e) => {
      if (paused || !e.target.closest('[data-op="inspect"]')) return;
      fileDrag = e.pointerId;
      el.setPointerCapture(e.pointerId);
      action(p.id, "inspect");
    });
    el.addEventListener("pointermove", (e) => {
      if (e.pointerId !== fileDrag) return;
      const overBin = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest('[data-op="quarantine"]');
      el.querySelector(".quarantine")?.classList.toggle(
        "drop-ready",
        Boolean(overBin),
      );
    });
    el.addEventListener("pointerup", (e) => {
      if (e.pointerId !== fileDrag) return;
      fileDrag = null;
      if (
        document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest('[data-op="quarantine"]')
      )
        action(p.id, "quarantine");
    });
    el.addEventListener("pointercancel", () => {
      fileDrag = null;
    });
  }
  function startHook(e) {
    if (!e.target.closest("[data-hook]") || p.stage || paused) return;
    e.preventDefault();
    if (e.pointerId != null) el.setPointerCapture(e.pointerId);
    action(p.id, "hangup");
  }
  function endHook() {
    if (p.type === "modem" && p.stage && !paused)
      action(p.id, run.tick >= p.ready ? "redial" : "release");
  }
  el.addEventListener("pointerdown", startHook);
  el.addEventListener("pointerup", endHook);
  el.addEventListener("pointercancel", () => {
    if (p.type === "modem" && p.stage) action(p.id, "release");
  });
  el.addEventListener("keydown", (e) => {
    if (
      !e.repeat &&
      [" ", "Enter"].includes(e.key) &&
      e.target.closest("[data-hook]")
    )
      startHook(e);
  });
  el.onkeyup = (e) => {
    if ([" ", "Enter"].includes(e.key)) endHook();
  };
  if (p.id === 1 && p.type === "grandma") {
    const hint = document.createElement("div");
    hint.className = "first-drag";
    hint.textContent = "Swipe the photo or click × to resume the download.";
    el.append(hint);
  }
  return el;
}
function renderRun() {
  if (!run) return;
  $("hud-time").textContent = String(seconds(run.tick)).padStart(3, "0") + " s";
  $("hud-level").textContent = String(run.level).padStart(2, "0");
  $("hud-hp").textContent = Math.ceil(run.hp) + "%";
  $("game")
    .querySelector(".hud")
    .classList.toggle("danger", run.hp < 35);
  $("live-pct").textContent = percent(run.packets) + "%";
  $("transfer-state").textContent = run.blocked
    ? "Transfer blocked"
    : "Receiving…";
  $("target").classList.toggle("stalled", run.blocked);
  for (const [id, el] of popupNodes) {
    if (!run.items.some((p) => p.id === id)) {
      obstacleDecks.get(id)?.destroy();
      obstacleDecks.delete(id);
      $("window-strip")
        .querySelector('[data-window="' + id + '"]')
        ?.remove();
      el.remove();
      popupNodes.delete(id);
      if (selectedObstacle === id) {
        selectedObstacle = null;
        $("glass").classList.remove("obstacle-selected");
      }
      positions.delete(id);
      if (drag?.id === id) drag = null;
    }
  }
  for (const p of run.items) {
    let el = popupNodes.get(p.id);
    const fresh = !el;
    if (!el) {
      el = makePopup(p);
      popupNodes.set(p.id, el);
    }
    if (p.type === "music") {
      if (fresh) place(p, el);
      continue;
    }
    const stage =
      p.stage + ":" + (p.type === "scan" && p.stage && run.tick >= p.ready);
    if (el.dataset.stage !== stage) {
      const body = el.querySelector(".pop-body");
      if (p.type === "modem" && !fresh) {
        body.querySelector(".hook").textContent = p.stage
          ? "Holding line…"
          : "Hold hook switch";
      } else body.innerHTML = popupBody(p);
      el.dataset.stage = stage;
      if (fresh || p.parked) place(p, el);
    }
    if (p.expires)
      el.querySelector(".timer").textContent =
        Math.ceil((p.expires - run.tick) / 10) + "s";
    if (fresh)
      gameSound(
        p.type === "call"
          ? "call"
          : p.type === "reply" || p.type === "mail"
            ? "email"
            : p.type === "offline"
              ? "dial"
              : HARD.has(p.type)
                ? "critical"
                : "notice",
      );
  }
}
new ResizeObserver(() => {
  if (run && !run.dead) {
    for (const p of run.items) {
      const el = popupNodes.get(p.id);
      if (el) {
        place(p, el);
        if (p.parked && intersects(el)) parkWindow(p, el, "ArrowUp");
      }
    }
  }
}).observe($("arena"));
let playerName =
  read("lastpct-name") ||
  "Guest-" +
    crypto
      .getRandomValues(new Uint16Array(1))[0]
      .toString(16)
      .toUpperCase()
      .padStart(4, "0");
store("lastpct-name", playerName);
function endGame() {
  paused = true;
  clearDecks();
  gameSound("crash");
  if (session) sendBatch(true, playerName);
  renderOver();
}
function renderOver() {
  const result = session
    ? saved
      ? "Your daily best is on the board."
      : syncError
        ? "The score server lost the connection. Your time is ready to retry."
        : "Sending your time to the daily board…"
    : "Practice run · no online leaderboard.";
  const options =
    saved || !session
      ? button("board", "Daily Top 100") + button("play", "Play again", true)
      : syncError
        ? button("save", "Retry upload", true)
        : "";
  showDialog(
    "over",
    "Connection Lost — Run Summary",
    "warn",
    `<h2>The family PC crashed.</h2><div class="big-time">${seconds(run.tick)} s</div><p class="meta">Level ${String(run.level).padStart(2, "0")} · ${run.fixes} windows cleared</p><p>${run.reason}</p><p role="status">${result}</p>${saved ? '<p class="meta">Player: <strong id="saved-name"></strong> <button class="text-button" data-view="name">Edit name</button></p>' : ""}<div class="dialog-actions">${button("home", "Desktop")}${options}</div>`,
  );
  if ($("saved-name")) $("saved-name").textContent = playerName;
}
function nameDialog() {
  showDialog(
    "name",
    "Player Properties",
    "computer",
    `<label for="player-name">Leaderboard name</label><input id="player-name" maxlength="16" autocomplete="nickname" autofocus><p class="meta">Use 1–16 letters, numbers, spaces, periods, dashes or underscores.</p><p class="error" id="name-error" role="alert"></p><div class="dialog-actions">${button("dismiss", "Cancel")}${button("set-name", "Save name", true)}</div>`,
  );
  $("player-name").value = playerName;
  $("player-name").onkeydown = (e) => {
    if (e.key === "Enter") void setName();
  };
}
async function setName() {
  const name = $("player-name").value.trim();
  if (!/^[A-Za-z0-9 _.-]{1,16}$/.test(name)) {
    $("name-error").textContent = "Enter a valid player name.";
    return;
  }
  const button = document.querySelector('[data-view="set-name"]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    if (saved && session) {
      await api("name", { id: session.id, name });
      void getBoard(true);
    }
    playerName = name;
    store("lastpct-name", name);
    dismiss();
  } catch {
    $("name-error").textContent = "Could not update the board. Please retry.";
    button.disabled = false;
  }
}
