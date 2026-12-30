// SPDX-License-Identifier: AGPL-3.0-or-later
// Knock Knock Routes: the heart of the game. Signing in, saving, the shifts of the three jobs, what
// happens at every door, the garage, badges and settings. The Linux, Windows and Android apps all
// use this same file, and draw its pages the same way: every page is a list of items (see view()).
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
//
// The apps call:
//   KK.newGame(store, platform)  -> G         store is the saved JSON (or null)
//   KK.start(G)                  -> events
//   KK.view(G)                   -> the page: { id, title, lines, items, back, live, scene }
//   KK.act(G, act, value, values)-> events    a button, a choice or a check box
//   KK.key(G, key)               -> events or null (a key the page does not use)
//   KK.tick(G, seconds, busy)    -> events    only while view(G).live; busy: voices still talking
// Events: { sound, pan, vol }  { tone }  { say, who, urgent }  { after: sound }  { status }  { music }
//   { hush }  { quit }  { loop: "amb", "eng" or "road", name, level }   (name null: that loop stops)
// "after" is a sound that waits for the words before it. G.pv changes whenever the page changes.
"use strict";
var KK = (function () {
var VERSION = "1.0.1", NAME = "Knock Knock Routes", T = KKT, V = KKV, rng = V.rng, say = V.say, snd = V.snd, clamp = V.clamp, hash = V.hash;
var JOBS = {
  city: { name: "Midnight Courier", about: "Food, packages and mysterious parcels, in Lantern City, at night.", ids: KKM.PEOPLE.map(function (p) { return p.id; }).concat(["tower"], KKM.NAMES.map(function (_, i) { return "name" + i; })) },
  rural: { name: "Rural Route", about: "The mail of Willow County, over dirt roads and highways.", ids: KKC.PEOPLE.map(function (p) { return p.id; }) },
  town: { name: "Repair Runner", about: "Broken things in Maplewood. Knock, listen, find the fault, and fix it.", ids: KKR.PEOPLE.map(function (_, i) { return "home" + i; }) }
};
var ORDER = ["city", "rural", "town"];
var RANKS = [[0, "Learner"], [5, "Driver"], [15, "Trusted Driver"], [35, "Road Star"], [70, "Route Captain"], [120, "Legend of the Road"]];
function help(t) { return { say: t, who: "help", urgent: true }; }
function dot(s) { return /[.!?:]$/.test(s) ? s : s + "."; }
function low(s) { if (/^(I|[A-Z]{2,}|\S*[a-z][A-Z]\S*)\b/.test(s)) return s; return s.charAt(0).toLowerCase() + s.slice(1); }
function count(n, one, many) { return n + " " + (n === 1 ? one : many || one + "s"); }
function money(n) { return count(n, "dollar"); }
function by(list, id) { return list.filter(function (x) { return (x.id || x[0]) === id; })[0]; }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function today(G) { var d = new Date(); return G.plat.today ? G.plat.today() : d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

// ---- Players and settings ---------------------------------------------------------------------------------------
var LEVELS = { easy: "Easy: the truck helps you, and says which key to press", normal: "Normal", hard: "Hard: faster, and more on the road" };
var DEFAULTS = { level: "easy", noRush: false, ride: false, skipWalk: false, speech: true, speakMenus: null, voicesOn: true, voiceKind: "piper", voices: {}, phoneVoices: {}, voiceRate: 1, rate: 1,
  sounds: true, volume: 85, ambience: true, ambVolume: 40, music: true, pictures: true, large: false, contrast: false };
function copy(x) { return JSON.parse(JSON.stringify(x)); }
function fillSettings(s) {
  s = s && typeof s === "object" ? s : {};
  for (var k in DEFAULTS) if (!(k in s) || (DEFAULTS[k] !== null && typeof s[k] !== typeof DEFAULTS[k])) s[k] = copy(DEFAULTS[k]);
  if (!LEVELS[s.level]) s.level = "easy";
  if (["piper", "reader", "system"].indexOf(s.voiceKind) < 0) s.voiceKind = "piper";
  T.ROLES.forEach(function (r) { if (!s.voices[r.id]) s.voices[r.id] = r.voice; });
  return s;
}
function newPlayer(name, pin) {
  var id = "p" + Date.now().toString(36) + Math.floor(rng() * 1e6).toString(36);
  return { id: id, name: name, pin: pin ? hash(id + pin) : 0, money: 20, earned: 0, stops: 0, shifts: { city: 0, rural: 0, town: 0 }, up: {}, paint: "red", badges: {}, met: {}, folk: {}, fixed: {}, riddles: {}, clues: 0, clockDone: "", supperDone: "",
    knocks: 0, perfect: 0, spots: 0, ear: 0, pos: {}, shift: null, taught: {}, seen: {}, made: Date.now() };
}
function fixPlayer(p) { var d = newPlayer(p.name || "Driver", ""); for (var k in d) if (!(k in p) || typeof p[k] !== typeof d[k]) p[k] = d[k]; return p; }
function newGame(store, plat) {
  store = store && typeof store === "object" ? store : {};
  store.settings = fillSettings(store.settings);
  store.players = store.players && typeof store.players === "object" ? store.players : {};
  for (var id in store.players) store.players[id] = fixPlayer(store.players[id]);
  plat = plat || {};
  if (store.settings.speakMenus === null) store.settings.speakMenus = !!plat.speakMenus;
  return { store: store, S: store.settings, plat: plat, P: null, page: { id: "signin" }, pv: 1, live: null, dirty: false, sent: {}, news: [] };
}
function dirty(G) { G.dirty = true; }
function rank(P) { var r = RANKS[0][1]; RANKS.forEach(function (x) { if (P.stops >= x[0]) r = x[1]; }); return r; }
function earn(G, n) { var P = G.P; P.money += n; P.earned += Math.max(0, n); if (P.shift) P.shift.money += n; dirty(G); return P.money >= 500 ? badge(G, "rich") : []; }
function later(e) { e.late = true; return e; }   // said after what the person at the door says
function badge(G, id) {
  if (G.P.badges[id]) return [];
  var b = by(T.BADGES, id); if (!b) return []; G.P.badges[id] = today(G); dirty(G);
  G.news.push("You earned a badge: " + b[1] + "."); return [snd("badge"), later(say("You earned a badge: " + b[1] + "!"))];
}
function news(G) { var n = G.news; G.news = []; return n; }
function hearts(P) { var n = 0; for (var k in P.folk) n += P.folk[k].h; return n; }
function folk(P, id) { return P.folk[id] || (P.folk[id] = { n: 0, h: 0, visits: 0, gift: false }); }
function routeOpen(P, r) { return hearts(P) >= r.hearts; }
function friends(P) { return KKC.PEOPLE.filter(function (p) { return P.folk[p.id] && P.folk[p.id].n >= p.talks.length; }).length; }
function fixedCount(P) { return KKR.JOBS.filter(function (j) { return P.fixed[j.id]; }).length; }
function solved(P) { return Object.keys(P.riddles).length; }

// ---- Pages --------------------------------------------------------------------------------------------------------
function go(G, id, extra) { G.page = Object.assign({ id: id }, extra || {}); G.pv++; G.live = null; return []; }
function B(label, act, key, main, desc) {   // the letter or number of a button is always said first
  if (key && key.length === 1 && label.toUpperCase().indexOf(key.toUpperCase() + ". ") !== 0) label = key.toUpperCase() + ". " + label;
  return { t: "button", label: label, act: act, key: key || null, main: !!main, desc: desc || null }; }
function X(s) { return { t: "text", text: s }; }
function locked(t) { return [snd("bad"), help(t)]; }
function start(G) {
  var cur = G.store.current && G.store.players[G.store.current];
  if (cur && !cur.pin) { G.P = cur; return home(G, "Welcome back, " + cur.name + "."); }
  return signin(G);
}
function signin(G, note) {
  G.P = null; go(G, "signin", { note: note || "" }); var n = Object.keys(G.store.players).length;
  return [{ hush: true }, { music: "theme" }, say((note ? note + " " : "") + "Welcome to Knock Knock Routes. " + (n ? "Who is driving today? Choose your name, or sign up as a new driver." : "Sign up as a new driver to begin."))];
}
function home(G, note) {
  var P = G.P; go(G, "home", { note: note || "", news: news(G) });
  return [{ hush: true }, say((note ? note + " " : "") + P.name + ", " + low(rank(P)) + ". You have " + money(P.money) + "." + (P.shift ? " Your shift is waiting for you." : " Choose a job."))];
}
function hello(G) {
  return [say("Hi, " + G.P.name + "! I am Dot, the dispatcher. You get one truck, and three jobs. Midnight Courier, in the city. Rural Route, out in the county. And Repair Runner, in Maplewood. Same wallet, same truck, so whatever you earn helps you everywhere.", "boss"),
    say("And I am Penny, your GPS. I tell you where to go. A chime in your left ear means left. A chime in your right ear means right.", "gps"), say("Start with whichever job you like. And always knock.", "boss")];
}
function view(G) { var v = view2(G); v.scene = scene(G, v); return v; }
function view2(G) {
  var p = G.page, P = G.P, items = [], ids = Object.keys(G.store.players);
  switch (p.id) {
    case "signin":
      ids.forEach(function (id) { var x = G.store.players[id]; items.push(B("Sign in as " + x.name + ", " + rank(x) + (x.pin ? ", with a PIN" : ""), "signin:" + id, null, !items.length)); });
      items.push(B("Sign up as a new driver", "newplayer", "n", !items.length));
      if (ids.length) items.push(B("Remove a driver", "removeplayers"));
      items.push(B("Settings", "settings", "s"), B("Help", "help", "h")); if (G.plat.canQuit) items.push(B("Quit", "quit", "q"));
      return { id: "signin", title: "Knock Knock Routes: sign in", lines: [p.note || "", "One truck, three jobs, and a lot of doors. Your progress is saved on this device under your name."].filter(Boolean), items: items };
    case "pin": { var x = G.store.players[p.who];
      return { id: "pin", title: "Sign in as " + x.name, lines: [p.note || "Type your PIN, then press Enter."], items: [{ t: "entry", id: "pin", label: "PIN", secret: true, submit: "pinok" }, B("Sign in", "pinok", null, true), B("Back", "signinpage")], back: "signinpage" }; }
    case "newplayer":
      return { id: "newplayer", title: "New driver", lines: [p.note || "What is your name? A PIN is not needed, but with one, nobody else can play as you."],
        items: [{ t: "entry", id: "name", label: "Your name", submit: "create" }, { t: "entry", id: "pin", label: "PIN (you may leave it empty)", secret: true, submit: "create" }, B("Get the keys to your truck", "create", null, true), B("Back", "signinpage")], back: "signinpage" };
    case "remove":
      ids.forEach(function (id) { items.push(B("Remove " + G.store.players[id].name, "askremove:" + id)); }); items.push(B("Back", "signinpage", null, true));
      return { id: "remove", title: "Remove a driver", lines: ["Everything that driver has done will be deleted."], items: items, back: "signinpage" };
    case "askremove": { var y = G.store.players[p.who];
      return { id: "askremove", title: "Remove " + y.name + "?", lines: ["This cannot be undone."].concat(p.note ? [p.note] : []), items: (y.pin ? [{ t: "entry", id: "pin", label: "PIN of " + y.name, secret: true, submit: "doremove" }] : []).concat([B("No, keep " + y.name, "removeplayers", null, true), B("Yes, remove " + y.name, "doremove")]), back: "removeplayers" }; }
    case "home": return homeView(G);
    case "job": return jobView(G);
    case "node": return nodeView(G);
    case "live": return liveView(G);
    case "garage": return garageView(G);
    case "paint": return { id: "paint", title: "Paint your truck", lines: ["It is free. Dot has a cousin."], items: T.PAINTS.map(function (c, i) { return B(c[1] + (P.paint === c[0] ? ", your color now" : ""), "dopaint:" + c[0], String(i + 1), !i); }).concat([B("Back", "garage", "b")]), back: "garage" };
    case "practice": return { id: "practice", title: "Practice", lines: ["Nothing counts here. No money, no bumps, no hurry."], items: [B("Learn the sounds", "sounds", "1", true), B("Drive in the city", "pdrive:city", "2"), B("Drive in the country", "pdrive:rural", "3"), B("Drive in Maplewood", "pdrive:town", "4"), B("Walk up to a door", "pwalk", "5"), B("Fix: match the tone", "pfix:match", "6"), B("Fix: repeat the pattern", "pfix:solder", "7"), B("Fix: clean by ear", "pfix:clean", "8"), B("Back", "home", "b")], back: "home" };
    case "sounds": return { id: "sounds", title: "Learn the sounds", lines: ["Press one to hear it."], items: KKS.GUIDE.map(function (g, i) { return B(g[1], "hear:" + i, null, !i); }).concat([B("Back", "practice", "b")]), back: "practice" };
    case "book": return bookView(G);
    case "badges": return { id: "badges", title: "Your badges", lines: [count(Object.keys(P.badges).length, "badge") + " of " + T.BADGES.length + "."], items: T.BADGES.map(function (b) { return X((P.badges[b[0]] ? "Earned: " : "Not yet: ") + b[1] + ". To earn it, " + b[2] + "."); }).concat([B("Back", "book", "b", true)]), back: "book" };
    case "folks": return { id: "folks", title: "The people of Willow County", lines: [count(hearts(P), "heart") + " in all."], items: KKC.ROUTES.reduce(function (l, r) { l.push(X(r.name + ": " + (routeOpen(P, r) ? r.about : "opens at " + count(r.hearts, "heart") + "."))); if (routeOpen(P, r)) KKC.PEOPLE.forEach(function (q) { if (q.route === r.id) { var f = P.folk[q.id]; l.push(X(q.name + ", who " + q.job + ". " + (!f ? "You have not met yet." : count(f.h, "heart") + ". " + (f.n >= q.talks.length ? "A good friend." : "You have talked about " + f.n + " of " + q.talks.length + " things.")))); } }); return l; }, []).concat([B("Back", "book", "b", true)]), back: "book" };
    case "mystery": return { id: "mystery", title: "The brass parcels", lines: [], items: (P.clues ? KKM.MYSTERY.slice(0, P.clues).filter(function (m) { return m.clue; }).map(function (m, i) { return X((i + 1) + ". " + m.clue); }) : [X("Nothing yet. They say that strange parcels turn up on the midnight shift.")]).concat(P.clockDone ? [X("Solved. The great clock on Clock Street strikes again, every night.")] : [], [B("Back", "book", "b", true)]), back: "book" };
    case "manual": return { id: "manual", title: "Repair handbook", lines: ["You have fixed " + fixedCount(P) + " of " + KKR.JOBS.length + " kinds of things."], items: KKR.HANDBOOK.map(X).concat(KKR.JOBS.filter(function (j) { return P.fixed[j.id]; }).map(function (j) { return X("From your notes. " + j.dev.charAt(0).toUpperCase() + j.dev.slice(1) + ": " + dot(low(j.faults[0])) + " " + j.why); }), [B("Back", "book", "b", true)]), back: "book" };
    case "settings": return settingsView(G);
    case "help": return { id: "help", title: "Help", lines: [], items: helpLines().map(X).concat([B("Back", P ? "home" : "signinpage", "b", true)]), back: P ? "home" : "signinpage" };
  }
  return { id: "none", title: NAME, lines: [], items: [B("Home", P ? "home" : "signinpage", null, true)] };
}
function homeView(G) {
  var P = G.P, p = G.page, sh = P.shift, lines = [p.note, P.name + ", " + low(rank(P)) + ". You have " + money(P.money) + ". " + count(P.stops, "stop") + " done, " + count(Object.keys(P.badges).length, "badge") + "."].concat(p.news || []).filter(Boolean);
  return { id: "home", title: "Home", lines: lines, items: (sh ? [B("Go on with your shift: " + JOBS[sh.job].name + ", stop " + (sh.i + 1) + " of " + sh.stops.length, "resume", "n", true)] : []).concat(ORDER.map(function (j, i) { return B(JOBS[j].name + ": " + JOBS[j].about, "job:" + j, String(i + 1), !sh && !i); }),
    [B("The garage: better parts for your truck, and paint", "garage", "4"), B("Practice, and learn the sounds", "practice", "5"), B("Your notebook: people, badges, clues and repairs", "book", "6"), B("Save now", "save", "v"), B("Settings", "settings", "s"), B("Help", "help", "h"), B("Sign out", "signout", "o")], G.plat.canQuit ? [B("Save and quit", "quit", "q")] : []) };
}
function jobView(G) {
  var P = G.P, j = G.page.job, l = [JOBS[j].about, count(P.shifts[j], "shift") + " done."];
  if (j === "city") l.push(P.clockDone ? "The mystery of the brass parcels is solved." : P.clues ? "The brass parcels: " + count(P.clues, "clue") + " so far." : "They say that strange parcels turn up at midnight.");
  if (j === "rural") { var nx = KKC.ROUTES.filter(function (r) { return !routeOpen(P, r); })[0]; l.push(count(hearts(P), "heart") + " from the townsfolk. " + (nx ? nx.name + " opens at " + nx.hearts + "." : "Every route is open.")); }
  if (j === "town") l.push("You have fixed " + fixedCount(P) + " of " + KKR.JOBS.length + " kinds of things. Your toolkit is level " + (P.up.tools || 0) + " of 3.");
  if (P.shift) l.push("You are in the middle of a shift: " + JOBS[P.shift.job].name + ". A new shift ends that one. You keep the money that you earned.");
  return { id: "job", title: JOBS[j].name, lines: l, items: [B("Start a shift, " + stopCount(P) + " stops", "shift:" + j, "n", true)].concat(j === "rural" ? [B("The people of Willow County", "folks", "f")] : j === "city" ? [B("What you know about the brass parcels", "mystery", "c")] : [B("Repair handbook", "manual", "r")], [B("Back", "home", "b")]), back: "home" };
}
function garageView(G) {
  var P = G.P;
  return { id: "garage", title: "The garage", lines: [G.page.note || "", "You have " + money(P.money) + ". Your truck is " + low(by(T.PAINTS, P.paint)[1]) + "."].filter(Boolean), items: T.SHOP.map(function (s, i) {
    var lv = P.up[s[0]] || 0, max = s[2].length; return B(s[1] + (max > 1 && lv ? ", level " + lv + " of " + max : "") + ": " + (lv >= max ? (max > 1 ? "the best there is" : "you have it") : money(s[2][lv]) + (max > 1 ? " for level " + (lv + 1) : "")) + ". " + s[3], "buy:" + s[0], i < 9 ? String(i + 1) : null, !i); }).concat([B("Paint your truck", "paint", "p"), B("Back", "home", "b")]), back: "home" };
}
function buy(G, id) {
  var P = G.P, s = by(T.SHOP, id), lv = P.up[id] || 0, ev;
  if (!s) return [];
  if (lv >= s[2].length) return locked("You already have the best one.");
  if (P.money < s[2][lv]) return locked("That costs " + money(s[2][lv]) + ". You need " + (s[2][lv] - P.money) + " more.");
  P.money -= s[2][lv]; P.up[id] = lv + 1; dirty(G); G.page.note = "You bought it: " + low(s[1]) + (s[2].length > 1 ? ", level " + (lv + 1) : "") + "."; G.pv++;
  ev = [{ hush: true }, snd("ratchet"), snd("cash"), help(G.page.note + " " + money(P.money) + " left.")];
  if (id === "horn") ev.push(snd("horn_music")); if (id === "radio") ev.push({ music: "radio" });
  return id === "tools" && lv + 1 === 3 ? ev.concat(badge(G, "tools")) : ev;
}
function bookView(G) {
  var P = G.P;
  return { id: "book", title: "Your notebook", lines: [P.name + ", " + low(rank(P)) + ". " + count(P.stops, "stop") + " done. " + money(P.earned) + " earned in all.", "Shifts: " + ORDER.map(function (j) { return JOBS[j].name + " " + P.shifts[j]; }).join(", ") + ".", count(P.knocks, "door") + " knocked on or rung. " + count(solved(P), "riddle") + " solved. " + count(P.perfect, "perfect stop") + "."],
    items: [B("Badges, " + Object.keys(P.badges).length + " of " + T.BADGES.length, "badges", "1", true), B("The people of Willow County", "folks", "2"), B("The brass parcels", "mystery", "3"), B("Repair handbook", "manual", "4")].concat(P.clockDone ? [B("Hear the great clock again", "strike", "5")] : [], P.supperDone ? [B("Remember the harvest supper", "supper", "6")] : [], [B("Back", "home", "b")]), back: "home" };
}

// ---- A shift ------------------------------------------------------------------------------------------------------------
function stopCount(P) { return 3 + (P.up.shelves || 0); }
function person(sh, st) {
  if (sh.job === "city") return st.p === "tower" ? { id: "tower", name: "The clock tower", role: "narrator", door: "", note: "The door of the tower is open." } : st.type === "name" ? { id: st.p, name: "The name on the slip: " + st.slip, role: st.role, door: "", note: "No name on the door. That is why you always ask." } : by(KKM.PEOPLE, st.p);
  if (sh.job === "rural") return by(KKC.PEOPLE, st.p);
  var q = KKR.PEOPLE[st.p]; return { id: "home" + st.p, name: q[0], role: q[1], door: "", note: "You can hear it through the door: " + by(KKR.JOBS, st.fix).cap + "." };
}
function nameOf(sh, st) { return st.type === "name" ? st.slip : person(sh, st).name; }
function homeOf(sh, st) { return V.house(sh.job, sh.job === "town" ? "home" + st.p : st.p, JOBS[sh.job].ids); }
function freshPick(G, key, list) {   // something not used lately: every one comes up before any comes twice
  var P = G.P, seen = P.seen[key] || (P.seen[key] = []), l = list.filter(function (x) { return seen.indexOf(x) < 0; });
  if (!l.length) { seen.length = 0; l = list; }
  var x = rng.pick(l); seen.push(x); return x;
}
function index(l) { return l.map(function (_, i) { return i; }); }
function makeStops(G, job) {
  var P = G.P, n = stopCount(P), out = [], used = [];
  if (job === "city") {
    var kinds = rng.shuffle(["chat", "spot", "riddle", "chat", "name"]).slice(0, n - 1); if (kinds.indexOf("chat") < 0) kinds[0] = "chat";
    var story = P.clues < KKM.MYSTERY.length && (P.shifts.city > 0 || P.clues > 0); if (story) used.push(KKM.MYSTERY[P.clues].to); else kinds.push("chat");
    kinds.forEach(function (k) {
      if (k === "name") { var ni = freshPick(G, "name", index(KKM.NAMES)), nm = KKM.NAMES[ni], same = rng() < 0.5; out.push({ type: "name", p: "name" + ni, slip: nm[0], says: same ? nm[0] : nm[1], role: rng.pick(["m1", "w1", "m2", "w2"]), item: rng.pick(["a small box, and it is heavy", "a flat envelope", "a parcel wrapped in brown paper"]) }); return; }
      var who; for (var t = 0; t < 40; t++) { who = k === "riddle" && t < 3 ? rng.pick(["finch", "vic"]) : freshPick(G, "people", KKM.PEOPLE.map(function (q) { return q.id; })); if (used.indexOf(who) < 0) break; }
      if (used.indexOf(who) >= 0) who = KKM.PEOPLE.map(function (q) { return q.id; }).filter(function (q) { return used.indexOf(q) < 0; })[0];
      used.push(who); var q = by(KKM.PEOPLE, who), s = { type: k, p: who, item: q.item };
      if (k === "chat") s.n = freshPick(G, "chat" + who, index(q.chats)); if (k === "spot") s.n = freshPick(G, "spot", index(KKM.SPOTS)); if (k === "riddle") s.n = freshPick(G, "riddle", index(KKM.RIDDLES));
      out.push(s);
    });
    if (story) out.push({ type: "mystery", p: KKM.MYSTERY[P.clues].to, n: P.clues, item: "a brass-bound parcel, with no sender" });
  } else if (job === "rural") {
    var open = KKC.PEOPLE.filter(function (q) { return routeOpen(P, by(KKC.ROUTES, q.route)); });
    open = rng.shuffle(open).sort(function (a, b) { return Math.min(4, folk(P, a.id).n) + folk(P, a.id).visits * 0.4 - Math.min(4, folk(P, b.id).n) - folk(P, b.id).visits * 0.4; });
    rng.shuffle(open.slice(0, n)).forEach(function (q, i) { var big = i === 1; out.push({ p: q.id, type: big ? "big" : "mail", n: big ? freshPick(G, "big", index(KKC.BIG)) : freshPick(G, "item", index(KKC.ITEMS)), box: freshPick(G, "box", index(KKC.BOX)) }); });
    out.forEach(function (s) { s.item = s.type === "big" ? KKC.BIG[s.n][0] : KKC.ITEMS[s.n]; });
  } else {
    var can = rng.shuffle(KKR.JOBS.filter(function (j) { return j.tool <= (P.up.tools || 0); })).sort(function (a, b) { return (P.fixed[a.id] || 0) - (P.fixed[b.id] || 0); });
    var pp = rng.shuffle(index(KKR.PEOPLE)); can.slice(0, n).forEach(function (j, i) { out.push({ p: pp[i], type: "fix", fix: j.id, item: j.dev, tests: {}, wrong: 0, order: rng.shuffle([0, 1, 2, 3]) }); });
  }
  return out;
}
function startShift(G, job) {
  var P = G.P, w = P.shifts[job] ? rng.pick(T.SKY[job]) : "clear";
  P.shift = { job: job, weather: w, stops: makeStops(G, job), i: 0, stage: "drive", money: 0, tips: 0, bumps: 0, late: 0, pos: V.depot(job), node: null, log: [] }; dirty(G);
  var sh = P.shift, who = { city: "It is midnight in Lantern City, and I have ", rural: "Good morning from Willow County! In the mail bag: ", town: "Maplewood is broken again. On your list: " }[job];
  return node(G, { title: JOBS[job].name + ": today's list", text: [["boss", who + count(sh.stops.length, "stop") + ". " + sh.stops.map(function (s) { return s.item.charAt(0).toUpperCase() + s.item.slice(1) + ", for " + nameOf(sh, s); }).join(". ") + "."], ["narrator", T.WEATHER[w].text[job]]], opts: [["Get in the truck", "drive"]], amb: true, leave: true }, [{ hush: true }].concat(P.up.radio ? [{ music: "radio" }] : []));
}
// A node is one moment on foot: what is said, and what you can do. It is saved, so that you can stop anywhere.
function node(G, n, before) {
  var P = G.P; if (!n.text) n.text = []; P.shift.node = n; P.shift.stage = "node"; dirty(G); go(G, "node");
  before = before || []; G.page.news = news(G);
  return before.filter(function (e) { return !e.late; }).concat(sayNode(n), n.snd ? [{ after: n.snd }] : [], before.filter(function (e) { return e.late; }));
}
function sayNode(n) { return n.text.map(function (t) { return say(t[1], t[0]); }); }
function speaker(G, r) { var sh = G.P.shift, st = sh && sh.stops[sh.i]; if (r === "narrator") return ""; if (r === "boss") return "Dot: "; if (r === "gps") return "Penny: "; if (!st) return ""; var q = person(sh, st); return (st.type === "name" ? "At the door" : q.name) + ": "; }
function nodeView(G) {
  var n = G.P.shift && G.P.shift.node, items = [], k = 0; if (!n) return { id: "none", title: NAME, lines: [], items: [B("Home", "home", null, true)] };
  n.text.forEach(function (t) { items.push(X((n.cast ? "" : speaker(G, t[0])) + t[1])); });
  if (n.cap) items.push(X("The sound: " + n.cap + "."));
  (G.page.news || []).forEach(function (t) { items.push(X(t)); });
  n.opts.forEach(function (o, i) { var key = o[2] || (n.opts.length === 1 ? "n" : String(++k)); items.push(B(o[0], "do:" + o[1], key, !i, !i && !G.S.voicesOn && n.text.length ? n.text[n.text.length - 1][1] : null)); });
  if (n.text.length) items.push(B("Say it again", "again", "r"));
  items.push(B("Take a break. Your place is kept", "home", "b"));
  return { id: "node" + G.pv, title: n.title, lines: [], items: items, back: "home" };
}
var TEACH = {
  drive: "I am Penny, and this is how we drive. Up arrow goes faster, Down arrow goes slower, and Space stops. When I chime on the left, press Left. When I chime on the right, press Right. When something is in the road, steer away from it, or brake. S tells you where we are. When you hear the house ringing next to you, press Space to stop. Ready? Press Up.",
  walk: "Follow the wind chimes to the door. When you hear them on the left, press Left. On the right, press Right. In the middle, press Up. Then climb the porch steps with Up."
};
function live(G, L, ctx) { go(G, "live"); G.live = L; L.ctx = ctx; return []; }
function startDrive(G) {
  var P = G.P, S = G.S, sh = P.shift, st = sh.stops[sh.i], h = homeOf(sh, st), first = !P.taught.drive; sh.stage = "drive"; sh.node = null; dirty(G);
  live(G, V.drive({ map: sh.job, pos: sh.pos, house: h, name: nameOf(sh, st), weather: sh.weather, level: S.level, noRush: S.noRush, ride: S.ride, up: P.up }), "shift");
  P.taught.drive = 1;
  return [{ hush: true }, { music: null }, snd("truckdoor"), say("Next stop: " + nameOf(sh, st) + ", " + V.address(sh.job, h) + "." + (first ? "" : S.ride ? " I will drive." : " Press Up to go."), "gps")].concat(first && !S.ride ? [say(TEACH.drive, "gps")] : []);
}
function startWalk(G) {
  var P = G.P, sh = P.shift, st = sh.stops[sh.i], first = !P.taught.walk; sh.stage = "walk"; dirty(G);
  if (G.S.skipWalk) return porch(G, [{ hush: true }, snd("truckdoor"), snd("step_wood")]);
  live(G, V.walk({ map: sh.job, id: st.p }), "shift"); P.taught.walk = 1;
  return [{ hush: true }, snd("truckdoor"), say(first ? TEACH.walk : nameOf(sh, st) + ", number " + homeOf(sh, st).num + ". Follow the chimes to the door.")];
}
function parked(G, r) {   // what the drive was like
  var P = G.P, sh = P.shift, st = sh.stops[sh.i], ev = [], t = []; sh.pos = r.pos; st.dmg = r.dmg; st.late = r.late; sh.bumps += r.bumps;
  if (r.fine) { P.money = Math.max(0, P.money - r.fine); sh.money -= r.fine; }
  if (r.perfect) { P.perfect++; t.push("Right at the door."); if (P.perfect >= 10) ev = ev.concat(badge(G, "park")); }
  if (sh.job === "city" && r.late) { sh.late++; }
  dirty(G); var w = startWalk(G); if (t.length) w.splice(2, 0, { status: t.join(" ") }); return w.concat(ev);
}
function porch(G, before) {
  var P = G.P, sh = P.shift, st = sh.stops[sh.i], q = person(sh, st), opts = [];
  if (st.p === "tower") return finale(G, before);
  if (st.type === "big" && !st.carried) {
    var b = KKC.BIG[st.n], o = rng.shuffle([1, 2, 3]);
    return node(G, { title: "At the truck: " + b[0], text: [["narrator", "The big one today is " + b[0] + ". How do you bring it to the door?"]], opts: o.map(function (i) { return [b[i], "carry:" + i]; }) }, before);
  }
  opts.push(["Knock", "knock", "k"], ["Ring the doorbell", "bell", "d"]);
  if (sh.job === "rural" && !st.boxed) opts.push(["Check the mailbox", "box", "m"]);
  if (st.type === "mystery" && !st.heard) opts.push(["Listen to the parcel", "parcel", "p"]);
  if (!st.ear && st.type !== "fix") opts.push(["Listen at the door", "listen", "l"]);
  return node(G, { title: "On the porch: " + q.name, text: [["narrator", q.note]], opts: opts }, before);
}
function base(G, st) { var sh = G.P.shift; return sh.job === "city" ? (st.type === "mystery" ? 14 : 9) : sh.job === "rural" ? (st.type === "big" ? 12 : 8) : by(KKR.JOBS, st.fix).pay; }
function condition(G, st) {   // [words, dollars]
  var sh = G.P.shift, bag = G.P.up.bag, l = [], n = 0;
  if (sh.job !== "town") { if (st.dmg <= 5) { n += 2; } else if (st.dmg > 35) { n -= 2; l.push("A little dented."); } }
  if (sh.job === "city" && !G.S.noRush) { if (st.late) { n -= bag ? 1 : 3; l.push("And later than I said."); } else n += 2; }
  return [l.join(" "), n];
}
function opened(G, how) {
  var P = G.P, sh = P.shift, st = sh.stops[sh.i], q = person(sh, st), ev = [{ hush: true }], text = [], wrong = q.door && q.door !== how;
  P.knocks++; if (P.knocks >= 50) ev = ev.concat(badge(G, "fifty"));
  ev.push({ after: how === "bell" ? "doorbell" : q.door === "knock" ? "knock_soft" : "knock" }); st.tip = (st.tip || 0) + (q.door ? (wrong ? -1 : 2) : 0);
  if (wrong && q.oopsSnd) ev.push({ after: q.oopsSnd });
  if (wrong && q.oops) text.push([q.role, q.oops]);
  ev.push({ after: "answer" });
  if (sh.job === "city") return cityDoor(G, st, q, text, ev);
  if (sh.job === "rural") return ruralDoor(G, st, q, text, ev);
  return repairDoor(G, st, q, text, ev);
}
function choices(l) { return rng.shuffle(l); }
function cityDoor(G, st, q, text, ev) {
  var P = G.P, first = !P.met[q.id]; P.met[q.id] = (P.met[q.id] || 0) + 1;
  var hi = first ? "Oh, " + q.item + "! You found me." : rng.pick(["You again! Good to hear you.", "Ah, my favorite footsteps.", "Right on my doorstep, as always."]);
  if (st.type === "name") { text.push([q.role, "Yes? Oh, a parcel! That is for me. The name is " + st.says + "."]); return node(G, { title: "The slip says: " + st.slip, text: text, opts: [["Hand it over", "give"], ["Say no. The slip has another name on it", "keep"]] }, ev); }
  if (st.type === "mystery") { text.push([q.role, KKM.MYSTERY[st.n].told]); return node(G, { title: q.name + " opens the parcel", text: text, snd: KKM.MYSTERY[st.n].snd, opts: [["Write it in your notebook", "clue"]] }, ev); }
  if (st.type === "spot") { var s = KKM.SPOTS[st.n]; text.push([q.role, s[0]]); return node(G, { title: "Where does it go?", text: text, opts: choices([1, 2, 3]).map(function (i) { return [s[i], "spot:" + i]; }) }, ev); }
  if (st.type === "riddle") { var r = KKM.RIDDLES[st.n]; text.push([q.role, hi + " Before I sign, a riddle, for double the tip. " + r[0]]); return node(G, { title: q.name + " has a riddle", text: text, opts: choices([1, 2, 3]).map(function (i) { return [r[i], "riddle:" + i]; }) }, ev); }
  var c = q.chats[st.n]; text.push([q.role, hi + " " + c[0]]);
  return node(G, { title: q.name + " wants to chat", text: text, opts: choices([1, 2, 3]).map(function (i) { return [c[i][0], "chat:" + i]; }) }, ev);
}
function ruralDoor(G, st, q, text, ev) {
  var f = folk(G.P, q.id); f.visits++; dirty(G);
  if (f.n >= q.talks.length) { text.push([q.role, rng.pick(["There you are! I heard the truck, and put the kettle on.", "Come in, come in. You don't have to knock anymore. But I like it that you do.", "You are my favorite part of the day. Don't tell the dog."])]); f.h++; return finish(G, text, 4, ev); }
  var t = q.talks[f.n]; text.push([q.role, t[0]]);
  return node(G, { title: q.name + ", who " + q.job, text: text, opts: choices([1, 2, 3]).map(function (i) { return [t[i][0], "talk:" + i]; }) }, ev);
}
function repairDoor(G, st, q, text, ev) { var j = by(KKR.JOBS, st.fix); text.push([q.role, rng.pick(["Thank goodness, you are here. It is ", "Come in, come in! It is ", "Oh, good, somebody with tools. It is "]) + j.dev + ". " + j.say]); return bench(G, st, text, ev.concat([]), true); }
function bench(G, st, text, ev, hear) {
  var j = by(KKR.JOBS, st.fix), opts = [["Listen to it", "hear", "1"]];
  j.tests.forEach(function (t, i) { opts.push([t[0] + (st.tests[i] ? ", done" : ""), "test:" + i, String(i + 2)]); });
  opts.push([st.off ? "It is unplugged. Plug it in again" : "Unplug it", "plug", "u"], ["Look in the handbook: beep codes", "codes", "h"], ["I know what is wrong", "guess", "k"]);
  return node(G, { title: "On your workbench: " + j.dev, text: text, snd: hear && !st.off ? j.snd : "", cap: G.S.sounds ? "" : j.cap, opts: opts }, ev);
}
// The end of a stop: the money, and what is next.
function finish(G, text, tip, ev, pay) {
  var P = G.P, sh = P.shift, st = sh.stops[sh.i], c = condition(G, st), q = person(sh, st), total;
  tip = Math.max(0, tip + (st.tip || 0) + c[1]); total = (pay === undefined ? base(G, st) : pay) + tip;
  if (c[0] && st.type !== "mystery") text.push([q.role, c[0]]);
  P.stops++; sh.tips += tip; ev = (ev || []).concat(earn(G, total), [snd("cash")], badge(G, "first"));
  sh.log.push(nameOf(sh, st) + ": " + money(total)); sh.i++; var last = sh.i >= sh.stops.length;
  text.push(["narrator", money(total) + (tip ? ", with " + money(tip) + " as a tip" : "") + "." + (last ? " That was the last stop." : " Next: " + nameOf(sh, sh.stops[sh.i]) + ".")]);
  sh.i--; var e = node(G, { title: "Done: " + q.name, text: text, opts: [[last ? "Finish the shift" : "Back to the truck", "next"]] }, ev); return e;
}
function nextStop(G) {
  var P = G.P, sh = P.shift; sh.i++; dirty(G);
  if (sh.i < sh.stops.length) return startDrive(G).concat(P.up.radio ? [{ music: "radio" }] : []);
  return endShift(G);
}
function endShift(G) {
  var P = G.P, sh = P.shift, job = sh.job, ev = [], was = rank(P), text; P.shifts[job]++; P.shift = null;
  ev = ev.concat(badge(G, "shift")); if (ORDER.every(function (j) { return P.shifts[j]; })) ev = ev.concat(badge(G, "three"));
  if (!sh.bumps && !G.S.ride) ev = ev.concat(badge(G, "smooth")); if (job === "city" && !sh.late && !G.S.noRush) ev = ev.concat(badge(G, "ontime")); if (sh.weather === "rain" || sh.weather === "snow") ev = ev.concat(badge(G, "storm"));
  text = JOBS[job].name + ", shift done. You earned " + money(Math.max(0, sh.money)) + ", and " + money(sh.tips) + " of that was tips. " + (sh.bumps ? count(sh.bumps, "bump") + " on the road." : "Not one bump.");
  if (job === "city" && sh.late) text += " " + count(sh.late, "delivery came late", "deliveries came late") + ".";
  dirty(G); go(G, "home", { note: text, news: news(G) });
  var out = [{ hush: true }, snd("fanfare"), say(text + " " + rng.pick(["Go home, put your feet up.", "I knew that I hired the right person.", "The truck and I are proud of you."]), "boss")].concat(ev);
  if (job === "rural" && !P.supperDone && friends(P) >= KKC.PEOPLE.length) return out.slice(0, 2).concat(supper(G), ev);
  return out;
}
function story(G, title, l, then, ev) { P0(G); G.P.shift.node = null; return node(G, { title: title, text: l, cast: true, opts: [[then[0], then[1]]] }, ev); }
function P0(G) { if (!G.P.shift) G.P.shift = { job: "rural", weather: "clear", stops: [{ p: "walt", type: "mail", item: "a letter" }], i: 0, stage: "node", money: 0, tips: 0, bumps: 0, late: 0, pos: V.depot("rural"), node: null, log: [] }; }
function supper(G) {
  var P = G.P, ev = [], again = !!P.supperDone, keep = P.shift; if (!again) { P.supperDone = today(G); ev = badge(G, "supper"); P.money += 100; P.earned += 100; G.news.push("The county collected 100 dollars for you."); }
  if (keep) { go(G, "home", { note: KKC.SUPPER.map(function (x) { return x[1]; }).join(" "), news: news(G) }); return [{ hush: true }, { music: "hymn" }].concat(sayNode({ text: KKC.SUPPER })); }
  return story(G, "The harvest supper", KKC.SUPPER.map(function (x) { return x.slice(); }), ["Stay a little longer, then drive home", "storyend"], [{ music: "hymn" }].concat(ev));
}
function finale(G, before) {
  var m = KKM.MYSTERY[KKM.MYSTERY.length - 1];
  return node(G, { title: "The great clock on Clock Street", text: [["narrator", m.listen]].concat(KKM.FINALE.slice(0, -1).map(function (x) { return x.slice(); })), cast: true, opts: [["Let go of the pendulum", "pendulum"]] }, (before || []).concat([{ music: "theme_night" }]));
}

// ---- What you do at the door ------------------------------------------------------------------------------------------------
function doIt(G, tok) {
  var P = G.P, sh = P.shift, st = sh && sh.stops[sh.i]; if (!st || G.page.id !== "node") return [];
  if (!sh.node || !sh.node.opts.some(function (o) { return o[1] === tok; })) return [];
  var i = tok.indexOf(":"), cmd = i < 0 ? tok : tok.slice(0, i), arg = i < 0 ? 0 : +tok.slice(i + 1), q = person(sh, st), H = { hush: true }, j, c;
  switch (cmd) {
    case "drive": return startDrive(G);
    case "next": return nextStop(G);
    case "storyend": P.shift = null; return home(G);
    case "knock": case "bell": return opened(G, cmd);
    case "listen": st.ear = 1; return node(G, Object.assign(copy(sh.node), { text: [["narrator", rng.pick(KKM.LISTENS)]], opts: sh.node.opts.filter(function (o) { return o[1] !== "listen"; }) }), [H]);
    case "parcel": st.heard = 1; j = KKM.MYSTERY[st.n]; return node(G, Object.assign(copy(sh.node), { text: [["narrator", j.listen]], snd: j.snd, opts: sh.node.opts.filter(function (o) { return o[1] !== "parcel"; }) }), [H]);
    case "box": { st.boxed = 1; var b = KKC.BOX[st.box], ev = b[2] ? earn(G, b[2]) : []; return node(G, Object.assign(copy(sh.node), { text: [["narrator", b[0] + (b[2] ? " " + money(b[2]) + "." : "")]], opts: sh.node.opts.filter(function (o) { return o[1] !== "box"; }) }), [H, snd("clunk", -0.4, 0.4)].concat(b[1] ? [snd(b[1])] : [], ev)); }
    case "carry": st.carried = 1; if (arg === 1) { st.tip = (st.tip || 0) + 3; return porch(G, [H, snd("step_wood"), snd("good"), say("That works. Not a scratch.")]); } st.dmg = (st.dmg || 0) + 40; return porch(G, [H, snd("crash", 0, 0.7), say("That did not go well. It gets there, but it has seen better days.")]);
    case "chat": c = q.chats[st.n][arg]; return finish(G, [[q.role, c[1]]], c[2], [H]);
    case "spot": if (arg === 1) { P.spots++; return finish(G, [["narrator", "Exactly there."], [q.role, "Perfect! You really listened. Thank you."]], 5, [H, snd("good")].concat(P.spots >= 10 ? badge(G, "memory") : [])); } return finish(G, [["narrator", "Hm. That was not quite it. It was: " + dot(low(KKM.SPOTS[st.n][1]))], [q.role, "Oh. Well, I will find it. Eventually."]], 0, [H, snd("bad", 0, 0.6)]);
    case "riddle": { var r = KKM.RIDDLES[st.n]; if (arg === 1) { P.riddles[st.n] = 1; var n = solved(P); return finish(G, [[q.role, r[1] + "! Yes! Nobody ever gets that one. Double the tip, as I promised."]], 8, [H, snd("good")].concat(n >= 5 ? badge(G, "riddle5") : [], n >= 20 ? badge(G, "riddle20") : [])); } return finish(G, [[q.role, "Ha! No. The answer is: " + dot(low(r[1])) + " Think about it on the way."]], 1, [H, snd("bad", 0, 0.6)]); }
    case "give": if (st.says === st.slip) return finish(G, [[q.role, "Wonderful. I have been waiting for this all week."]], 4, [H, snd("good")]); return finish(G, [["narrator", "Then it hits you. The slip says " + st.slip + ", and that was " + st.says + ". Dot has to sort it out, and she is not happy."]], -9, [H, snd("bad", 0, 0.6)], 4);
    case "keep": if (st.says !== st.slip) return finish(G, [[q.role, "Oh! You are right. " + st.slip + " lives one floor up. Good thing that you looked!"], ["narrator", "One floor up, the right person signs for it."]], 7, [H, snd("good")]); return finish(G, [[q.role, st.says + ". That is what I said. And that is what it says on your slip!"], ["narrator", "So it does. You hand it over, and say sorry."]], 0, [H, snd("bad", 0, 0.6)]);
    case "clue": P.clues = Math.max(P.clues, st.n + 1); dirty(G); return finish(G, [["narrator", KKM.MYSTERY[st.n].clue]], 3, [H, snd("page")]);
    case "pendulum": { P.clues = KKM.MYSTERY.length; P.clockDone = today(G); var e = badge(G, "clock"); return finish(G, [KKM.FINALE[KKM.FINALE.length - 1].slice()], 0, [H, { music: "midnight" }].concat(e), 100); }
    case "talk": { var f = folk(P, q.id), t = q.talks[f.n], good = arg === 1, evs = [H]; f.h += good ? 2 : 1; if (good) f.n++;
      var text = [[q.role, t[arg][1]]], done = f.n >= q.talks.length, was = hearts(P) - (good ? 2 : 1);
      if (good) evs.push(snd("good", 0, 0.7));
      if (done && !f.gift) { f.gift = true; text.push(["narrator", q.name + (/ and /.test(q.name) ? " give" : " gives") + " you " + q.gift + ". You are good friends now."]); evs = evs.concat(badge(G, "friend")); }
      else text.push(["narrator", good ? "You can feel that this meant something. Two hearts." : "One heart. Maybe next time, you will find better words."]);
      KKC.ROUTES.forEach(function (rt) { if (rt.hearts > was && rt.hearts <= hearts(P)) { G.news.push("A new road is open to you: " + low(rt.name) + "! " + rt.about); evs.push(later(say("A new road is open to you: " + low(rt.name) + "!", "boss"))); if (rt.id === "ridge") evs = evs.concat(badge(G, "routes")); } });
      dirty(G); return finish(G, text, good ? 3 : 1, evs); }
    // Repairs
    case "hear": j = by(KKR.JOBS, st.fix); if (st.off) return bench(G, st, [["narrator", "It is unplugged, so it is very quiet."]], [H]); return node(G, Object.assign(copy(sh.node), { text: [["narrator", "You put your ear to it."]], snd: j.snd, cap: G.S.sounds ? "" : j.cap }), [H]);
    case "test": { j = by(KKR.JOBS, st.fix); var ts = j.tests[arg]; st.tests[arg] = 1; bench(G, st, [["narrator", ts[1]]], []); sh.node.snd = ts[2]; return [H, snd("click")].concat(sayNode(sh.node), ts[2] ? [{ after: ts[2] }] : []); }
    case "plug": st.off = !st.off; return bench(G, st, [["narrator", st.off ? "Unplugged. Now it is safe to work on it." : "Plugged in again."]], [H, snd("unplug")]);
    case "codes": return bench(G, st, [["narrator", KKR.HANDBOOK.join(" ")]], [H, snd("page")]);
    case "guess": j = by(KKR.JOBS, st.fix); return node(G, { title: "What is wrong with it?", text: [["narrator", "So, what is it?"]], opts: st.order.map(function (x) { return [j.faults[x], "fault:" + x]; }).concat([["Test some more", "bench", "t"]]) }, [H]);
    case "bench": return bench(G, st, [["narrator", "Back to the workbench."]], [H]);
    case "fault": { j = by(KKR.JOBS, st.fix);
      if (arg !== 0) { st.wrong++; P.ear = 0; st.order = st.order.filter(function (x) { return x !== arg; }); dirty(G); return node(G, { title: "What is wrong with it?", text: [["narrator", "You try that, and it still sounds the same. That was not it."]], opts: st.order.map(function (x) { return [j.faults[x], "fault:" + x]; }).concat([["Test some more", "bench", "t"]]) }, [H, snd("bad")]); }
      var ee = [H, snd("good")]; if (!st.wrong) { P.ear++; if (P.ear >= 5) ee = ee.concat(badge(G, "ear")); }
      var tx = [["narrator", "That is it! " + j.why]]; if (!st.off) { st.zap = 1; tx.push(["narrator", "And you reach in, and it was still plugged in! It tingles all the way to your hat. Always unplug it first."]); ee.push(snd("zap")); st.off = true; } else st.tip = (st.tip || 0) + 2;
      return node(G, { title: "Fix it", text: tx, opts: [["Get to work", "work"]] }, ee); }
    case "work": j = by(KKR.JOBS, st.fix); sh.stage = "fix"; live(G, V.fix({ mode: j.fix, level: G.S.level, noRush: G.S.noRush }), "shift"); return [H, say(V.FIXHELP[j.fix])];
  }
  return [];
}
function fixedIt(G, r) {
  var P = G.P, sh = P.shift, st = sh.stops[sh.i], j = by(KKR.JOBS, st.fix), q = person(sh, st), pay = Math.max(8, Math.round(j.pay * (0.7 + 0.3 * r.score)) - st.wrong * Math.round(j.pay * 0.12)), ev = [{ hush: true }, snd("works")];
  P.fixed[j.id] = (P.fixed[j.id] || 0) + 1; var n = fixedCount(P); if (n >= 5) ev = ev.concat(badge(G, "fix5")); if (n >= KKR.JOBS.length) ev = ev.concat(badge(G, "fixall"));
  return finish(G, [[q.role, rng.pick(KKR.THANKS)]], r.score >= 0.99 ? 5 : 2, ev, pay);
}

// ---- The live parts ---------------------------------------------------------------------------------------------------------------
function tick(G, dt, busy) { var L = G.live; if (!L) return []; var ev = V.tick(L, dt, busy); return L.over ? ev.concat(over(G, L)) : ev; }
function over(G, L) {
  var P = G.P; G.live = null;
  if (L.ctx !== "shift") { go(G, "practice"); return [{ hush: true }, snd("good"), help(L.kind === "drive" ? "You made it! " + (L.over.bumps ? count(L.over.bumps, "bump") + "." : "Not one bump.") : L.kind === "walk" ? "You are at the door." : "Done. " + Math.round(L.over.score * 100) + " percent.")]; }
  if (L.kind === "drive") return parked(G, L.over);
  if (L.kind === "walk") return porch(G, [{ hush: true }]);
  return fixedIt(G, L.over);
}
function liveKey(G, k) {
  var L = G.live, ev;
  if (k === "escape") {
    if (L.ctx !== "shift") { go(G, "practice"); return [{ hush: true }]; }
    var P = G.P; if (L.kind === "drive" && L.moving) { P.shift.pos = { x: L.x, y: L.y, h: L.h, s: Math.max(0, L.s) }; }
    dirty(G); return home(G, "You take a break. Your place is kept.");
  }
  if (L.kind === "walk" && ["up", "left", "right"].indexOf(k) >= 0 && !L.quiet) { L.quiet = true; ev = V.key(L, k); ev.unshift({ hush: true }); }
  else if (L.kind === "fix" && (k === "r" || k === "s") && L.phase !== "intro") ev = V.key(L, k).concat([{ hush: true }]); else if (L.kind === "fix" && (k === "r" || k === "s")) ev = [{ hush: true }, say(V.FIXHELP[L.mode])];
  else ev = V.key(L, k);
  return L.over ? ev.concat(over(G, L)) : ev;
}
function liveView(G) {
  var L = G.live, items = [], K = function (k, label, main) { items.push(B(label, "k:" + k, null, main)); }, title;
  if (!L) return { id: "none", title: NAME, lines: [], items: [B("Home", "home", null, true)] };
  if (L.kind === "drive") { title = "Driving to " + L.name + ", " + V.address(L.map, L.house); K("up", "Faster (Up)", true); K("down", "Slower, or back up (Down)"); K("left", "Left"); K("right", "Right"); K("space", "Stop (Space)"); K("r", "R: which way?"); K("s", "S: where am I?"); K("h", "H: horn"); }
  if (L.kind === "walk") { title = "Walking to the door"; K("left", "Left"); K("up", "Straight on, or up a step (Up)", true); K("right", "Right"); K("r", "R: where are the chimes?"); }
  if (L.kind === "fix") { title = { match: "Match the tone", solder: "Repeat the pattern", clean: "Clean by ear" }[L.mode]; if (L.mode === "match") { K("left", "Lower (Left)"); K("right", "Higher (Right)"); K("space", "That is it (Space)", true); } else { K("left", "Left", true); if (L.mode === "solder") K("down", "Down"); K("up", L.mode === "clean" ? "Middle (Up)" : "Up"); K("right", "Right"); } K("r", "R: hear it again"); }
  K("escape", "Take a break (Escape)");
  return { id: "live" + L.kind + (L.mode || ""), title: title, lines: [], items: items, live: true, back: "home" };
}
function practiceDrive(G, map) {
  var S = G.S, ids = JOBS[map].ids, id = rng.pick(ids), p0 = V.depot(map); live(G, V.drive({ map: map, pos: p0, house: V.house(map, id, ids), name: "a practice house", weather: "clear", level: S.level, noRush: true, ride: S.ride, up: G.P.up }), "practice");
  return [{ hush: true }, say(TEACH.drive, "gps")];
}
function resume(G) {
  var P = G.P, sh = P.shift; if (!sh) return home(G);
  if (sh.stage === "node" && sh.node) { go(G, "node"); return [{ hush: true }].concat(sayNode(sh.node), sh.node.snd ? [{ after: sh.node.snd }] : []); }
  if (sh.stage === "walk") return startWalk(G);
  if (sh.stage === "fix") { var j = by(KKR.JOBS, sh.stops[sh.i].fix); live(G, V.fix({ mode: j.fix, level: G.S.level, noRush: G.S.noRush }), "shift"); return [{ hush: true }, say(V.FIXHELP[j.fix])]; }
  return startDrive(G);
}

// ---- Help and settings ------------------------------------------------------------------------------------------------------------------
function helpLines() {
  return ["Knock Knock Routes is a game about driving, knocking, and the people behind the doors. You can play all of it by ear.",
    "Tab and Shift+Tab move between the buttons. Enter or Space presses one. Most buttons also have a letter or a number, which is said first. Escape goes back.", "On a phone, swipe and double tap with TalkBack, or just touch.",
    "Three jobs share one truck and one wallet. Midnight Courier: food, packages, riddles, and a mystery that grows with every shift. Rural Route: bring the mail, make friends, and open new roads. Repair Runner: listen to what is broken, find the fault, and fix it.",
    "Driving: Up is faster, Down is slower, Space stops. Left and Right switch on your turn signal, and the truck turns at the next corner. Slow down to 25 miles an hour for a turn.",
    "Penny, your GPS, chimes in the ear on the side where you turn. R says it again. S says where you are. H is the horn, and it scares animals off the road.",
    "When something is in the road, steer away from the side where you hear it. If it is right in front of you, brake, with Down or Space. At a red light, stop, and wait for the quick high beeps.",
    "The house rings next to you, on its own side, and faster as you come near. When you hear the double ring, press Space. If you passed it, stop, and back up with Down.",
    "Walking: follow the wind chimes with Left, Right and Up. Then one Up for every porch step. On the porch, read the note first. Some people want you to knock, and some want you to ring.",
    "Too fast? In Settings, choose Easy, or turn on No rush. You can also let the truck drive itself, or skip the walk to the door.",
    "Your progress saves by itself after every step, also in the middle of a shift. Everything stays on this device. Nothing is sent anywhere.",
    "F1 is help. F2 turns the app voice on and off. F3 turns sounds on and off. F4 turns background sounds on and off.",
    "Repairs in this game are only a game. Real electricity is dangerous. Ask somebody who knows how before you open a real machine.",
    "Knock Knock Routes " + VERSION + ". Copyright (C) 2026 Carol and Josh (jhdrummer3). Free software, GNU AGPL version 3 or later. All people and places in it are made up."];
}
function settingsView(G) {
  var S = G.S, pl = G.plat, ck = function (label, k) { return { t: "check", label: label, value: S[k], act: "set:" + k }; }, items = [
    { t: "choose", label: "How hard", options: Object.keys(LEVELS).map(function (k) { return [k, LEVELS[k]]; }), value: S.level, act: "level" },
    ck("No rush: nothing has a time limit, and the truck waits for you", "noRush"), ck("The truck drives itself", "ride"), ck("Skip the walk to the door", "skipWalk"),
    ck("The people and the narrator speak", "voicesOn"),
    { t: "choose", label: "Whose voice", options: (pl.piper ? [["piper", "AI voices (Piper), several different ones. Each downloads the first time, about 60 to 120 MB."]] : []).concat([["reader", "Your screen reader's voice"], ["system", pl.name === "android" ? "The phone's voices" : "The computer's voices"]]), value: S.voiceKind === "piper" && !pl.piper ? "system" : S.voiceKind, act: "voicekind" }];
  if (pl.piperMissing) items.push(X("The natural AI voices (Piper) are not installed, so your computer's voices are used. Run the Linux installer again to add them."));
  T.ROLES.forEach(function (r) {
    if (pl.piper) items.push({ t: "choose", label: r.name + ": voice", options: T.PIPER_VOICES, value: S.voices[r.id], act: "voice:" + r.id });
    else if (pl.phoneVoices && pl.phoneVoices.length) items.push({ t: "choose", label: r.name + ": voice", options: [["", "The phone's own voice"]].concat(pl.phoneVoices), value: S.phoneVoices[r.id] || "", act: "phonevoice:" + r.id });
  });
  items.push({ t: "choose", label: "How fast they talk", options: [["0.85", "Slow"], ["1", "Normal"], ["1.15", "Fast"], ["1.3", "Very fast"], ["1.6", "Fastest"]], value: String(S.voiceRate), act: "setn:voiceRate" },
    ck("Sound effects", "sounds"), { t: "choose", label: "Sound volume", options: [["50", "Quiet"], ["70", "Medium"], ["85", "Loud"], ["100", "Loudest"]], value: String(S.volume), act: "setn:volume" },
    ck("Background sounds: city, birds, rain, wind", "ambience"), { t: "choose", label: "Background volume", options: [["20", "Quiet"], ["40", "Medium"], ["60", "Loud"]], value: String(S.ambVolume), act: "setn:ambVolume" },
    ck("Music", "music"), ck("App voice reads short messages and menus (turn off if your screen reader does)", "speech"));
  if (pl.speakMenusOption) items.push(ck("Read buttons aloud as I move", "speakMenus"));
  items.push(ck("Show the pictures", "pictures"), ck("Large text", "large"), ck("High contrast", "contrast"), B("Back", G.P ? "home" : "signinpage", null, true));
  return { id: "settings", title: "Settings", lines: ["Changes are saved by themselves."], items: items, back: G.P ? "home" : "signinpage" };
}

// ---- What a button does -----------------------------------------------------------------------------------------------------------------
function act2(G, a, value, values) {
  var i = a.indexOf(":"), cmd = i < 0 ? a : a.slice(0, i), arg = i < 0 ? "" : a.slice(i + 1), P = G.P, S = G.S, H = { hush: true }; values = values || {};
  switch (cmd) {
    case "signinpage": return signin(G);
    case "signout": dirty(G); G.store.current = null; return signin(G, "Signed out. Your progress is saved.");
    case "signin": { var x = G.store.players[arg]; if (!x) return signin(G); if (x.pin) { go(G, "pin", { who: arg }); return [H, help("Type your PIN, " + x.name + ".")]; } return signedIn(G, x); }
    case "pinok": { var y = G.store.players[G.page.who]; if (!y) return signin(G); if (hash(y.id + String(values.pin || "").trim()) === y.pin) return signedIn(G, y); go(G, "pin", { who: y.id, note: "That PIN is not right. Try again." }); return locked("That PIN is not right. Try again."); }
    case "newplayer": go(G, "newplayer"); return [H, { music: null }, help("New driver. Type your name.")];
    case "create": {
      var nm = String(values.name || "").trim().slice(0, 30), bad = !nm ? "Please type your name first." : Object.keys(G.store.players).some(function (k) { return G.store.players[k].name.toLowerCase() === nm.toLowerCase(); }) ? "There is already a driver with that name. Choose another." : "";
      if (bad) { go(G, "newplayer", { note: bad }); return locked(bad); }
      var np = newPlayer(nm, String(values.pin || "").trim()); G.store.players[np.id] = np; G.P = np; G.store.current = np.id; dirty(G);
      home(G, "Welcome, " + nm + "!"); return [H, { music: null }, snd("horn_truck")].concat(hello(G)); }
    case "removeplayers": go(G, "remove"); return [help("Remove a driver.")];
    case "askremove": go(G, "askremove", { who: arg }); return [help("Are you sure? This cannot be undone.")];
    case "doremove": { var z = G.store.players[G.page.who]; if (z && z.pin && hash(z.id + String(values.pin || "").trim()) !== z.pin) { go(G, "askremove", { who: z.id, note: "That PIN is not right." }); return locked("That PIN is not right."); } if (z) delete G.store.players[z.id]; if (z && G.store.current === z.id) G.store.current = null; G.dirty = true; return signin(G, z ? z.name + " was removed." : ""); }
    case "quit": G.dirty = true; return [{ quit: true }];
    case "help": go(G, "help"); return [H, help("Help. Escape goes back.")];
    case "settings": go(G, "settings"); return [H, help("Settings. Changes are saved by themselves.")];
    case "level": if (LEVELS[value]) S.level = value; G.dirty = true; return [];
    case "set": if (typeof S[arg] === "boolean") S[arg] = !!value; G.dirty = true; if (arg === "ambience" || arg === "sounds") G.sent = {}; return (arg === "speech" || arg === "voicesOn") && !value ? [H] : arg === "voicesOn" ? [say("Welcome to Knock Knock Routes.")] : arg === "music" && !value ? [{ music: null }] : [];
    case "setn": S[arg] = +value; G.dirty = true; G.sent = {}; return arg === "volume" ? [snd("doorbell")] : arg === "voiceRate" ? [H, say("This is how fast I talk now.")] : [];
    case "voicekind": S.voiceKind = value; G.dirty = true; return [H, say("This is how we sound now.", "boss")];
    case "voice": S.voices[arg] = value; G.dirty = true; return [H, say("Knock, knock. This is my voice.", arg)];
    case "phonevoice": S.phoneVoices[arg] = value; G.dirty = true; return [H, say("Knock, knock. This is my voice.", arg)];
  }
  if (!P) return signin(G);
  switch (cmd) {
    case "home": return G.live ? liveKey(G, "escape") : home(G);
    case "save": dirty(G); return [snd("good"), help("Saved. " + P.name + ", your progress is safe.")];
    case "job": if (!JOBS[arg]) return []; go(G, "job", { job: arg }); return [H, say(JOBS[arg].name + ". " + JOBS[arg].about, "boss")];
    case "shift": return JOBS[arg] ? startShift(G, arg) : [];
    case "resume": return resume(G);
    case "do": return doIt(G, arg);
    case "again": { var n = P.shift && P.shift.node; return n && G.page.id === "node" ? [H].concat(sayNode(n), n.snd ? [{ after: n.snd }] : []) : []; }
    case "k": return G.live ? liveKey(G, arg) : [];
    case "garage": go(G, "garage"); return [H, say("The garage. You have " + money(P.money) + ".")];
    case "buy": return G.page.id === "garage" ? buy(G, arg) : [];
    case "paint": go(G, "paint"); return [H, help("Choose a color.")];
    case "dopaint": { var c = by(T.PAINTS, arg); if (!c) return []; P.paint = arg; dirty(G); go(G, "garage", { note: "Your truck is " + low(c[1]) + " now." }); return [snd("hiss"), help(G.page.note)]; }
    case "practice": go(G, "practice"); return [H, say("Practice. Nothing counts here.")];
    case "sounds": go(G, "sounds"); return [H, help("Press one to hear it.")];
    case "hear": { var g = KKS.GUIDE[+arg]; return g ? [H, Object.assign(snd(g[0], /windchime|ping|clunk|bikebell|gravel_slide|hiss|signal/.test(g[0]) ? -0.9 : 0), { force: true })] : []; }
    case "pdrive": return JOBS[arg] ? practiceDrive(G, arg) : [];
    case "pwalk": live(G, V.walk({ map: "city", id: "practice" + Math.floor(rng() * 99) }), "practice"); return [H, say(TEACH.walk)];
    case "pfix": if (!V.FIXHELP[arg]) return []; live(G, V.fix({ mode: arg, level: S.level, noRush: true }), "practice"); return [H, say(V.FIXHELP[arg])];
    case "book": go(G, "book"); return [H, say("Your notebook.")];
    case "badges": go(G, "badges"); return [H, say("You have " + count(Object.keys(P.badges).length, "badge") + ".")];
    case "folks": go(G, "folks"); return [H, say("The people of Willow County. " + count(hearts(P), "heart") + ".")];
    case "mystery": go(G, "mystery"); return [H, say(P.clues ? KKM.MYSTERY.slice(0, P.clues).map(function (m) { return m.clue; }).filter(Boolean).join(" ") : "Nothing yet. They say that strange parcels turn up on the midnight shift.")];
    case "manual": go(G, "manual"); return [H, say("Repair handbook. " + KKR.HANDBOOK.join(" "))];
    case "strike": return P.clockDone ? [H, { music: "midnight" }] : [];
    case "supper": return P.supperDone ? supper(G) : [];
  }
  return [];
}
function signedIn(G, p) { G.P = p; G.store.current = p.id; dirty(G); return [{ music: null }].concat(home(G, "Welcome back, " + p.name + ".")); }
function key2(G, k) {
  var S = G.S;
  if (k === "f1") { if (G.live) return liveKey(G, "r"); return act2(G, "help"); }
  if (k === "f2") { S.speech = !S.speech; G.dirty = true; return [{ say: S.speech ? "App voice on." : "App voice off.", who: "help", urgent: true, force: true }]; }
  if (k === "f3") { S.sounds = !S.sounds; G.dirty = true; G.sent = {}; return [help(S.sounds ? "Sounds on." : "Sounds off.")]; }
  if (k === "f4") { S.ambience = !S.ambience; G.dirty = true; G.sent = {}; return [help(S.ambience ? "Background sounds on." : "Background sounds off.")]; }
  if (G.live) return liveKey(G, k);
  var v = view2(G);
  if (k === "escape") return v.back ? act2(G, v.back) : null;
  for (var i = 0; i < v.items.length; i++) { var it = v.items[i]; if (it.t === "button" && it.key === k) return act2(G, it.act); }
  return null;
}
// The loops that should sound right now: the truck, the road, and the place. Only changes are sent.
function settle(G, ev) {
  if (!ev) return ev;
  var L = G.live, want = { amb: null, eng: null, road: null }, sh = G.P && G.P.shift;
  if (L && L.kind === "drive") want = V.loops(L);
  else if (L && L.kind === "walk") want.amb = [{ city: "amb_city", rural: "amb_country", town: "amb_town" }[L.map], 0.6];
  else if (G.page.id === "node" && sh) want.amb = sh.weather === "wind" || sh.weather === "snow" ? ["amb_" + sh.weather, 0.5] : [{ city: "amb_city", rural: "amb_country", town: "amb_town" }[sh.job], 0.5];
  else if (/^(garage|paint)$/.test(G.page.id) || (L && L.kind === "fix")) want.amb = ["amb_garage", 0.7];
  ["amb", "eng", "road"].forEach(function (c) { var s = want[c] ? want[c].join() : ""; if (G.sent[c] !== s) { G.sent[c] = s; ev.push({ loop: c, name: want[c] ? want[c][0] : null, level: want[c] ? want[c][1] : 0 }); } });
  return ev;
}

// ---- The picture: what draw.js shows. Everything in it is also spoken. ----------------------------------------------------------------------
function scene(G, v) {
  var P = G.P, p = G.page, L = G.live, sh = P && P.shift, s = { place: "town", paint: P ? P.paint : "red", kind: "truck", weather: "clear" };
  if (p.id === "signin" || p.id === "home") return s;
  if (p.id === "garage" || p.id === "paint") { s.place = "garage"; return s; }
  if (p.id === "job") { s.place = p.job; return s; }
  if (p.id === "node" && sh) { var st = sh.stops[sh.i], n = sh.node; s.place = sh.job; s.weather = sh.weather; s.kind = n && n.amb ? "truck" : st.p === "tower" ? "tower" : st.type === "fix" && !/porch/i.test(n.title) ? "bench" : "door"; if (s.kind === "bench") s.place = "garage"; s.open = !/^(On the porch|At the truck)/.test(n.title); s.who = person(sh, st).role; s.seed = hash(String(st.p)) % 97; s.text = n.title; return s; }
  if (!L) return null;
  s.live = L.kind; s.last = L.last || "";
  if (L.kind === "drive") { var a = V.ahead(L); s.kind = "drive"; s.place = L.map; s.weather = L.weather; s.v = Math.round(Math.abs(L.v)); s.sig = L.sig; s.s = L.s; s.gravel = L.surf === "gravel"; s.light = L.light ? L.light.on : ""; s.house = a && a.m > -12 ? { m: a.m, side: a.side } : null; s.corner = L.B - L.s; s.hz = L.hz ? { id: L.hz.id, side: T.HAZARDS[L.hz.id].side, t: L.hz.t } : null; s.street = V.streetOf(L.M, L.x, L.y, L.h); s.turn = L.told ? V.gps(L).turn : 0; s.told = L.told; }
  if (L.kind === "walk") { s.kind = "walk"; s.place = L.map; s.i = L.i + L.up; s.n = L.moves.length + L.steps; s.dir = L.i < L.moves.length ? L.moves[L.i] : "up"; }
  if (L.kind === "fix") { s.kind = "fix"; s.place = "garage"; s.mode = L.mode; s.i = L.i; s.n = L.n; s.pos = L.pos; s.want = L.want; s.side = L.phase === "go" ? L.side : ""; s.seq = L.phase === "listen" && L.seq ? L.seq.slice(0, L.at) : []; s.k = L.k || 0; }
  return s;
}
return { VERSION: VERSION, NAME: NAME, ROLES: T.ROLES, PIPER_VOICES: T.PIPER_VOICES, JOBS: JOBS, newGame: newGame, view: view, rank: rank, hearts: hearts, friends: friends,
  start: function (G) { return settle(G, start(G)); }, act: function (G, a, v, vs) { return settle(G, act2(G, a, v, vs)); }, key: function (G, k) { return settle(G, key2(G, k)); }, tick: function (G, dt, busy) { return settle(G, tick(G, dt, busy)); } };
})();
if (typeof module !== "undefined") module.exports = KK;
