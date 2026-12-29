// SPDX-License-Identifier: AGPL-3.0-or-later
// Knock Knock Routes: everything that happens in real time. Driving across the grid by ear, the
// walk up to the door, and the three ways to fix a thing.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
//
// Each live part is a plain object L. tick(L, seconds, busy) and key(L, k) return events (see game.js).
// When it is over, L.over holds the result. autoKey(L) says which key a good player would press now:
// the tests use it, and so does "The truck drives itself".
"use strict";
var KKV = (function () {
var T = KKT, DX = [0, 1, 0, -1], DY = [1, 0, -1, 0], COMPASS = ["north", "east", "south", "west"], MS_PER_MPH = 0.447;
function makeRng(seed) {
  var a = (seed >>> 0) || 1;
  var r = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pick = function (l) { return l[Math.floor(r() * l.length)]; };
  r.shuffle = function (l) { l = l.slice(); for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; } return l; };
  return r;
}
var rng = makeRng((Date.now() & 0x7fffffff) || 7);
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
function say(t, who, urgent) { return { say: t, who: who || "narrator", urgent: !!urgent }; }
function snd(n, pan, vol) { return { sound: n, pan: pan || 0, vol: vol === undefined ? 1 : vol }; }
function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; }
function feet(m) { var f = Math.abs(m) * 3.28; return Math.max(10, f < 95 ? Math.round(f / 10) * 10 : Math.round(f / 50) * 50) + " feet"; }

// ---- The map ------------------------------------------------------------------------------------------------------
function inside(M, x, y) { return x >= 0 && y >= 0 && x < M.down.length && y < M.across.length; }
function streetOf(M, x, y, h) { return h % 2 ? M.across[y] : M.down[x]; }
// Where a person lives. Always the same place for the same id, and no two on the same piece of road.
var HOUSES = {};
function houses(map, ids) {
  var M = T.MAPS[map], used = {}, out = {};
  ids.forEach(function (id) {
    for (var n = 0; n < 500; n++) {
      var k = hash(map + id + n), d = k % 2, x = (k >>> 3) % (M.down.length - (d ? 1 : 0)), y = (k >>> 8) % (M.across.length - (d ? 0 : 1)), e = x + "," + y + "," + d;
      if (used[e]) continue;
      used[e] = 1; out[id] = { x: x, y: y, d: d, at: 0.42 + ((k >>> 13) % 20) / 100, side: (k >>> 19) % 2 ? 1 : -1, num: 10 + (k >>> 20) % 89 }; return;
    }
  });
  return out;
}
function house(map, id, ids) { if (!HOUSES[map]) HOUSES[map] = houses(map, ids); return HOUSES[map][id]; }
function address(map, h) { return h.num + " " + streetOf(T.MAPS[map], h.x, h.y, h.d); }
// The house, seen from the truck: how many meters ahead, and on which side. null: not on this piece of road.
function ahead(L) {
  var h = L.house, nx = L.x + DX[L.h], ny = L.y + DY[L.h];
  if (h.d === L.h && h.x === L.x && h.y === L.y) return { m: h.at * L.B - L.s, side: h.side };
  if ((h.d + 2) % 4 === L.h && h.x === nx && h.y === ny) return { m: (1 - h.at) * L.B - L.s, side: -h.side };
  return null;
}
// The shortest way from the next corner: { turn: -1 left, 0 straight, 1 right, n: corners to go }
function route(M, x, y, h, target) {
  var seen = {}, q = [{ x: x, y: y, h: h, first: null, n: 1 }]; seen[x + "," + y + "," + h] = 1;
  while (q.length) {
    var c = q.shift(), order = [0, 1, 3];
    for (var i = 0; i < 3; i++) {
      var h2 = (c.h + order[i]) % 4, nx = c.x + DX[h2], ny = c.y + DY[h2], first = c.first === null ? order[i] : c.first;
      if (!inside(M, nx, ny)) continue;
      if ((h2 === target.d && c.x === target.x && c.y === target.y) || (h2 === (target.d + 2) % 4 && nx === target.x && ny === target.y)) return { turn: first === 3 ? -1 : first, n: c.n };
      var k = nx + "," + ny + "," + h2; if (seen[k]) continue; seen[k] = 1; q.push({ x: nx, y: ny, h: h2, first: first, n: c.n + 1 });
    }
  }
  return { turn: 0, n: 1 };
}
function gps(L) { return route(L.M, L.x + DX[L.h], L.y + DY[L.h], L.h, L.house); }
function canGo(L, turn) { var nx = L.x + DX[L.h], ny = L.y + DY[L.h], h = (L.h + turn + 4) % 4; return inside(L.M, nx + DX[h], ny + DY[h]); }
function depot(map) { var d = T.MAPS[map].depot; return { x: d[0], y: d[1], h: 1, s: 0 }; }

