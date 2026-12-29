// SPDX-License-Identifier: AGPL-3.0-or-later
// Knock Knock Routes: the pictures, drawn with a small "pen" that the Linux app (Cairo) and the web app
// (canvas) both provide: rect, circle, ring, line, poly, text.
// Pictures are only for sighted players: everything in them is also spoken.
// Copyright (C) 2026 Carol and Josh (jhdrummer3). All drawings are original.
"use strict";
var KKDR = (function () {
var WHITE = [1, 1, 1], INK = [0.1, 0.1, 0.16], GOLD = [1, 0.82, 0.3], RED = [0.85, 0.2, 0.2], GREEN = [0.25, 0.75, 0.4], WOOD = [0.55, 0.36, 0.22], GRAY = [0.45, 0.47, 0.52];
var PAINT = { red: [0.82, 0.18, 0.16], blue: [0.16, 0.24, 0.55], green: [0.16, 0.42, 0.26], yellow: [0.97, 0.78, 0.2], purple: [0.45, 0.22, 0.55], white: [0.93, 0.93, 0.9] };
var SKY = { city: [0.07, 0.08, 0.2], rural: [0.6, 0.82, 0.96], town: [0.7, 0.87, 0.97], garage: [0.32, 0.33, 0.38] }, LAND = { city: [0.14, 0.15, 0.24], rural: [0.5, 0.68, 0.32], town: [0.48, 0.7, 0.42], garage: [0.22, 0.22, 0.25] };
var WALLS = [[0.75, 0.45, 0.35], [0.85, 0.78, 0.6], [0.55, 0.65, 0.75], [0.7, 0.75, 0.6], [0.8, 0.65, 0.7]], SKIN = [[0.93, 0.76, 0.6], [0.55, 0.37, 0.25], [0.78, 0.58, 0.42]];
var LOOK = { m1: [1, "short", [0.2, 0.4, 0.6]], m2: [2, "short", [0.7, 0.3, 0.2]], w1: [2, "long", [0.5, 0.25, 0.55]], w2: [0, "bun", [0.2, 0.5, 0.45]], old: [0, "gray", [0.45, 0.35, 0.25]] };
function mixc(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
function truck(p, x, y, s, c) {   // x, y: the left end, on the ground
  var d = mixc(c, INK, 0.25);
  p.rect(x, y - s * 0.62, s * 0.95, s * 0.5, c); p.rect(x, y - s * 0.32, s * 0.95, s * 0.05, WHITE); p.poly([[x + s * 0.95, y - s * 0.5], [x + s * 1.18, y - s * 0.48], [x + s * 1.3, y - s * 0.3], [x + s * 1.42, y - s * 0.27], [x + s * 1.42, y - s * 0.12], [x + s * 0.95, y - s * 0.12]], d);
  p.poly([[x + s * 1.0, y - s * 0.46], [x + s * 1.15, y - s * 0.45], [x + s * 1.24, y - s * 0.31], [x + s * 1.0, y - s * 0.31]], [0.75, 0.9, 1]); p.circle(x + s * 1.4, y - s * 0.21, s * 0.035, GOLD);
  [0.25, 1.15].forEach(function (k) { p.circle(x + s * k, y - s * 0.1, s * 0.11, INK); p.circle(x + s * k, y - s * 0.1, s * 0.05, [0.75, 0.75, 0.78]); });
  p.rect(x + s * 0.32, y - s * 0.55, s * 0.24, s * 0.18, WHITE); p.rect(x + s * 0.36, y - s * 0.52, s * 0.07, s * 0.13, WOOD); p.circle(x + s * 0.42, y - s * 0.455, s * 0.01, GOLD); p.line(x + s * 0.48, y - s * 0.5, x + s * 0.53, y - s * 0.48, INK, 2); p.line(x + s * 0.48, y - s * 0.45, x + s * 0.53, y - s * 0.45, INK, 2);
}
function building(p, x, y, s, k, night) {
  var w = WALLS[Math.abs(k) % 5]; if (night) w = mixc(w, INK, 0.6);
  p.rect(x - s * 0.5, y - s * 0.7, s, s * 0.7, w); p.poly([[x - s * 0.6, y - s * 0.7], [x, y - s * 1.12], [x + s * 0.6, y - s * 0.7]], night ? [0.2, 0.15, 0.2] : [0.5, 0.25, 0.2]); p.rect(x - s * 0.1, y - s * 0.38, s * 0.2, s * 0.38, night ? [0.35, 0.2, 0.15] : WOOD); p.circle(x + s * 0.06, y - s * 0.18, s * 0.018, GOLD);
  [-0.32, 0.32].forEach(function (q) { p.rect(x + s * (q - 0.09), y - s * 0.55, s * 0.18, s * 0.18, night ? GOLD : [0.8, 0.93, 1]); });
}
function face(p, x, y, r, who) {
  var l = LOOK[who] || LOOK.m1, skin = SKIN[l[0]], hair = l[1] === "gray" ? [0.85, 0.85, 0.88] : [0.24, 0.15, 0.1];
  if (l[1] === "long") p.rect(x - r * 1.1, y - r * 0.4, r * 2.2, r * 1.9, hair); if (l[1] === "bun") p.circle(x, y - r * 1.25, r * 0.42, hair);
  p.poly([[x - r * 1.5, y + r * 3.4], [x - r * 1.1, y + r * 1.25], [x + r * 1.1, y + r * 1.25], [x + r * 1.5, y + r * 3.4]], l[2]); p.rect(x - r * 0.3, y + r * 0.7, r * 0.6, r * 0.7, skin);
  p.circle(x, y - r * 0.2, r * 1.08, hair); p.circle(x, y, r, skin); p.circle(x - r * 0.35, y - r * 0.1, r * 0.1, INK); p.circle(x + r * 0.35, y - r * 0.1, r * 0.1, INK); p.line(x - r * 0.3, y + r * 0.4, x, y + r * 0.52, [0.6, 0.2, 0.2], r * 0.09); p.line(x, y + r * 0.52, x + r * 0.3, y + r * 0.4, [0.6, 0.2, 0.2], r * 0.09);
}
function backdrop(p, sc, w, h, c) {
  var g = h * 0.72, i, night = sc.place === "city";
  if (c) { p.rect(0, 0, w, h, [0, 0, 0]); p.rect(0, g, w, 3, WHITE); return g; }
  p.rect(0, 0, w, g, sc.weather && sc.weather !== "clear" ? mixc(SKY[sc.place], GRAY, 0.5) : SKY[sc.place]); p.rect(0, g, w, h - g, LAND[sc.place]);
  if (sc.place === "garage") { for (i = 0; i < 5; i++) { p.line(w * (0.55 + i * 0.08), h * 0.12, w * (0.55 + i * 0.08), h * (0.24 + (i % 3) * 0.04), [0.75, 0.75, 0.78], 6); p.circle(w * (0.55 + i * 0.08), h * 0.12, h * 0.025, i % 2 ? RED : GOLD); } return g; }
  if (night) { for (i = 0; i < 40; i++) p.circle((i * 97 % 100) / 100 * w, (i * 53 % 45) / 100 * h, 1.4, WHITE); p.circle(w * 0.86, h * 0.17, h * 0.07, [0.97, 0.95, 0.82]); for (i = 0; i < 11; i++) { var bh = h * (0.18 + (i * 37 % 23) / 100); p.rect(w * i / 11, g - bh, w / 11 - 4, bh, [0.11, 0.12, 0.24]); for (var j = 0; j < 4; j++) if ((i * 7 + j * 5) % 3) p.rect(w * i / 11 + w * 0.015 + (j % 2) * w * 0.035, g - bh + h * 0.03 + Math.floor(j / 2) * h * 0.07, w * 0.015, h * 0.03, GOLD); } }
  else { p.circle(w * 0.88, h * 0.16, h * 0.075, [1, 0.93, 0.55]); if (sc.place === "rural") { p.poly([[0, g], [w * 0.22, h * 0.4], [w * 0.5, g]], [0.42, 0.6, 0.42]); p.poly([[w * 0.3, g], [w * 0.66, h * 0.34], [w, g]], [0.36, 0.55, 0.38]); } else for (i = 0; i < 6; i++) { p.rect(w * (0.08 + i * 0.17), g - h * 0.12, w * 0.012, h * 0.12, WOOD); p.circle(w * (0.086 + i * 0.17), g - h * 0.17, h * 0.075, [0.3, 0.56, 0.3]); } }
  return g;
}
function weather(p, sc, w, h) { var i; if (sc.weather === "rain") for (i = 0; i < 60; i++) p.line((i * 83 % 100) / 100 * w, (i * 47 % 95) / 100 * h, (i * 83 % 100) / 100 * w - 6, (i * 47 % 95) / 100 * h + 18, [0.7, 0.8, 0.95], 2); if (sc.weather === "snow") for (i = 0; i < 70; i++) p.circle((i * 83 % 100) / 100 * w, (i * 47 % 97) / 100 * h, 3, WHITE); if (sc.weather === "fog") for (i = 0; i < 5; i++) p.rect(0, h * (0.3 + i * 0.1), w, h * 0.03, [0.55, 0.57, 0.65]); }
function banner(p, t, w, h) { if (!t) return; var size = Math.min(h * 0.07, w * 1.5 / Math.max(14, t.length)); p.rect(w * 0.02, h * 0.875, w * 0.96, h * 0.11, INK); p.text(t, w * 0.5, h * 0.95, size, GOLD, "center"); }
function arrow(p, x, y, s, dir, c) { if (dir === "left") p.poly([[x - s, y], [x + s * 0.5, y - s], [x + s * 0.5, y + s]], c); else if (dir === "right") p.poly([[x + s, y], [x - s * 0.5, y - s], [x - s * 0.5, y + s]], c); else if (dir === "down") p.poly([[x, y + s], [x - s, y - s * 0.5], [x + s, y - s * 0.5]], c); else p.poly([[x, y - s], [x - s, y + s * 0.5], [x + s, y + s * 0.5]], c); }
function driveScene(p, sc, w, h, c) {
  var g = h * 0.45, night = sc.place === "city", i, q = function (d) { return g + (h * 0.86 - g) * 9 / (9 + Math.max(0, d)); }, half = function (y) { return w * 0.4 * (y - g) / (h * 0.86 - g) + w * 0.012; };
  backdrop(p, { place: sc.place, weather: sc.weather }, w, h * 0.625, c); p.rect(0, g, w, h - g, c ? [0, 0, 0] : LAND[sc.place]);
  p.poly([[w * 0.488, g], [w * 0.512, g], [w * 0.92, h * 0.87], [w * 0.08, h * 0.87]], c ? [0.2, 0.2, 0.2] : sc.gravel ? [0.62, 0.52, 0.38] : [0.25, 0.26, 0.3]);
  if (!sc.gravel) for (i = 0; i < 12; i++) { var d = i * 14 - (sc.s % 14); if (d < 0) continue; var y1 = q(d), y2 = q(d + 5); p.poly([[w * 0.5 - half(y1) * 0.025, y1], [w * 0.5 + half(y1) * 0.025, y1], [w * 0.5 + half(y2) * 0.025, y2], [w * 0.5 - half(y2) * 0.025, y2]], GOLD); }
  for (i = 5; i >= 0; i--) { var dd = i * 34 - (sc.s % 34) + 6, yy = q(dd), size = h * 0.2 * half(yy) / (w * 0.4) * 2.2; [-1, 1].forEach(function (side) { var k = Math.floor(sc.s / 34) + i; if (sc.place === "rural") { p.rect(w * 0.5 + side * half(yy) * 1.7 - size * 0.05, yy - size * 0.6, size * 0.1, size * 0.6, WOOD); p.circle(w * 0.5 + side * half(yy) * 1.7, yy - size * 0.75, size * 0.35, c ? GRAY : [0.25, 0.48, 0.25]); } else if ((k + side) % 2) building(p, w * 0.5 + side * half(yy) * 1.9, yy, size, k * 3 + side, night); }); }
  if (sc.house) { var hy = q(sc.house.m), hs = h * 0.24 * half(hy) / (w * 0.4) * 2.2, hx = w * 0.5 + sc.house.side * half(hy) * 1.55; building(p, hx, hy, hs, 1, night); p.ring(hx, hy - hs * 0.5, hs * 0.85, GOLD, 5); }
  if (sc.light) { var ly = q(sc.corner), ls = h * 0.1 + h * 0.2 * half(ly) / (w * 0.4); if (sc.corner < 130) { p.rect(w * 0.5 + half(ly) * 1.15, ly - ls * 2, ls * 0.08, ls * 2, GRAY); p.rect(w * 0.5 + half(ly) * 1.15 - ls * 0.18, ly - ls * 2.6, ls * 0.44, ls * 0.8, INK); p.circle(w * 0.5 + half(ly) * 1.15 + ls * 0.04, ly - ls * 2.4, ls * 0.15, sc.light === "green" ? GRAY : RED); p.circle(w * 0.5 + half(ly) * 1.15 + ls * 0.04, ly - ls * 2.0, ls * 0.15, sc.light === "green" ? GREEN : GRAY); } }
  if (sc.hz) { var zx = w * (0.5 + sc.hz.side * 0.2), zy = h * Math.min(0.76, 0.56 + sc.hz.t * 0.04); p.poly([[zx, zy - h * 0.1], [zx - h * 0.09, zy + h * 0.06], [zx + h * 0.09, zy + h * 0.06]], GOLD); p.text("!", zx, zy + h * 0.045, h * 0.12, INK, "center"); }
  weather(p, sc, w, h * 0.86);
  p.rect(0, h * 0.8, w, h * 0.2, c ? [0, 0, 0] : [0.16, 0.13, 0.13]); p.ring(w * 0.27, h * 0.92, h * 0.12, GRAY, 8); p.text(sc.v + " mph", w * 0.5, h * 0.86, h * 0.055, WHITE, "center"); p.text(sc.street, w * 0.8, h * 0.86, h * 0.04, WHITE, "center");
  if (sc.sig) arrow(p, w * (0.5 + sc.sig * 0.13), h * 0.84, h * 0.028, sc.sig < 0 ? "left" : "right", GREEN); if (sc.told) arrow(p, w * 0.5, h * 0.09, h * 0.05, sc.turn < 0 ? "left" : sc.turn > 0 ? "right" : "up", GOLD);
  banner(p, sc.last, w, h);
}
function door(p, sc, w, h, c) {
  var night = sc.place === "city", wall = WALLS[(sc.seed || 0) % 5]; if (night) wall = mixc(wall, INK, 0.45); if (c) wall = [0, 0, 0];
  p.rect(0, 0, w, h, wall); for (var i = 0; i < 9; i++) p.line(0, h * i / 9, w, h * i / 9, mixc(wall, INK, 0.15), 2);
  p.rect(0, h * 0.9, w, h * 0.1, WOOD); p.rect(w * 0.375, h * 0.03, w * 0.25, h * 0.87, WHITE); p.rect(w * 0.39, h * 0.07, w * 0.22, h * 0.83, sc.open ? [0.98, 0.86, 0.6] : [0.35, 0.18, 0.12]);
  if (sc.open) face(p, w * 0.5, h * 0.38, h * 0.12, sc.who); else { p.rect(w * 0.41, h * 0.13, w * 0.08, h * 0.28, [0.42, 0.23, 0.15]); p.rect(w * 0.51, h * 0.13, w * 0.08, h * 0.28, [0.42, 0.23, 0.15]); p.circle(w * 0.59, h * 0.55, h * 0.022, GOLD); }
  p.circle(w * 0.655, h * 0.45, h * 0.025, GOLD); p.circle(w * 0.33, h * 0.2, h * 0.05, night ? GOLD : WHITE); p.rect(w * 0.12, h * 0.25, w * 0.15, h * 0.35, night ? [0.9, 0.75, 0.4] : [0.8, 0.93, 1]); p.rect(w * 0.73, h * 0.25, w * 0.15, h * 0.35, night ? [0.9, 0.75, 0.4] : [0.8, 0.93, 1]);
  for (i = 0; i < 3; i++) { p.rect(w * (0.7 + i * 0.08), h * 0.8, w * 0.04, h * 0.1, RED); p.circle(w * (0.72 + i * 0.08), h * 0.77, h * 0.04, GREEN); }
}
function scene(p, sc, w, h, c) {
  var g, i, col = PAINT[sc.paint] || PAINT.red, x;
  if (sc.kind === "drive") return driveScene(p, sc, w, h, c);
  if (sc.kind === "door") return door(p, sc, w, h, c);
  g = backdrop(p, sc, w, h, c);
  if (sc.kind === "tower") { p.rect(w * 0.4, h * 0.05, w * 0.2, g - h * 0.05, [0.45, 0.4, 0.42]); p.circle(w * 0.5, h * 0.24, h * 0.13, [0.98, 0.95, 0.8]); p.ring(w * 0.5, h * 0.24, h * 0.13, GOLD, 6); p.line(w * 0.5, h * 0.24, w * 0.5, h * 0.14, INK, 6); p.line(w * 0.5, h * 0.24, w * 0.503, h * 0.17, INK, 9); p.rect(w * 0.47, g - h * 0.17, w * 0.06, h * 0.17, WOOD); return; }
  if (sc.kind === "walk") {
    building(p, w * 0.5, h * 0.62, h * 0.5, 2, sc.place === "city"); p.poly([[w * 0.47, h * 0.62], [w * 0.53, h * 0.62], [w * 0.65, h * 0.87], [w * 0.35, h * 0.87]], [0.75, 0.7, 0.6]);
    for (i = 0; i < sc.n; i++) p.circle(w * (0.2 + 0.6 * i / Math.max(1, sc.n - 1)), h * 0.07, h * 0.02, i < sc.i ? GOLD : GRAY); arrow(p, sc.dir === "left" ? w * 0.2 : sc.dir === "right" ? w * 0.8 : w * 0.5, h * 0.74, h * 0.07, sc.dir, GOLD); banner(p, sc.last, w, h); return;
  }
  if (sc.kind === "bench" || sc.kind === "fix") {
    p.rect(w * 0.08, h * 0.62, w * 0.84, h * 0.07, WOOD); p.rect(w * 0.12, h * 0.69, w * 0.04, h * 0.31, WOOD); p.rect(w * 0.84, h * 0.69, w * 0.04, h * 0.31, WOOD);
    if (sc.kind === "bench") { p.rect(w * 0.36, h * 0.32, w * 0.28, h * 0.3, GRAY); p.circle(w * 0.45, h * 0.47, h * 0.08, INK); p.circle(w * 0.57, h * 0.43, h * 0.025, RED); p.circle(w * 0.57, h * 0.52, h * 0.025, GREEN); if (sc.open) face(p, w * 0.8, h * 0.28, h * 0.08, sc.who); return; }
    for (i = 0; i < sc.n; i++) p.circle(w * (0.3 + 0.4 * i / Math.max(1, sc.n - 1)), h * 0.07, h * 0.02, i < sc.i ? GREEN : GRAY);
    if (sc.mode === "match" && sc.pos !== undefined) { for (i = 0; i < 13; i++) p.rect(w * (0.12 + i * 0.06), h * (0.55 - i * 0.02), w * 0.04, h * (0.06 + i * 0.02), i === sc.pos ? GOLD : i === sc.want ? GREEN : GRAY); }
    if (sc.mode === "solder") ["left", "down", "up", "right"].forEach(function (d, k) { arrow(p, w * (0.29 + k * 0.14), h * 0.42, h * 0.07, d, sc.seq.length && sc.seq[sc.seq.length - 1] === d ? GOLD : GRAY); });
    if (sc.mode === "clean" && sc.side) { x = sc.side === "left" ? 0.25 : sc.side === "right" ? 0.75 : 0.5; for (i = 0; i < 12; i++) p.circle(w * x + ((i * 37) % 60 - 30) * w * 0.0015, h * 0.45 + ((i * 53) % 60 - 30) * h * 0.003, h * 0.02, [0.7, 0.65, 0.55]); }
    banner(p, sc.last, w, h); return;
  }
  if (!c && sc.place !== "garage") { p.rect(0, h * 0.78, w, h * 0.17, sc.place === "rural" ? [0.62, 0.52, 0.38] : [0.25, 0.26, 0.3]); if (sc.place !== "rural") for (i = 0; i < 9; i++) p.rect(w * i / 9 + w * 0.02, h * 0.86, w * 0.06, h * 0.012, GOLD); }
  if (sc.place !== "garage") { building(p, w * 0.14, g + h * 0.04, h * 0.36, 0, sc.place === "city"); building(p, w * 0.84, g + h * 0.04, h * 0.36, 3, sc.place === "city"); }
  truck(p, w * 0.5 - h * 0.42, h * 0.91, h * 0.6, col); weather(p, sc, w, h);
}
function canvasPen(x) {
  var css = function (c) { return "rgb(" + Math.round(c[0] * 255) + "," + Math.round(c[1] * 255) + "," + Math.round(c[2] * 255) + ")"; };
  return {
    rect: function (a, b, w, h, c) { x.fillStyle = css(c); x.fillRect(a, b, w, h); },
    circle: function (a, b, r, c) { x.fillStyle = css(c); x.beginPath(); x.arc(a, b, Math.max(0.5, r), 0, Math.PI * 2); x.fill(); },
    ring: function (a, b, r, c, w) { x.strokeStyle = css(c); x.lineWidth = w || 2; x.beginPath(); x.arc(a, b, Math.max(0.5, r), 0, Math.PI * 2); x.stroke(); },
    line: function (a, b, c1, d, c, w) { x.strokeStyle = css(c); x.lineWidth = w || 2; x.lineCap = "round"; x.beginPath(); x.moveTo(a, b); x.lineTo(c1, d); x.stroke(); },
    poly: function (pts, c) { x.fillStyle = css(c); x.beginPath(); pts.forEach(function (q, i) { if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); x.closePath(); x.fill(); },
    text: function (s, a, b, size, c, align) { x.fillStyle = css(c); x.font = "bold " + Math.max(8, size) + "px sans-serif"; x.textAlign = align === "center" ? "center" : "left"; x.fillText(s, a, b); }
  };
}
return { scene: scene, canvasPen: canvasPen };
})();
if (typeof module !== "undefined") module.exports = KKDR;
