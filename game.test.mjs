import test from "node:test";
import assert from "node:assert/strict";
import { ADS } from "../catalog.js";
import { newGame, step, act, HARD, pace, percent } from "../engine.js";

function fix(s, p) {
  if (!p.parked) act(s, p.id, "park");
  for (const op of {
    call: ["decline"],
    offline: ["tell-mom"],
    reply: ["reply", "send"],
    scan: ["scan", "isolate"],
    horse: ["inspect", "quarantine"],
    lime: ["uncheck", "cancel-file"],
    disk: ["eject"],
    modem: ["hangup", "redial"],
  }[p.type] || [])
    act(s, p.id, op);
}
test("smiley offer multiplies once and every copy closes by ID in any order", () => {
  const s = newGame(98);
  while (!s.items.some((p) => p.type === "smiley")) {
    step(s);
    for (const p of [...s.items]) if (p.type !== "smiley") act(s, p.id, "park");
  }
  const packets = s.packets;
  step(s);
  assert.equal(s.packets, packets);
  act(s, s.items[0].id, "offer");
  assert.equal(s.items.length, 2);
  for (const p of [...s.items].reverse()) assert.ok(act(s, p.id, "close"));
  step(s);
  assert.equal(s.packets, packets + 1);
  assert.ok(Number(percent(s.packets)) > 99);
});
test("every critical item has 50 ticks, and parking alone leaves its timer running", () => {
  const s = newGame(1998);
  while (!s.items.some((p) => HARD.has(p.type))) {
    step(s);
    for (const p of [...s.items]) if (!HARD.has(p.type)) act(s, p.id, "park");
  }
  const p = s.items.find((x) => HARD.has(x.type));
  assert.equal(p.expires - p.born, 50);
  act(s, p.id, "park");
  while (s.tick < p.expires - 1) step(s);
  assert.ok(s.items.includes(p));
  const hp = s.hp;
  step(s);
  assert.ok(!s.items.includes(p));
  assert.ok(s.hp < hp);
});
test("10-second difficulty boundaries and no three-minute ending", () => {
  const s = newGame(1999),
    seen = new Set();
  for (let t = 1; t <= 6000; t++) {
    step(s);
    assert.equal(s.level, 1 + Math.floor(t / 100));
    for (const p of [...s.items]) {
      seen.add(p.type);
      fix(s, p);
    }
  }
  assert.ok(!s.dead);
  assert.ok(s.tick > 1800);
  assert.ok(pace(5) < pace(4) && pace(4) < pace(3));
  for (const p of [
    ...HARD,
    ...Object.keys(ADS),
    "reply",
    "music",
    "smiley",
    "grandma",
    "adult",
  ])
    assert.ok(seen.has(p));
  assert.ok(Number(percent(s.packets)) < 100);
});

test("the opening is survivable and all four featured encounters arrive early", () => {
  for (let seed = 0; seed < 64; seed++) {
    const s = newGame(seed);
    const seen = new Set();
    while (s.tick < 600) {
      step(s);
      for (const p of [...s.items]) {
        seen.add(p.type);
        if (s.tick >= 150) fix(s, p);
      }
      if (s.tick === 150) assert.ok(s.hp > 75);
      assert.ok(!s.dead);
    }
    for (const type of ["reply", "music", "call", "offline"])
      assert.ok(seen.has(type), type);
  }
});
test("email needs a reply and send, and a different popup can be closed between them", () => {
  const s = newGame(11);
  s.items = [
    { id: 51, type: "reply", stage: 0 },
    { id: 52, type: "smiley", stage: 0 },
  ];
  assert.equal(act(s, 51, "send"), false);
  assert.ok(act(s, 51, "reply"));
  assert.ok(act(s, 52, "close"));
  assert.ok(act(s, 51, "send"));
  assert.equal(s.items.length, 0);
});