// ---- Driving --------------------------------------------------------------------------------------------------------
// o: { map, pos, house, name, weather, level, noRush, ride, up, gpsTalk }
function drive(o) {
  var M = T.MAPS[o.map], L = { kind: "drive", map: o.map, M: M, B: M.block, x: o.pos.x, y: o.pos.y, h: o.pos.h, s: o.pos.s, v: 0, gear: 0, sig: 0, house: o.house, name: o.name, weather: o.weather, level: o.level, noRush: o.noRush, ride: o.ride, up: o.up || {},
    t: 0, moving: false, dmg: 0, bumps: 0, fine: 0, ping: 0, blink: 0, hz: null, wait: "", last: "", over: null, auto: 0, perfect: false };
  L.grip = Math.min(1, T.WEATHER[o.weather].grip + 0.15 * (L.up.tires || 0));
  L.zone = L.level === "hard" ? 9 : L.level === "normal" ? 15 : 22;
  enter(L, true);
  var here = ahead(L), n = here && here.m > 5 ? 0 : gps(L).n;
  L.par = 30 + (n * L.B + L.B * 0.6) / (o.map === "rural" ? 11 : 8.5);
  return L;
}
function surface(L) { return L.M.gravel.indexOf(streetOf(L.M, L.x, L.y, L.h)) >= 0 ? "gravel" : L.weather === "rain" || L.weather === "snow" ? "wet" : "paved"; }
function enter(L, first) {
  L.surf = surface(L); L.told = false; L.light = null; L.hz = null; L.hzAt = -1; L.house1 = false; L.stopped = false; L.wait = "";
  if (ahead(L) || first) return;
  if (rng() < L.M.lights) { L.light = { on: "far", t: 0 }; return; }
  var p = { easy: 0.35, normal: 0.5, hard: 0.7 }[L.level];
  if (rng() < p) { L.hzAt = 20 + rng() * L.B * 0.12; }
}
function pickHazard(L) {
  var slick = L.surf !== "paved", l = L.M.hazards.filter(function (id) { return !/^drift/.test(id) || slick; });
  if (l.length > 1) l = l.filter(function (id) { return id !== L.lastHz; });
  L.lastHz = rng.pick(l); return L.lastHz;
}
var KEYNAME = { left: "Left arrow", right: "Right arrow", slow: "Down arrow, or Space" };
function turnText(L, r) { var nx = L.x + DX[L.h], ny = L.y + DY[L.h], h = (L.h + r.turn + 4) % 4; return r.turn ? "Turn " + (r.turn < 0 ? "left" : "right") + " onto " + streetOf(L.M, nx, ny, h) + "." : "Straight on."; }
function tellTurn(L) { var r = gps(L); L.told = true; L.last = turnText(L, r); return [snd(r.turn < 0 ? "gps_left" : r.turn > 0 ? "gps_right" : "gps_ahead")].concat(r.turn || L.level === "easy" ? [say(L.last, "gps", true)] : [{ status: L.last }]); }
function band(v) { v = Math.abs(v); return v < 3 ? 0 : v <= 18 ? 1 : v <= 29 ? 2 : v <= 44 ? 3 : 4; }
function loops(L) {
  var v = Math.abs(L.v), amb = { clear: { city: "amb_city", rural: "amb_country", town: "amb_town" }[L.map], rain: "amb_rain", fog: "amb_fog", wind: "amb_wind", snow: "amb_snow" }[L.weather];
  return { eng: ["eng" + band(L.v), 1], road: v > 3 ? ["road_" + L.surf, Math.round(clamp(v / 35, 0.3, 1.3) * 5) / 5] : null, amb: [amb, 1] };
}
function driveTick(L, dt, busy) {
  var ev = [], mph = L.M.gears, easy = L.level === "easy", want = L.gear < 0 ? -7 : mph[L.gear], ms, a, here, left;
  if (L.ride) { L.auto -= dt; if (L.auto <= 0) { L.auto = 0.12; var k = autoKey(L); if (k) ev = ev.concat(driveKey(L, k, true)); if (L.over) return ev; want = L.gear < 0 ? -7 : mph[L.gear]; } }
  if (L.moving) L.t += dt;
  here = ahead(L); left = L.B - L.s;
  // On Easy, the truck helps: it slows down for a turn, near the house, and when something is in the road.
  if (easy && L.gear > 0) { if (L.sig && left < 45) want = Math.min(want, 20); if (here && here.m > -5 && here.m < 70) want = Math.min(want, 12); if (L.hz) want = Math.min(want, 15); }
  if (L.noRush && L.hz) want = Math.min(want, 6);
  if (L.v < want) L.v = Math.min(want, L.v + dt * (7 + 3 * (L.up.engine || 0)) * (L.v < 0 ? 3 : 1));
  else if (L.v > want) L.v = Math.max(want, L.v - dt * (L.hard ? 26 : 15) * L.grip * (1 + 0.2 * (L.up.brakes || 0)));
  if (L.v === 0) L.hard = false;
  ms = L.v * MS_PER_MPH; L.s = Math.max(0, L.s + ms * dt);
  here = ahead(L); left = L.B - L.s;
  if (L.sig) { L.blink -= dt; if (L.blink <= 0) { L.blink = 0.45; ev.push(snd("signal", L.sig * 0.8, 0.8)); } }
  // Something in the road
  if (L.hzAt >= 0 && L.s >= L.hzAt && L.v > 10) { L.hzAt = -1; ev = ev.concat(startHazard(L)); }
  if (L.hz) {
    var z = L.hz, H = T.HAZARDS[z.id]; z.t += dt; z.beat -= dt;
    if (z.beat <= 0) { z.beat = 1.5; ev.push(snd(H.snd, H.side)); }
    if (H.need === "slow" && L.v <= 9 && z.t > 0.3 && !L.noRush) return ev.concat(solve(L, true));
    if (z.limit && z.t > z.limit) return ev.concat(solve(L, false));
    if (left < 25 && !L.noRush) return ev.concat(solve(L, false));
    if (left < 2) L.s = L.B - 2;   // No rush: it waits for you, right here
  }
  // The red light
  if (L.light && !L.hz) {
    var li = L.light, early = 1 + 0.25 * (L.up.gps || 0);
    if (li.on === "far" && left < Math.max(45, ms * 6.2 * early + 20)) { li.on = "red"; li.t = 0; li.stop = 0; ev.push(snd("light_red")); ev.push(say("Red light.", "gps", true)); L.last = "Red light."; }
    else if (li.on === "red") {
      li.t += dt; if (Math.abs(L.v) < 1) li.stop += dt;
      if (easy || L.noRush) { if (left < Math.max(8, ms * ms / 12 + 4) && L.gear > 0) { L.gear = 0; L.hard = true; ev.push(snd("brake", 0, 0.5)); } }
      if (li.stop > 1.6 && li.t > 3) { li.on = "green"; L.last = "Green light. Go."; ev.push(snd("light_green")); ev.push(say("Green light." + (easy ? " Press Up." : ""), "gps", true)); }
      else if (left <= 0) { li.on = "ran"; L.fine += 5; L.last = "You ran a red light."; ev.push(snd("horn_car", 0.6)); ev.push(say("That was red! A five dollar ticket.", "gps", true)); }
    }
  }
  // What Penny says
  if (!here && !L.told && !L.hz && !(L.light && L.light.on === "red" && L.v > 1) && left < Math.max(60, ms * 5 * (1 + 0.3 * (L.up.gps || 0)) + 30)) ev = ev.concat(tellTurn(L));
  if (here && here.m > -L.zone - 60) {
    if (!L.house1 && here.m < 160) { L.house1 = true; L.last = "Number " + L.house.num + " is " + feet(here.m) + " ahead, on the " + (here.side < 0 ? "left" : "right") + "."; if (here.m > 0) ev.push(say(L.last, "gps", true)); }
    if (L.house1) {
      L.ping -= dt; var d = Math.abs(here.m);
      if (L.ping <= 0) { L.ping = d <= L.zone ? 0.3 : clamp(d / 55, 0.4, 1.4); ev.push(d <= L.zone ? snd("lock", here.side * 0.6) : snd("ping", here.side * 0.85, clamp(1.1 - d / 200, 0.4, 1))); }
      if (L.gear < 0 && here.m >= 0) { L.gear = 0; L.v = 0; }
      if (L.v === 0 && L.gear === 0 && L.moving) {
        if (d <= L.zone) { L.perfect = d < 4; L.over = { t: L.t, late: L.t > L.par, dmg: Math.round(L.dmg), bumps: L.bumps, fine: L.fine, perfect: L.perfect, pos: { x: L.x, y: L.y, h: L.h, s: L.s } }; return ev.concat([snd("stop_engine")]); }
        if (!L.stopped) { L.stopped = true; L.last = here.m > 0 ? "Not there yet. The house is " + feet(here.m) + " ahead. Press Up." : "You passed it, by " + feet(here.m) + ". Press Down to back up."; ev.push(say(L.last, "gps", true)); }
      }
    }
    if (here.m < -L.zone - 5 && L.v > 5 && !L.passed) { L.passed = true; L.last = "You passed the house. Stop with Space, then back up with Down."; ev.push(say(L.last, "gps", true)); }
  }
  if (Math.abs(L.v) > 1) L.stopped = false;
  if (L.s >= L.B) ev = ev.concat(corner(L));
  return ev;
}
function corner(L) {
  var r = gps(L), ev = [], easy = L.level === "easy" || L.noRush, turn = L.sig, waited = L.wait === "corner";
  if (L.light && L.light.on === "red" && easy) { L.s = L.B; L.v = 0; L.gear = 0; return ev; }
  // On Easy, the truck waits at the corner until you signal the way that Penny said (or press Up to go your own way).
  if ((easy && turn !== r.turn && !L.own) || !canGo(L, turn)) {
    L.s = L.B; L.v = 0; L.gear = 0;
    if (!waited) { L.wait = "corner"; if (!canGo(L, turn)) L.sig = 0; ev.push(snd("brake", 0, 0.5)); L.told = false; ev = ev.concat(tellTurn(L)); L.last = (canGo(L, 0) ? "" : "The road ends here. ") + L.last; if (r.turn) ev.push(say("Press the " + (r.turn < 0 ? "Left" : "Right") + " arrow.", "gps")); else ev.push(say("Press Up.", "gps")); }
    return ev;
  }
  if (turn && L.v > 29) { ev.push(snd("skid", turn * 0.5)); hurt(L, { easy: 4, normal: 9, hard: 13 }[L.level]); L.bumps++; L.v = 18; ev.push(say("Too fast for that corner!", "gps", true)); }
  L.x += DX[L.h]; L.y += DY[L.h]; L.h = (L.h + turn + 4) % 4; L.s = 0; L.sig = 0; L.own = false; L.passed = false;
  enter(L);
  if (turn !== r.turn) { L.last = "New route."; ev.push(snd("gps_new")); ev.push(say("New route.", "gps", true)); }
  return ev;
}
function hurt(L, n) { L.dmg = Math.min(100, L.dmg + n * (1 - 0.3 * (L.up.springs || 0))); }
function startHazard(L) {
  var id = pickHazard(L), H = T.HAZARDS[id];
  L.hz = { id: id, t: 0, beat: 1.5, limit: L.noRush ? 0 : { easy: 6.5, normal: 4.2, hard: 2.9 }[L.level] + 0.4 * (L.up.brakes || 0) };
  L.last = H.say + (L.level === "easy" ? " " + KEYNAME[H.need] + "." : "");
  return [snd(H.snd, H.side), say(L.last, "gps", true)];
}
function solve(L, ok) {
  var H = T.HAZARDS[L.hz.id]; L.hz = null; L.last = ok ? H.good : H.bad; L.grace = 0.35;
  if (ok) { L.dodged = (L.dodged || 0) + 1; return [snd("good", 0, 0.5), { status: H.good }].concat(L.level === "easy" ? [say(H.good, "narrator", true)] : []); }
  L.bumps++; hurt(L, 14); L.v = Math.min(L.v, 10);
  return [snd(H.need === "slow" ? "crash" : "clunk"), say(H.bad, "narrator", true)];
}
function where(L) {
  var here = ahead(L), st = streetOf(L.M, L.x, L.y, L.h), v = Math.round(Math.abs(L.v));
  return (v ? v + " miles an hour" : "Standing") + " on " + st + ", heading " + COMPASS[L.h] + ". " + (here && here.m > -L.zone ? "The house is " + feet(here.m) + " ahead, on the " + (here.side < 0 ? "left" : "right") + "." : here && here.m > -80 ? "The house is " + feet(here.m) + " behind you." : turnText(L, gps(L)) + " " + gps(L).n + (gps(L).n === 1 ? " corner" : " corners") + " to go.") +
    (L.sig ? " Your " + (L.sig < 0 ? "left" : "right") + " signal is on." : "") + (L.dmg > 20 ? " Something is rattling in the back." : "");
}
function driveKey(L, k, own) {
  var mph = L.M.gears, ev = [];
  if (L.ride && !own && ["up", "down", "left", "right", "space"].indexOf(k) >= 0) return [{ status: "The truck drives itself. You can change that in Settings." }];
  if (k === "s") return [say(where(L), "gps", true)];
  if (k === "r") { var here = ahead(L); return L.hz ? [snd(T.HAZARDS[L.hz.id].snd, T.HAZARDS[L.hz.id].side), say(T.HAZARDS[L.hz.id].say + " " + KEYNAME[T.HAZARDS[L.hz.id].need] + ".", "gps", true)] : here && here.m > -80 ? [say(where(L), "gps", true)] : tellTurn(L).filter(function (e) { return !e.say; }).concat([say(turnText(L, gps(L)), "gps", true)]); }
  if (k === "h") { ev = [snd(L.up.horn ? "horn_music" : "horn_truck")]; return L.hz && /^(deer|cows|geese|cat|dog)$/.test(L.hz.id) ? ev.concat(solve(L, true)) : ev; }
  if (L.hz) {
    var need = T.HAZARDS[L.hz.id].need;
    if (need === "slow" && (k === "down" || k === "space")) { if (k === "space") { L.gear = 0; L.hard = true; } else L.gear = Math.min(L.gear, 1); return [snd("brake", 0, 0.8)].concat(solve(L, true)); }
    if (k === "left" || k === "right") return need === "slow" ? [snd("tick", k === "left" ? -0.6 : 0.6)] : solve(L, k === need);
  }
  if (k === "up") {
    if (L.wait === "corner") { L.wait = ""; if (canGo(L, 0)) { L.sig = 0; L.own = true; L.gear = 1; return [{ tone: 0.3 }]; } L.wait = "corner"; return tellTurn(L); }
    if (L.light && L.light.on === "red" && L.v < 1 && L.B - L.s < 30) return [snd("light_red", 0, 0.6)];
    if (!L.moving) { L.moving = true; ev.push(snd("start_engine")); }
    if (L.gear < mph.length - 1) { L.gear++; L.hard = false; ev.push({ tone: L.gear / 4 }); ev.push({ status: mph[Math.max(0, L.gear)] + " miles an hour" }); }
    return ev;
  }
  if (k === "down") {
    if (L.gear > 0) { L.gear--; return [{ tone: L.gear / 4 }, { status: mph[L.gear] + " miles an hour" }]; }
    var a = ahead(L); if (L.v === 0 && a && a.m < 0 && L.moving) { L.gear = -1; return [snd("backup", 0, 0.5), { status: "Backing up" }]; }
    return [];
  }
  if (k === "space") { if (L.v || L.gear) { L.gear = 0; L.hard = true; ev.push(snd("brake", 0, clamp(Math.abs(L.v) / 30, 0.2, 1))); } return ev; }
  if (k === "left" || k === "right") {
    var d = k === "left" ? -1 : 1;
    L.sig = L.sig === d && L.wait !== "corner" ? 0 : d; L.blink = 0.45;
    if (L.wait === "corner") { if (!canGo(L, d)) { L.sig = 0; return [snd("bad"), say("There is no road that way.", "gps", true)]; } L.wait = ""; L.own = true; L.gear = 1; }
    return [snd("signal", d * 0.8), { status: L.sig ? "Signal " + k : "Signal off" }];
  }
  return ev;
}

