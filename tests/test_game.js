// SPDX-License-Identifier: AGPL-3.0-or-later
// Knock Knock Routes. Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Plays the whole game without a window: every job, person, riddle, repair and story, with careful
// players and with clumsy ones, and checks every word, sound and page on the way.
// Run: node tests/test_game.js
"use strict";
const path = require("path"), fs = require("fs"), vm = require("vm"), assert = require("assert");
const www = path.join(__dirname, "..", "www");
const FILES = ["town.js", "midnight.js", "county.js", "repairs.js", "sounds.js", "road.js", "game.js", "draw.js"];
const { KKT, KKM, KKC, KKR, KKS, KKV, KK, KKDR } = vm.runInThisContext(FILES.map(f => fs.readFileSync(path.join(www, f), "utf8").replace(/if \(typeof module[^\n]*/g, "")).join("\n;\n") + "\n;({ KKT, KKM, KKC, KKR, KKS, KKV, KK, KKDR })");
let checks = 0; const ok = (x, m) => { checks++; if (!x) assert.fail(m); };
const pen = {}; for (const k of ["rect", "circle", "ring", "line", "poly", "text"]) pen[k] = (...a) => { for (const v of a.flat(3)) if (typeof v === "number") ok(Number.isFinite(v), k + " got " + v); else ok(v !== undefined || k !== "text", k + " got undefined"); };
const roles = new Set(KKT.ROLES.map(r => r.id).concat("help")), sounds = new Set(KKS.SOUND_NAMES);

// ---- The words and the data
const text = s => { ok(typeof s === "string" && s.trim() === s && s.length, "text: " + s); ok(!/undefined|NaN|[^\x20-\x7e]|  /.test(s), "odd character in: " + s); };
const deep = x => { if (typeof x === "string") { if (x) text(x); } else if (x && typeof x === "object") Object.values(x).forEach(deep); };
[KKT, KKM, KKC, KKR].forEach(deep);
for (const p of KKM.PEOPLE.concat(KKC.PEOPLE)) { ok(roles.has(p.role), p.id); if (p.door) ok(p.oops, p.id + " says something if you do it the wrong way"); if (p.oopsSnd) ok(sounds.has(p.oopsSnd), p.oopsSnd); }
for (const p of KKC.PEOPLE) { ok(p.talks.length === 4 && p.talks.every(t => t.length === 4), p.id); ok(KKC.ROUTES.some(r => r.id === p.route), p.route); }
for (const l of [KKM.SPOTS, KKM.RIDDLES, KKC.BIG]) for (const r of l) { ok(r.length === 4 && new Set(r).size === 4, r[0]); }
for (const j of KKR.JOBS) { ok(sounds.has(j.snd), j.snd); ok(j.faults.length === 4 && new Set(j.faults).size === 4 && j.tests.length === 3 && KKV.FIXHELP[j.fix], j.id); j.tests.forEach(t => ok(!t[2] || sounds.has(t[2]), t[2])); }
for (const m of KKM.MYSTERY) ok(sounds.has(m.snd), m.snd);
for (const b of KKC.BOX) ok(!b[1] || sounds.has(b[1]), b[1]);
for (const [id, h] of Object.entries(KKT.HAZARDS)) { ok(sounds.has(h.snd), id); ok(h.need === "slow" ? true : h.side < 0 ? h.need === "right" : h.need === "left" || id === "ambulance", id + " steers away from the sound"); }
for (const m of Object.values(KKT.MAPS)) m.hazards.forEach(h => ok(KKT.HAZARDS[h], h));
for (const g of KKS.GUIDE) ok(sounds.has(g[0]), g[0]); for (const l of KKS.LOOPS) ok(sounds.has(l), l);
for (const j in KK.JOBS) { const seen = new Set(); for (const id of KK.JOBS[j].ids) { const h = KKV.house(j, id, KK.JOBS[j].ids); ok(h, "a house for " + id); const k = [h.x, h.y, h.d].join(); ok(!seen.has(k), "one house on each piece of road"); seen.add(k); } }

// ---- A player
let G, spoken = 0, now = "2026-12-29", lastSeen;
const said = new Set();
function take(evs) {
  ok(Array.isArray(evs), "events");
  for (const e of evs) {
    if (e.say !== undefined) { spoken++; said.add(e.say); ok(e.say && !/undefined|NaN|\bnull\b|\[object|  /.test(e.say), "said: " + e.say); ok(roles.has(e.who), "who: " + e.who); ok(!/[.!?:] ?\./.test(e.say), "two stops: " + e.say); }
    for (const k of ["sound", "after", "music"]) if (e[k]) ok(sounds.has(e[k]), k + " " + e[k]);
    if (e.loop) ok(["amb", "eng", "road"].includes(e.loop) && (e.name === null || KKS.LOOPS.includes(e.name)), "loop " + e.name);
  }
  const key = G.pv + "|" + (G.live ? Math.floor(G.live.t * 2) : ""); if (key === lastSeen) return evs; lastSeen = key;
  const v = KK.view(G);
  ok(v.title && !/undefined|NaN/.test(v.title), "title " + v.title); ok(v.id !== "none", "a real page, not " + JSON.stringify(G.page)); ok(v.items.some(i => i.t === "button"), "a button on " + v.id);
  const keys = v.items.filter(i => i.key).map(i => i.key); ok(new Set(keys).size === keys.length, "one key twice on " + v.id + " " + v.title + ": " + keys);
  ok(v.items.filter(i => i.main).length <= 1, "one main button on " + v.id);
  for (const i of v.items) { const t = i.label || i.text; ok(t && !/undefined|NaN|\[object|[.!?:] ?\.(?!\.)/.test(t), v.id + ": " + t); }
  for (const l of v.lines) ok(l && !/undefined|NaN/.test(l), v.id + ": " + l);
  if (v.scene) { KKDR.scene(pen, v.scene, 900, 480, false); KKDR.scene(pen, v.scene, 900, 240, true); }
  return evs;
}
const act = (a, v, vals) => take(KK.act(G, a, v, vals)), key = k => { const e = KK.key(G, k); if (e) take(e); return e; };
let drives = 0, seconds = 0, bumps = 0;
function live(skill) {
  let n = 0, react = 0; const L = G.live;
  while (G.live === L) {
    ok(n++ < 200000, "it ends: " + JSON.stringify({ ...L, M: 0 })); take(KK.tick(G, 0.02, false)); if (G.live !== L) break;
    react += 0.02; if (react < (skill === 1 ? 0.15 : 0.3)) continue; react = 0;
    let k = KKV.autoKey(L); if (Math.random() > skill) k = KKV.rng.pick(["up", "down", "left", "right", "space", "r", "s", "h", k]);
    if (k) key(k);
  }
  if (L.kind === "drive") { drives++; seconds += n * 0.02; bumps += L.bumps; }
}
const good = (st, opts, skill) => {   // the best answer
  const pick = re => opts.find(o => re.test(o[1])), P = G.P, sh = P.shift, who = [...KKM.PEOPLE, ...KKC.PEOPLE].find(p => p.id === st.p);
  if (Math.random() > skill) return KKV.rng.pick(opts)[1];
  const extra = pick(/^(listen|parcel|box)$/); if (extra && Math.random() < 0.7) return extra[1];
  if (pick(/^knock$/)) return who && who.door === "bell" ? "bell" : "knock";
  if (pick(/^give$/)) return st.says === st.slip ? "give" : "keep";
  if (pick(/^plug$/)) { const t = opts.find(o => /^(hear|test:|codes)/.test(o[1]) && !/done/.test(o[0])); if (t && Math.random() < 0.6) return t[1]; return st.off ? "guess" : "plug"; }
  if (pick(/^fault:0$/)) return "fault:0";
  return (pick(/:1$/) || opts[0])[1];
};
function shift(job, skill, leave) {
  act("job:" + job); act("shift:" + job); let guard = 0; const P = G.P;
  while (G.P.shift) {
    ok(guard++ < 400, "the shift ends");
    if (leave && Math.random() < 0.06) {   // take a break, close the game, and come back
      if (G.live) { for (let i = 0; i < 200; i++) KK.tick(G, 0.02, false); key("escape"); } else act("home");
      ok(G.page.id === "home", "home after a break"); G = KK.newGame(JSON.parse(JSON.stringify(G.store)), G.plat); take(KK.start(G)); if (!G.P) { act("signin:" + G.store.current); act("pinok", null, { pin: "12" }); } act("resume"); continue;
    }
    if (G.live) { live(skill); continue; }
    ok(G.page.id === "node", "on foot: " + G.page.id); const sh = G.P.shift; act("again");
    const o = good(sh.stops[sh.i], sh.node.opts, skill); act("do:" + o);
  }
  ok(G.page.id === "home", "home after the shift"); ok(G.P.money >= 0, "never less than nothing");
}
function fresh(name, set) { G = KK.newGame(null, { name: "test", today: () => now, canQuit: true, speakMenusOption: true, piper: true }); Object.assign(G.S, set || {}); take(KK.start(G)); act("newplayer"); act("create", null, { name: "" }); ok(G.page.note, "a name is needed"); act("create", null, { name, pin: "12" }); ok(G.P && G.P.name === name, "made"); }

// ---- One careful player does everything there is
fresh("Careful Carla", { level: "normal" });
let s = 0; const wants = P => KK.friends(P) < 12 || !P.supperDone || !P.clockDone || KKR.JOBS.some(j => !P.fixed[j.id]) || Object.keys(P.riddles).length < 20 || P.spots < 10 || !P.badges.storm;
while (wants(G.P)) {
  ok(s++ < 160, "everything can be finished: " + JSON.stringify({ friends: KK.friends(G.P), fixed: Object.keys(G.P.fixed).length, riddles: Object.keys(G.P.riddles).length, spots: G.P.spots, clues: G.P.clues }));
  const P = G.P, job = s < 4 ? ["city", "rural", "town"][s - 1] : KK.friends(P) < 12 && s % 3 === 0 ? "rural" : KKR.JOBS.some(j => !P.fixed[j.id]) && s % 3 === 1 ? "town" : "city";
  shift(job, 1, s % 5 === 0); if (G.page.id === "node") act("do:storyend");
  act("garage"); for (const it of KKT.SHOP) while ((G.P.up[it[0]] || 0) < it[2].length && G.P.money >= it[2][G.P.up[it[0]] || 0]) act("buy:" + it[0]);
}
{ const P = G.P; ok(P.supperDone && P.clockDone, "both stories end"); act("supper"); act("strike"); ok(G.sent.eng === "", "no engine on a page"); while (P.money < 500) shift("town", 1); while (P.knocks < 50) shift("city", 1);
  const missing = KKT.BADGES.filter(b => !P.badges[b[0]]).map(b => b[0]); ok(!missing.length, "every badge can be earned: " + missing); console.log("Carla finished everything in " + s + " shifts, " + P.stops + " stops, " + P.earned + " dollars, " + KK.rank(P) + "."); }

// ---- Every page and setting
for (const a of ["home", "garage", "paint", "dopaint:blue", "practice", "sounds", "book", "badges", "folks", "mystery", "manual", "settings", "help", "save"]) { act(a); if (a !== "save") ok(G.page.id !== "none", a); }
act("sounds"); KKS.GUIDE.forEach((_, i) => act("hear:" + i));
for (const lv of ["easy", "normal", "hard"]) { act("level", lv); for (const a of ["pdrive:city", "pdrive:rural", "pdrive:town", "pwalk", "pfix:match", "pfix:solder", "pfix:clean"]) { act(a); live(1); ok(G.page.id === "practice", "back to practice"); } }
for (const k of ["f1", "f2", "f2", "f3", "f3", "f4", "f4", "escape", "escape"]) key(k);
for (const r of KKT.ROLES) act("voice:" + r.id, "en_US-joe-medium"); act("setn:volume", "70"); act("setn:voiceRate", "1.3"); for (const k of ["noRush", "ride", "skipWalk", "sounds", "ambience", "music", "voicesOn", "pictures", "large", "contrast"]) { const was = G.S[k]; act("set:" + k, !was); ok(G.S[k] === !was, k); act("set:" + k, was); }

// ---- PIN, two players, removing one, and a broken save
act("signout"); ok(G.page.id === "signin", "signed out"); const cid = Object.keys(G.store.players)[0];
act("signin:" + cid); ok(G.page.id === "pin", "asks for the PIN"); act("pinok", null, { pin: "99" }); ok(!G.P, "a wrong PIN stays out"); act("pinok", null, { pin: "12" }); ok(G.P, "the right PIN gets in");
act("signout"); act("newplayer"); act("create", null, { name: "careful carla" }); ok(!G.P, "no two with one name"); act("create", null, { name: "Bo" }); ok(G.P.name === "Bo", "a second driver");
act("removeplayers"); act("askremove:" + cid); act("doremove", null, { pin: "1" }); ok(G.store.players[cid], "removing needs the PIN too"); act("doremove", null, { pin: "12" }); ok(!G.store.players[cid], "removed");
for (const bad of [null, 5, {}, { players: { x: { name: "Old" } }, settings: { volume: "loud", level: "?" } }]) { G = KK.newGame(bad, {}); take(KK.start(G)); ok(typeof G.S.volume === "number", "a broken save is mended"); }
{ const b = KK.newGame({ players: { x: { id: "x", name: "Old" } }, current: "x" }, {}); G = b; take(KK.start(G)); shift("city", 1); }

// ---- Clumsy players, on every level, always get to the end
for (const [lv, noRush, ride, skip] of [["easy", false, false, false], ["easy", true, false, false], ["normal", false, false, false], ["normal", true, false, true], ["hard", false, false, false], ["hard", false, true, false], ["easy", false, true, true]])
  for (const job of ["city", "rural", "town"]) { fresh("Clumsy", { level: lv, noRush, ride, skipWalk: skip, sounds: lv !== "hard", voicesOn: lv !== "normal" }); const b0 = bumps, d0 = drives; for (let i = 0; i < 5; i++) shift(job, 0.8, i === 3); if (ride) ok(bumps === b0, "the truck drives itself without a bump"); }
console.log("GAME OK: " + checks + " checks, " + drives + " drives of " + Math.round(seconds / drives) + " seconds, " + spoken + " lines spoken, " + said.size + " different ones.");
