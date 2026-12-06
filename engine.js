// The browser and Worker advance the same simulation in 100 ms steps.
import { ADS, PHOTOS, TIMED } from "./catalog.js";
export const STEP_MS = 100;
export const HARD = new Set(TIMED);
export const needsFix = (type) => HARD.has(type) || type === "reply";
export const TIERS = [
  "Dial-up",
  "Busy line",
  "Packet storm",
  "Critical load",
  "Meltdown",
  "Last gasp",
];
export const tierName = (level) =>
  TIERS[Math.min(Math.ceil(level / 3), TIERS.length) - 1];
export function newGame(seed) {
  return {
    rules: 3,
    rng: seed >>> 0,
    tick: 0,
    level: 1,
    hp: 100,
    packets: 0,
    fixes: 0,
    next: 32,
    serial: 0,
    waves: 0,
    blocked: false,
    items: [],
    dead: false,
    reason: "",
    bag: [],
    ordinary: [],
    featured: [],
  };
}
function random(s) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}
export function pace(level) {
  return 7 + 63 * Math.pow(0.855, level - 1);
}
function spawn(s, type, copy = false) {
  const limit = Math.min(12, 2 + s.level);
  if (s.items.length >= limit) return;
  const id = ++s.serial;
  s.items.push({
    id,
    type,
    x: random(s),
    y: random(s),
    variant: Math.floor(random(s) * (type === "grandma" ? PHOTOS.length : 12)),
    born: s.tick,
    expires: HARD.has(type) ? s.tick + 50 : 0,
    parked: false,
    stage: 0,
    ready: 0,
    copy,
  });
}
function draw(s, bag, pool) {
  if (!bag.length) {
    bag.push(...pool);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(random(s) * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  return bag.pop();
}
const ordinary = [
  "grandma",
  "adult",
  "smiley",
  "mail",
  "update",
  "music",
  "reply",
  ...Object.keys(ADS),
];
const features = ["music", "call", "offline", "reply"];
function wave(s) {
  s.waves++;
  let type;
  if (s.waves === 1) type = "grandma";
  else if (s.waves === 2) type = "smiley";
  else if (s.waves <= 10 && s.waves % 2 === 0)
    type = draw(s, s.featured, features);
  else if (
    s.level >= 3 &&
    random(s) < Math.min(0.84, 0.14 + 0.057 * (s.level - 3))
  )
    type = draw(s, s.bag, TIMED);
  else type = draw(s, s.ordinary, ordinary);
  // One unsolicited player can own the sound output at a time.
  if (type === "music" && s.items.some((p) => p.type === "music"))
    type = "smiley";
  spawn(s, type);
  if (s.level >= 8 && s.waves % Math.max(2, 12 - s.level) === 0)
    spawn(s, Object.keys(ADS)[Math.floor(random(s) * Object.keys(ADS).length)]);
  s.next =
    s.tick + Math.max(7, Math.round(pace(s.level) * (0.9 + 0.2 * random(s))));
}
export function step(s) {
  if (s.dead) return;
  s.tick++;
  const level = 1 + Math.floor(s.tick / 100);
  if (level !== s.level) {
    s.level = level;
    s.next = Math.min(s.next, s.tick + Math.round(pace(level) / 2));
  }
  if (s.tick >= s.next) wave(s);
  for (const p of [...s.items]) {
    if (p.expires && s.tick >= p.expires) {
      s.items = s.items.filter((i) => i !== p);
      s.hp -= Math.min(54, 7 + s.level * 2.5);
      s.reason = "A critical request timed out.";
    }
  }
  s.blocked = s.items.some((p) => !p.parked);
  if (s.blocked) {
    const grace = Math.max(5, 27 - 2 * s.level);
    const load = s.items.filter(
      (p) => !p.parked && s.tick - p.born > grace,
    ).length;
    if (load) {
      const drain = 0.06 + 0.041 * s.level;
      s.hp -= drain * (1 + 0.32 * (load - 1));
      if (s.hp <= 0) s.reason = "The blocked transfer exhausted system memory.";
    }
  } else {
    s.packets++;
    if (s.packets % (s.level < 3 ? 20 : 35) === 0)
      s.hp = Math.min(100, s.hp + 1);
  }
  if (s.hp <= 0) {
    s.hp = 0;
    s.dead = true;
  }
}
function clearItem(s, p) {
  s.items = s.items.filter((i) => i !== p);
  s.fixes++;
  if (s.level < 5 && !p.copy) s.hp = Math.min(100, s.hp + 3);
  s.blocked = s.items.some((i) => !i.parked);
}
// Only completed gestures enter the replay. Position within an unobstructed
// parking area is cosmetic. Both clients agree on the park/blocked state.
export function act(s, id, op) {
  if (s.dead) return false;
  const p = s.items.find((i) => i.id === id);
  if (!p) return false;
  if (op === "park") {
    if (!needsFix(p.type)) clearItem(s, p);
    else {
      if (p.parked) return false;
      p.parked = true;
    }
  } else if (op === "block" && p.parked) p.parked = false;
  else if (op === "offer" && p.type === "smiley") {
    clearItem(s, p);
    if (!p.copy) {
      spawn(s, "smiley", true);
      spawn(s, "smiley", true);
    }
  } else if (op === "close" && !needsFix(p.type)) clearItem(s, p);
  else if (
    (op === "decline" && p.type === "call") ||
    (op === "tell-mom" && p.type === "offline")
  )
    clearItem(s, p);
  else if (op === "reply" && p.type === "reply" && !p.stage) p.stage = 1;
  else if (op === "send" && p.type === "reply" && p.stage === 1)
    clearItem(s, p);
  else if (op === "scan" && p.type === "scan" && !p.stage) {
    p.stage = 1;
    p.ready = s.tick + 9;
  } else if (
    op === "isolate" &&
    p.type === "scan" &&
    p.stage === 1 &&
    s.tick >= p.ready
  )
    clearItem(s, p);
  else if (op === "inspect" && p.type === "horse" && !p.stage) p.stage = 1;
  else if (op === "quarantine" && p.type === "horse" && p.stage === 1)
    clearItem(s, p);
  else if (op === "uncheck" && p.type === "lime" && !p.stage) p.stage = 1;
  else if (op === "cancel-file" && p.type === "lime" && p.stage === 1)
    clearItem(s, p);
  else if (op === "eject" && p.type === "disk") clearItem(s, p);
  else if (op === "hangup" && p.type === "modem" && !p.stage) {
    p.stage = 1;
    p.ready = s.tick + 7;
  } else if (
    op === "redial" &&
    p.type === "modem" &&
    p.stage === 1 &&
    s.tick >= p.ready
  )
    clearItem(s, p);
  else if (op === "release" && p.type === "modem" && p.stage === 1) p.stage = 0;
  else return false;
  s.blocked = s.items.some((i) => !i.parked);
  return true;
}
export function percent(packets) {
  return Math.min(99.999, 99 + packets / (packets + 700)).toFixed(3);
}