// ---- The walk to the door ------------------------------------------------------------------------------------------------
function walk(o) {
  var r = makeRng(hash(o.map + o.id)), m = [], n = 3 + Math.floor(r() * 3), prev = "up";
  for (var i = 0; i < n; i++) { var c = r.pick(prev === "up" ? ["up", "left", "right"] : ["up"]); m.push(c); prev = c; }
  if (m.indexOf("left") < 0 && m.indexOf("right") < 0) m[1] = r.pick(["left", "right"]);
  return { kind: "walk", map: o.map, moves: m, steps: 2 + Math.floor(r() * 3), i: 0, up: 0, t: 0, cue: 0.4, wrong: 0, last: "", over: null };
}
function walkNeed(L) { return L.i < L.moves.length ? L.moves[L.i] : "up"; }
function walkCue(L) { var n = walkNeed(L); return snd("windchime", n === "left" ? -0.95 : n === "right" ? 0.95 : 0, 0.5 + 0.5 * (L.i + L.up) / (L.moves.length + L.steps)); }
function walkTick(L, dt) { L.t += dt; L.cue -= dt; if (L.cue > 0) return []; L.cue = 1.7; return L.i < L.moves.length ? [walkCue(L)] : []; }
function walkKey(L, k) {
  if (k === "r" || k === "s") { var n = walkNeed(L); return [L.i < L.moves.length ? walkCue(L) : snd("tick"), say(L.i >= L.moves.length ? (L.steps - L.up === 1 ? "One more porch step. Press Up." : (L.steps - L.up) + " porch steps left. Press Up for each one.") : n === "up" ? "The chimes are straight ahead. Up arrow." : "The chimes are on your " + n + ". " + (n === "left" ? "Left" : "Right") + " arrow.", "narrator", true)]; }
  if (["up", "left", "right"].indexOf(k) < 0) return [];
  if (k !== walkNeed(L)) { L.wrong++; L.last = "That is a bush."; L.cue = 0.5; return [snd("bush", k === "left" ? -0.6 : k === "right" ? 0.6 : 0)]; }
  if (L.i < L.moves.length) {
    L.i++; L.cue = 0.45; var ev = [snd(L.map === "rural" ? "step_gravel" : "step_path", k === "left" ? -0.4 : k === "right" ? 0.4 : 0)];
    if (L.i === L.moves.length) { L.last = L.steps + " porch steps. Press Up for each one."; ev.push(say(L.last, "narrator", true)); }
    return ev;
  }
  L.up++; L.last = "Step " + L.up; if (L.up >= L.steps) L.over = { wrong: L.wrong };
  return [snd("step_wood", L.up % 2 ? -0.15 : 0.15)];
}

// ---- Fixing: "match" a tone, "solder" a pattern, "clean" by ear ---------------------------------------------------------------------
var FIXHELP = { match: "You hear the right note first, and then yours. Left makes yours lower, Right makes it higher. When they are the same, press Space.", solder: "You hear a pattern. Then press the same arrows. Low to high: Left, Down, Up, Right.", clean: "Listen where the dust hisses. Left, Right, or Up for the middle." };
function fix(o) {
  var L = { kind: "fix", mode: o.mode, level: o.level, noRush: o.noRush, phase: "intro", t: 0, i: 0, good: 0, play: [], last: "", over: null };
  L.n = o.mode === "clean" ? 8 : 3; return L;
}
function round(L) {
  var easy = L.level === "easy", i;
  L.t = 0; L.miss = false; L.phase = "go"; L.play = [];
  if (L.i >= L.n) { L.over = { score: L.good / L.n }; return []; }
  if (L.mode === "match") { L.want = 1 + Math.floor(rng() * 11); do { L.pos = Math.floor(rng() * 13); } while (Math.abs(L.pos - L.want) < 3); L.play = [[0.15, L.want], [0.75, L.pos]]; }
  if (L.mode === "solder") { L.seq = []; var n = (easy ? 2 : L.level === "hard" ? 4 : 3) + L.i; for (i = 0; i < n; i++) L.seq.push(rng.pick(["left", "down", "up", "right"])); return listen(L); }
  if (L.mode === "clean") { var was = L.side; do { L.side = rng.pick(["left", "up", "right"]); } while (L.side === was && rng() < 0.7); L.cue = 0.35; L.wait = false; }
  return [];
}
function listen(L) { L.phase = "listen"; L.t = 0; L.k = 0; L.at = 0; return []; }
function fixTick(L, dt, busy) {
  var ev = []; L.t += dt;
  if (L.phase === "intro") { if (busy || L.t < 0.6) return []; return round(L); }
  if (L.phase === "gap") { if (busy || L.t < 0.7) return []; L.i++; return round(L); }
  if (L.mode === "match") { L.play = L.play.filter(function (p) { p[0] -= dt; if (p[0] <= 0) { ev.push({ tone: p[1] / 12 }); return false; } return true; }); return ev; }
  if (L.phase === "listen") { if (busy && L.at === 0) { L.t = 0; return []; } if (L.at < L.seq.length && L.t > 0.4 + L.at * (L.level === "easy" ? 0.6 : 0.42)) { ev.push(snd("sol_" + L.seq[L.at])); L.at++; } if (L.at >= L.seq.length && L.t > 0.7 + L.seq.length * 0.6) { L.phase = "go"; ev.push(snd("tick")); } return ev; }
  if (L.mode === "clean") {
    L.cue -= dt; if (L.cue <= 0) { L.cue = 1.1; ev.push(snd("hiss", L.side === "left" ? -0.95 : L.side === "right" ? 0.95 : 0)); }
    var lim = L.noRush || L.level === "easy" ? 0 : L.level === "hard" ? 2 : 3.5;
    if (lim && L.t > lim) { L.last = "Too slow. The dust settled."; L.phase = "gap"; L.t = 0; ev.push(snd("bad", 0, 0.6)); }
  }
  return ev;
}
function fixKey(L, k) {
  if (k === "r" || k === "s") { if (L.phase === "intro") return []; if (L.mode === "match") { L.play = [[0.05, L.want], [0.65, L.pos]]; return []; } if (L.mode === "solder" && L.phase === "go") return listen(L); L.cue = 0; return []; }
  if (L.phase === "intro") { if (k === "space") { L.t = 0.6; return [{ hush: true }]; } return []; }
  if (L.phase === "gap") return [];
  if (L.mode === "match") {
    if (k === "left" || k === "right") { L.pos = clamp(L.pos + (k === "left" ? -1 : 1), 0, 12); L.play = []; return [snd("turnscrew", k === "left" ? -0.4 : 0.4, 0.6), { tone: L.pos / 12 }]; }
    if (k !== "space") return [];
    var off = L.pos - L.want, ok = Math.abs(off) <= (L.level === "easy" ? 1 : 0);
    if (ok) { if (!L.miss) L.good++; L.last = "It fits."; L.phase = "gap"; L.t = 0; return [snd("good")]; }
    L.last = off < 0 ? "Too low." : "Too high."; L.miss = L.miss || L.level !== "easy"; L.play = [[0.9, L.want], [1.5, L.pos]]; return [snd("bad", 0, 0.6), say(L.last, "narrator", true)];
  }
  if (["left", "right", "up", "down"].indexOf(k) < 0) return [];
  if (L.mode === "solder") {
    if (L.phase === "listen") return [];
    var ev = [snd("sol_" + k)];
    if (k !== L.seq[L.k]) { L.last = "Not that one. Listen again."; L.miss = true; return [snd("bad", 0, 0.7), say(L.last, "narrator", true)].concat(listen(L)); }
    L.k++; if (L.k < L.seq.length) return ev;
    if (!L.miss) L.good++; else L.good += 0.5; L.last = "That holds."; L.phase = "gap"; L.t = 0; return ev.concat([snd("good", 0, 0.7)]);
  }
  if (k === "down") return [];
  L.phase = "gap"; L.t = 0.35;
  if (k === L.side) { L.good++; L.last = "Clean."; return [snd("puff", k === "left" ? -0.8 : k === "right" ? 0.8 : 0)]; }
  L.last = "You missed it."; return [snd("bad", 0, 0.6)];
}

// ---- What a good player would press now ------------------------------------------------------------------------------------------------
function autoKey(L) {
  if (L.kind === "walk") return walkNeed(L);
  if (L.kind === "fix") {
    if (L.phase !== "go") return null;
    if (L.mode === "match") return L.pos < L.want ? "right" : L.pos > L.want ? "left" : "space";
    return L.mode === "solder" ? L.seq[L.k] : L.side;
  }
  var here = ahead(L), left = L.B - L.s, r, top;
  if (L.hz) { var need = T.HAZARDS[L.hz.id].need; return L.hz.t < 0.7 ? null : need === "slow" ? "down" : need; }
  if (L.wait === "corner") { r = gps(L); return r.turn < 0 ? "left" : r.turn > 0 ? "right" : "up"; }
  if (here && here.m > -L.zone) {
    var stop = Math.pow(L.v * MS_PER_MPH, 2) / (2 * 26 * L.grip * (1 + 0.2 * (L.up.brakes || 0)) * MS_PER_MPH) + 0.6;
    if (here.m <= stop) return L.gear !== 0 ? "space" : null;
    top = here.m < 75 ? 1 : L.M.gears.length - 1;
  } else if (here && here.m > -90) { if (L.v === 0 && L.gear === 0) return "down"; return L.gear > 0 ? "space" : null; }
  else {
    if (L.light && L.light.on === "red") { var bd = Math.pow(L.v * MS_PER_MPH, 2) / (15 * L.grip * 0.9) + 8; if (left < bd) return L.gear > 0 ? "space" : null; return L.gear > 1 && left < bd * 1.8 ? "down" : null; }
    r = gps(L); if (L.told && L.sig !== r.turn) return r.turn < 0 ? "left" : r.turn > 0 ? "right" : L.sig < 0 ? "left" : "right";
    top = r.turn && left < 70 + 40 / L.grip * (L.v > 40 ? 2 : 1) ? 2 : L.M.gears.length - 1;
  }
  return L.gear < top ? "up" : L.gear > top ? "down" : null;
}
var TICK = { drive: driveTick, walk: walkTick, fix: fixTick }, KEY = { drive: driveKey, walk: walkKey, fix: fixKey };
return { rng: rng, makeRng: makeRng, clamp: clamp, say: say, snd: snd, hash: hash, house: house, address: address, streetOf: streetOf, depot: depot, route: route, ahead: ahead, gps: gps, drive: drive, walk: walk, fix: fix, loops: loops, where: where, FIXHELP: FIXHELP, autoKey: autoKey, turnText: turnText,
  tick: function (L, dt, busy) { return TICK[L.kind](L, dt, busy); }, key: function (L, k) { return KEY[L.kind](L, k); } };
})();
if (typeof module !== "undefined") module.exports = KKV;
