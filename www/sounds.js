// SPDX-License-Identifier: AGPL-3.0-or-later
// Knock Knock Routes: every sound is made here, uncompressed, at 48,000 samples a second in 24-bit
// stereo. The Linux app saves them as WAV files; Windows and Android play them with Web Audio.
// Nothing is squeezed into MP3 or OGG. Every sound and tune is original.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
function KnockKnockSounds() {
var RATE = 48000, PI2 = Math.PI * 2;
function buf(sec) { var n = Math.max(1, Math.ceil(sec * RATE)); return { l: new Float32Array(n), r: new Float32Array(n) }; }
var seed = 1;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function noise() { return rnd() * 2 - 1; }
function put(b, i, v, pan) { if (i < 0 || i >= b.l.length) return; var p = pan || 0; b.l[i] += v * Math.min(1, 1 - p); b.r[i] += v * Math.min(1, 1 + p); }
function bandpass(f, q) {
  var b0, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  var run = function (x) { var y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  run.set = function (fr) { var w = PI2 * Math.min(fr, RATE * 0.45) / RATE, a = Math.sin(w) / (2 * q), a0 = 1 + a; b0 = a / a0; b2 = -a / a0; a1 = -2 * Math.cos(w) / a0; a2 = (1 - a) / a0; };
  run.set(f); return run;
}
function lowpass(f) { var k = 1 - Math.exp(-PI2 * f / RATE), y = 0; return function (x) { y += k * (x - y); return y; }; }
function highpass(f) { var lp = lowpass(f); return function (x) { return x - lp(x); }; }
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function at(t) { return Math.floor(t * RATE); }
function mix(a, b2, k, off) { var o0 = at(off || 0), n = Math.max(a.l.length, b2.l.length + o0), o = buf(n / RATE); for (var i = 0; i < n; i++) { o.l[i] = (a.l[i] || 0); o.r[i] = (a.r[i] || 0); } for (var j = 0; j < b2.l.length; j++) { o.l[j + o0] += b2.l[j] * k; o.r[j + o0] += b2.r[j] * k; } return o; }
function loopify(b, fade) { var n = b.l.length, f = at(fade); for (var i = 0; i < f; i++) { var k = i / f; b.l[i] = b.l[i] * k + b.l[n - f + i] * (1 - k); b.r[i] = b.r[i] * k + b.r[n - f + i] * (1 - k); } return { l: b.l.subarray(0, n - f), r: b.r.subarray(0, n - f) }; }

// ---- Building blocks ------------------------------------------------------------------------------------------
// A burst of filtered noise. shape(t 0..1) gives the loudness.
function burst(b, t0, dur, f, q, vol, pan, shape) { var bp = bandpass(f, q), s0 = at(t0), n = at(dur); for (var i = 0; i < n; i++) { var k = i / n; put(b, s0 + i, bp(noise()) * vol * (shape ? shape(k) : Math.exp(-k * 6)), pan); } }
function sweep(b, t0, dur, f0, f1, q, vol, pan) { var s0 = at(t0), n = at(dur), bp = bandpass(f0, q); for (var i = 0; i < n; i++) { var k = i / n; if (i % 64 === 0) bp.set(f0 + (f1 - f0) * k); put(b, s0 + i, bp(noise()) * Math.sin(Math.PI * k) * vol, pan); } }
function thump(b, t0, f, decay, vol, pan, noiseAmt) { var s0 = at(t0), n = at(Math.min(1.2, 6 / decay)), lp = lowpass(f * 4); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t * (1 - t * 0.6)) + lp(noise()) * (noiseAmt || 0.4)) * Math.exp(-t * decay) * vol, pan); } }
function click(b, t0, f, vol, pan, len) { var s0 = at(t0), n = at(len || 0.02), bp = bandpass(f, 2); for (var i = 0; i < n; i++) put(b, s0 + i, (bp(noise()) * 1.5 + noise() * 0.3) * Math.exp(-i / (n / 5)) * vol, pan); }
function tone(b, t0, dur, f, vol, pan, o) {
  o = o || {}; var s0 = at(t0), n = at(dur), ph = 0, f1 = o.to || f, atk = o.attack || 0.005, rel = o.release || 0.03;
  for (var i = 0; i < n; i++) {
    var t = i / RATE, k = i / n, fr = (o.exp ? f * Math.pow(f1 / f, k) : f + (f1 - f) * k) * (1 + (o.vib || 0) * Math.sin(PI2 * (o.vibRate || 6) * t));
    ph += PI2 * fr / RATE; var w = o.wave === "square" ? (Math.sin(ph) > 0 ? 0.6 : -0.6) : o.wave === "saw" ? ((ph / PI2) % 1) * 1.2 - 0.6 : o.wave === "tri" ? Math.asin(Math.sin(ph)) * 0.64 : Math.sin(ph);
    var e = Math.min(1, t / atk) * Math.min(1, (dur - t) / rel) * (o.decay ? Math.exp(-t * o.decay) : 1);
    put(b, s0 + i, w * e * vol, pan);
  }
}
// Instruments for the tunes.
function bell(b, t0, f, vol, pan, len) { var s0 = at(t0), n = at(len || 1.6); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) * Math.exp(-t * 2.5) + 0.5 * Math.sin(PI2 * f * 2.76 * t) * Math.exp(-t * 5) + 0.3 * Math.sin(PI2 * f * 5.4 * t) * Math.exp(-t * 8)) * Math.min(1, i / 30) * vol, pan); } }
function box(b, t0, f, vol, pan) { var s0 = at(t0), n = at(1.2); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) + 0.25 * Math.sin(PI2 * f * 4 * t) * Math.exp(-t * 12) + 0.1 * Math.sin(PI2 * f * 6.3 * t) * Math.exp(-t * 20)) * Math.exp(-t * 3.5) * Math.min(1, i / 20) * vol, pan); } }
function pluck(b, t0, f, vol, pan, dur, bright) {
  var N = Math.max(2, Math.round(RATE / f)), line = new Float32Array(N), s0 = at(t0), n = at(dur || 1.2), idx = 0, damp = bright || 0.5;
  for (var j = 0; j < N; j++) line[j] = noise();
  for (var i = 0; i < n; i++) { var a = line[idx], c = line[(idx + 1) % N]; line[idx] = (a * damp + c * (1 - damp)) * 0.996; put(b, s0 + i, a * vol * Math.min(1, (n - i) / 400), pan); idx = (idx + 1) % N; }
}
function piano(b, t0, f, vol, pan, dur) {
  var s0 = at(t0), n = at(dur || 1.4);
  for (var i = 0; i < n; i++) { var t = i / RATE, v = 0; for (var h = 1; h <= 6; h++) v += Math.sin(PI2 * f * h * (1 + 0.0004 * h * h) * t) * Math.exp(-t * (1.5 + h * 1.2)) / h; put(b, s0 + i, v * Math.min(1, i / 40) * Math.min(1, (n - i) / 600) * vol, pan); }
  click(b, t0, 2500, vol * 0.1, pan, 0.01);
}
function organ(b, t0, dur, f, vol, pan) { var s0 = at(t0), n = at(dur); for (var i = 0; i < n; i++) { var t = i / RATE, w = PI2 * f * t, e = Math.min(1, t / 0.02) * Math.min(1, (dur - t) / 0.05); put(b, s0 + i, (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.3 * Math.sin(3 * w) + 0.15 * Math.sin(4 * w)) * e * vol * 0.4, (pan || 0) + 0.2 * Math.sin(PI2 * 5 * t)); } }
function brass(b, t0, dur, f, vol, pan) { var s0 = at(t0), n = at(dur), y = 0, ph = 0; for (var i = 0; i < n; i++) { var t = i / RATE, e = Math.min(1, t / 0.04) * Math.min(1, (dur - t) / 0.06), fc = 400 + 3000 * Math.min(1, t / 0.08) * (0.6 + 0.4 * e), k = 1 - Math.exp(-PI2 * fc / RATE); ph += PI2 * f * (1 + 0.004 * Math.sin(PI2 * 5.5 * t)) / RATE; y += k * ((((ph / PI2) % 1) * 2 - 1) - y); put(b, s0 + i, y * e * vol, pan); } }
function marimba(b, t0, f, vol, pan) { var s0 = at(t0), n = at(0.6); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) * Math.exp(-t * 7) + 0.3 * Math.sin(PI2 * f * 4 * t) * Math.exp(-t * 25)) * Math.min(1, i / 15) * vol, pan); } }
// Notes: [midi or [chord], beats, instrument]. Plays a tune.
function tune(notes, tempo, inst, vol, tail, pan) {
  var beat = 60 / tempo, total = 0; notes.forEach(function (x) { total += x[1]; });
  var b = buf(total * beat + (tail || 1)), t = 0;
  notes.forEach(function (x) {
    var ms = x[0] === null ? [] : Array.isArray(x[0]) ? x[0] : [x[0]], d = x[1] * beat, ins = x[2] || inst;
    ms.forEach(function (m) { var f = mtof(m), v = vol / Math.sqrt(ms.length);
      if (ins === "bell") bell(b, t, f, v * 0.5, pan); else if (ins === "box") box(b, t, f, v * 0.5, pan); else if (ins === "pluck") pluck(b, t, f, v * 0.5, pan, Math.max(0.6, d * 1.5)); else if (ins === "harp") pluck(b, t, f, v * 0.45, pan, 1.6, 0.35);
      else if (ins === "piano") piano(b, t, f, v * 0.5, pan, Math.max(0.5, d * 1.3)); else if (ins === "organ") organ(b, t, d * 0.95, f, v, pan); else if (ins === "brass") brass(b, t, d * 0.92, f, v * 0.35, pan);
      else if (ins === "marimba") marimba(b, t, f, v * 0.6, pan);
      else if (ins === "bassoon") tone(b, t, d * 0.7, f, v * 0.3, pan, { wave: "square", release: 0.04 }); else tone(b, t, d * 0.9, f, v * 0.4, pan); });
    t += d;
  });
  return b;
}
// A voice-like sound: a buzzing source shaped by the mouth (formants). Used for the animals and the
// baby. vowel: [F1, F2, F3].
var VOW = { a: [800, 1200, 2500], e: [450, 1900, 2600], i: [300, 2300, 3000], o: [500, 850, 2400], u: [350, 750, 2300], m: [260, 1100, 2300], uh: [600, 1300, 2400] };
function voice(b, t0, dur, f0, vowel, vol, pan, o) {
  o = o || {}; var V = VOW[vowel] || vowel, s0 = at(t0), n = at(dur), ph = 0, f1 = o.to || f0;
  var F = V.map(function (f, k) { return bandpass(f * (o.size || 1), k === 0 ? 5 : 8); }), g = [1, 0.6, 0.3], h = highpass(150);
  for (var i = 0; i < n; i++) {
    var t = i / RATE, k = i / n, fr = (f0 + (f1 - f0) * k) * (1 + (o.vib || 0.01) * Math.sin(PI2 * 5.5 * t)), e = Math.min(1, t / (o.attack || 0.03)) * Math.min(1, (dur - t) / (o.release || 0.05));
    ph += fr / RATE; var src = (ph % 1) * 2 - 1, br = noise() * (o.breath || 0.08);
    if (o.flutter) src *= 0.6 + 0.4 * Math.sin(PI2 * o.flutter * t);
    var v = 0; for (var j = 0; j < 3; j++) v += F[j](src + br) * g[j];
    put(b, s0 + i, h(v) * e * vol, pan);
  }
}
function glass(b, t0, f, vol, pan) { var s0 = at(t0), n = at(0.7); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) + 0.6 * Math.sin(PI2 * f * 2.32 * t) * Math.exp(-t * 8) + 0.4 * Math.sin(PI2 * f * 3.9 * t) * Math.exp(-t * 14)) * Math.exp(-t * 6) * vol, pan); } click(b, t0, f * 1.5, vol * 0.4, pan, 0.005); }
function bubbles(dur, vol) { var b = buf(dur); for (var t = 0; t < dur - 0.1; t += 0.03 + rnd() * 0.09) { var f = 300 + rnd() * 900; tone(b, t, 0.04 + rnd() * 0.04, f, vol * (0.4 + rnd() * 0.6), rnd() - 0.5, { to: f * 2.2, exp: true, attack: 0.002, release: 0.01 }); } var lp = lowpass(200); for (var i = 0; i < b.l.length; i++) put(b, i, lp(noise()) * vol * 0.8, 0); return b; }
function chirps(b, t0, dur, vol) { for (var t = t0; t < t0 + dur; t += 0.5 + rnd() * 0.4) { var f = 4200 + rnd() * 500, p = rnd() * 1.6 - 0.8; for (var k = 0; k < 3; k++) tone(b, t + k * 0.05, 0.03, f, vol, p, { attack: 0.003, release: 0.01 }); } }
function roomTone(b, vol, f) { var lp = lowpass(f || 300); for (var i = 0; i < b.l.length; i++) { var v = lp(noise()) * vol; b.l[i] += v; b.r[i] += lp(noise()) * vol; } }
function chime(notes, vol) { var b = buf(notes.length * 0.12 + 1.5); notes.forEach(function (m, k) { bell(b, k * 0.12, mtof(m), vol || 0.4, 0); }); return b; }

// ---- Knock Knock Routes ---------------------------------------------------------------------------------------
function fade(b, a, r) { var n = b.l.length; for (var i = 0; i < n; i++) { var k = Math.min(1, i / at(a)) * Math.min(1, (n - i) / at(r)); b.l[i] *= k; b.r[i] *= k; } return b; }
function shift(b, gain) { for (var i = 0; i < b.l.length; i++) { b.l[i] *= gain; b.r[i] *= gain; } return b; }
function rainy(dur, vol) { var b = buf(dur), hp = highpass(1800), hr = highpass(1500); for (var i = 0; i < b.l.length; i++) { b.l[i] = hp(noise()) * vol; b.r[i] = hr(noise()) * vol; } for (var k = 0; k < dur * 60; k++) click(b, rnd() * dur, 1500 + rnd() * 4000, vol, rnd() * 2 - 1, 0.01); return b; }
function windy(dur, vol, f0) { var b = buf(dur), bp = bandpass(f0, 1.5), lp = lowpass(500); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; if (i % 64 === 0) bp.set(f0 * (1 + 0.5 * Math.sin(t * 1.1) + 0.2 * Math.sin(t * 2.7))); var v = (bp(noise()) * 1.2 + lp(noise()) * 0.7) * vol * (0.6 + 0.4 * Math.sin(t * 0.9 + 1)); put(b, i, v, 0.4 * Math.sin(t * 0.7)); } return b; }
function rumble(dur, vol) { var b = buf(dur), lp = lowpass(110), lp2 = lowpass(400); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, (lp(noise()) * 4 + lp2(noise()) * 0.7) * vol * (0.7 + 0.3 * Math.sin(t * 13) * Math.sin(t * 3.1)), 0.3 * Math.sin(t * 1.3)); } return b; }
function crowd(dur, vol) { var b = buf(dur), k; for (k = 0; k < dur * 130; k++) burst(b, rnd() * (dur - 0.1), 0.02, 900 + rnd() * 1800, 0.8, vol * (0.3 + rnd() * 0.7), rnd() * 1.8 - 0.9, function (x) { return Math.exp(-x * 9); }); for (k = 0; k < 9; k++) voice(b, 0.1 + rnd() * (dur - 1.4), 0.9, 180 + rnd() * 260, rnd() < 0.5 ? "e" : "a", vol * 0.35, rnd() * 1.6 - 0.8, { to: 260 + rnd() * 200, breath: 0.4, attack: 0.1, release: 0.4 }); return b; }
// The truck's engine: f is how often it fires. The loop is 4 seconds, and f fits into it without a seam.
function engine(b, t0, dur, f, f1, vol, rough) {
  var s0 = at(t0), n = at(dur), ph = 0, lp = lowpass(140 + f * 7), lp2 = lowpass(900 + f * 14), nz = lowpass(700);
  for (var i = 0; i < n; i++) { var k = i / n; ph += (f + ((f1 || f) - f) * k) / RATE; var c = ph % 1, half = (ph / 2) % 1, pulse = Math.exp(-c * 9) * (half < 0.5 ? 1 : 0.72) - 0.14, src = pulse + nz(noise()) * rough * Math.exp(-c * 4);
    put(b, s0 + i, (lp(src) * 1.7 + lp2(src) * 0.35 + 0.3 * Math.sin(PI2 * ph)) * vol, 0); }
}
function engineLoop(f, rough) { var b = buf(5); engine(b, 0, 5, f, 0, 0.7, rough); return loopify(b, 1); }
function asphalt(dur, vol) { var b = buf(dur), l = bandpass(520, 0.5), r = bandpass(560, 0.5); for (var i = 0; i < b.l.length; i++) { b.l[i] = l(noise()) * vol; b.r[i] = r(noise()) * vol; } return b; }
function gravel(b, t0, dur, rate, vol, pan) { for (var k = 0; k < dur * rate; k++) click(b, t0 + rnd() * dur, 900 + rnd() * 3200, vol * (0.3 + rnd() * 0.7), pan === undefined ? rnd() * 1.6 - 0.8 : pan + rnd() * 0.4 - 0.2, 0.012 + rnd() * 0.012); }
function carHorn(b, t0, dur, vol, pan, f) { [f || 415, (f || 415) * 1.25].forEach(function (x) { tone(b, t0, dur, x, vol, pan, { wave: "saw", attack: 0.015, release: 0.05 }); }); }
function rap(b, t0, vol, pan) { thump(b, t0, 190, 38, vol, pan, 0.8); click(b, t0, 1300, vol * 0.7, pan, 0.02); thump(b, t0 + 0.004, 95, 26, vol * 0.5, pan, 0.2); }
function gong(b, t0, vol) { var f = 138; [[1, 1, 0.7], [2, 0.6, 1.1], [2.4, 0.5, 1.4], [3, 0.35, 2], [4.2, 0.3, 2.6], [5.4, 0.2, 3.6]].forEach(function (p) { var s0 = at(t0), n = at(4.6); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, Math.sin(PI2 * f * p[0] * t) * Math.exp(-t * p[2]) * p[1] * vol * Math.min(1, i / 60) * Math.min(1, (n - i) / 2000), p[0] % 2 ? 0.15 : -0.15); } }); thump(b, t0, 90, 20, vol * 0.8, 0, 0.6); }
function pips(b, t0, list, f) { var t = t0; list.forEach(function (d) { if (d > 0) { tone(b, t, d, f || 1000, 0.5, 0, { wave: "square", attack: 0.003, release: 0.006 }); t += d + 0.14; } else t -= d; }); }
function bark(b, t0, f, vol, pan) { voice(b, t0, 0.16, f * 1.3, "a", vol, pan, { to: f * 0.8, breath: 0.6, attack: 0.008, release: 0.07 }); burst(b, t0, 0.1, 1300, 0.8, vol * 0.5, pan); }
function birds(b, dur, n, vol) { for (var k = 0; k < n; k++) { var t = rnd() * (dur - 0.8), f = 2600 + rnd() * 1900, p = rnd() * 1.8 - 0.9, c = 2 + Math.floor(rnd() * 4); for (var j = 0; j < c; j++) tone(b, t + j * 0.11, 0.08, f, vol * (0.5 + rnd() * 0.5), p, { to: f * (0.75 + rnd() * 0.5), attack: 0.01, release: 0.03 }); } }
function theme(slow) {   // an original tune: two knocks, and off it goes
  var tempo = slow ? 76 : 126, beat = 60 / tempo;
  var mel = tune([[null, 1], [67, 0.5], [67, 0.5], [72, 1], [76, 0.5], [74, 0.5], [72, 1], [69, 1], [67, 1.5], [null, 0.5], [69, 0.5], [69, 0.5], [74, 1], [77, 0.5], [76, 0.5], [74, 1], [71, 1], [72, 2], [76, 0.5], [77, 0.5], [79, 1], [76, 0.5], [72, 0.5], [77, 1], [74, 0.5], [71, 0.5], [72, 1], [67, 1], [72, 2]], tempo, slow ? "box" : "marimba", 1, 1.2, 0.2);
  var bass = tune([[48, 1], [55, 1], [48, 1], [55, 1], [53, 1], [57, 1], [48, 1], [55, 1], [50, 1], [57, 1], [55, 1], [59, 1], [48, 1], [55, 1], [48, 1], [55, 1], [53, 1], [57, 1], [55, 1], [59, 1], [48, 1], [43, 1], [48, 2]], tempo, "pluck", 0.8, 1, -0.25);
  var b = mix(mel, bass, 0.9); if (!slow) for (var k = 0; k < 24; k++) { click(b, k * beat + beat / 2, 6000, 0.12, 0.3, 0.02); } rap(b, 0, 0.35, 0); rap(b, beat / 2, 0.35, 0); return b;
}
var S1 = [[60, 1], [64, 0.5], [67, 0.5], [69, 1], [67, 1]];
var M = {
  // The app
  click: function () { var b = buf(0.06); click(b, 0, 1800, 0.6, 0, 0.02); return b; },
  good: function () { return chime([76, 81], 0.5); },
  bad: function () { var b = buf(0.5); tone(b, 0, 0.4, 150, 0.4, 0, { wave: "square", to: 120 }); return b; },
  tick: function () { var b = buf(0.12); click(b, 0, 2200, 0.8, 0, 0.03); tone(b, 0, 0.06, 1100, 0.3, 0, { decay: 40 }); return b; },
  page: function () { var b = buf(0.5); sweep(b, 0.02, 0.35, 1500, 5000, 0.8, 0.4, 0.2); return b; },
  coins: function () { var b = buf(0.9); [0, 0.09, 0.2, 0.27, 0.41].forEach(function (t, k) { glass(b, t, 3300 + k * 370 + rnd() * 300, 0.4, rnd() * 0.6 - 0.3); }); return b; },
  cash: function () { var b = buf(1.3); thump(b, 0, 130, 30, 0.6, 0, 0.8); bell(b, 0.12, 2093, 0.5, 0.1, 1); glass(b, 0.3, 3700, 0.2, 0.2); glass(b, 0.38, 4100, 0.2, -0.1); return b; },
  badge: function () { return chime([72, 76, 79, 84], 0.5); },
  fanfare: function () { return tune([[[60, 67, 72], 0.5], [[60, 67, 72], 0.25], [[64, 72, 76], 0.75], [[62, 71, 74], 0.5], [[64, 72, 79], 2]], 130, "brass", 1.6, 0.8); },
  cheer: function () { return fade(crowd(3.4, 0.5), 0.2, 1.4); },
  // On the road. GPS: two notes on the side where you turn, going down to the left and up to the right.
  gps_left: function () { var b = buf(0.9); bell(b, 0, mtof(84), 0.5, -0.85, 0.6); bell(b, 0.16, mtof(79), 0.5, -0.85, 0.7); return b; },
  gps_right: function () { var b = buf(0.9); bell(b, 0, mtof(79), 0.5, 0.85, 0.6); bell(b, 0.16, mtof(84), 0.5, 0.85, 0.7); return b; },
  gps_ahead: function () { var b = buf(0.7); bell(b, 0, mtof(81), 0.5, 0, 0.6); return b; },
  gps_new: function () { var b = buf(1); [81, 77, 81].forEach(function (m, k) { bell(b, k * 0.14, mtof(m), 0.4, 0, 0.6); }); return b; },
  ping: function () { var b = buf(0.35); bell(b, 0, 1050, 0.6, 0, 0.3); return b; },
  lock: function () { var b = buf(0.35); bell(b, 0, 1575, 0.5, 0, 0.3); bell(b, 0.05, 2100, 0.4, 0, 0.28); return b; },
  signal: function () { var b = buf(0.1); click(b, 0, 2700, 0.7, 0, 0.015); thump(b, 0, 420, 90, 0.3, 0, 0.3); return b; },
  light_red: function () { var b = buf(1); [0, 0.32, 0.64].forEach(function (t) { tone(b, t, 0.2, 440, 0.5, 0, { wave: "tri" }); tone(b, t, 0.2, 330, 0.4, 0, { wave: "tri" }); }); return b; },
  light_green: function () { var b = buf(0.8); for (var k = 0; k < 7; k++) tone(b, k * 0.09, 0.05, k % 2 ? 1200 : 1500, 0.4, 0, { attack: 0.003, release: 0.01 }); return b; },
  start_engine: function () { var b = buf(2.4); for (var k = 0; k < 6; k++) { thump(b, k * 0.13, 75, 26, 0.5, 0, 1.4); burst(b, k * 0.13, 0.1, 700, 0.8, 0.4, 0); } engine(b, 0.8, 0.7, 24, 52, 0.9, 0.5); engine(b, 1.5, 0.9, 50, 28, 0.8, 0.4); return fade(b, 0.01, 0.3); },
  stop_engine: function () { var b = buf(1); engine(b, 0, 0.6, 26, 9, 0.8, 0.5); thump(b, 0.6, 60, 20, 0.5, 0, 0.8); return b; },
  brake: function () { var b = buf(0.8); burst(b, 0, 0.7, 2600, 5, 0.6, 0, function (x) { return Math.sin(Math.PI * Math.min(1, x * 1.3)) * (1 - x); }); burst(b, 0.1, 0.6, 500, 0.6, 0.4, 0, function (x) { return 1 - x; }); return b; },
  skid: function () { var b = buf(1); sweep(b, 0, 0.9, 1500, 900, 6, 1, 0); tone(b, 0, 0.8, 1150, 0.15, 0, { wave: "saw", to: 820, vib: 0.03, vibRate: 30, attack: 0.05, release: 0.2 }); return b; },
  crash: function () { var b = buf(1.4); thump(b, 0, 70, 12, 1.2, 0, 1); burst(b, 0, 0.3, 900, 0.5, 0.8, 0); for (var k = 0; k < 9; k++) { var t = 0.1 + rnd() * 0.7; thump(b, t, 150 + rnd() * 150, 35, 0.4, rnd() * 1.2 - 0.6, 0.8); } return b; },
  clunk: function () { var b = buf(0.7); thump(b, 0, 65, 18, 1, 0, 0.8); thump(b, 0.17, 80, 22, 0.7, 0, 0.8); click(b, 0.02, 900, 0.5, 0, 0.04); return b; },
  horn_truck: function () { var b = buf(1); carHorn(b, 0, 0.3, 0.4, 0, 277); carHorn(b, 0.42, 0.5, 0.4, 0, 277); return b; },
  horn_music: function () { var b = buf(1.9), t = 0; [[72, 0.14], [72, 0.14], [79, 0.28], [76, 0.28], [79, 0.14], [84, 0.6]].forEach(function (x) { carHorn(b, t, x[1] * 0.85, 0.35, 0, mtof(x[0] - 12)); t += x[1]; }); return b; },
  // What can happen on the road
  cat: function () { var b = buf(0.9); voice(b, 0, 0.7, 520, "a", 0.8, 0, { to: 380, vib: 0.03, attack: 0.08, release: 0.2, size: 1.5 }); return b; },
  horn_car: function () { var b = buf(0.9); carHorn(b, 0, 0.18, 0.4, 0); carHorn(b, 0.28, 0.5, 0.4, 0); return b; },
  bikebell: function () { var b = buf(1.2); for (var k = 0; k < 14; k++) glass(b, k * 0.05, 2350, 0.35 * (k < 7 ? 1 : 0.7), 0); return b; },
  siren: function () { var b = buf(2.4); for (var k = 0; k < 4; k++) tone(b, k * 0.6, 0.6, k % 2 ? 960 : 720, 0.4, 0, { wave: "tri", attack: 0.02, release: 0.03 }); return fade(b, 0.5, 0.4); },
  glassbreak: function () { var b = buf(1.2); burst(b, 0, 0.12, 5000, 0.5, 1, 0); for (var k = 0; k < 20; k++) glass(b, 0.03 + rnd() * 0.5, 2500 + rnd() * 4500, 0.2, rnd() * 0.6 - 0.3); return b; },
  hooves: function () { var b = buf(1.5); for (var k = 0; k < 5; k++) [0, 0.09, 0.15].forEach(function (d) { thump(b, k * 0.27 + d, 210, 45, 0.6, -0.5 + k * 0.25, 0.4); click(b, k * 0.27 + d, 1100, 0.5, -0.5 + k * 0.25, 0.015); }); return b; },
  cow: function () { var b = buf(1.9); voice(b, 0, 1.6, 125, "u", 1, 0, { to: 150, attack: 0.25, release: 0.4, vib: 0.015, size: 0.8 }); return b; },
  geese: function () { var b = buf(1.6); for (var k = 0; k < 7; k++) voice(b, k * 0.2 + rnd() * 0.05, 0.14, 330 + rnd() * 90, "e", 0.6, rnd() - 0.5, { to: 270, attack: 0.01, size: 1.2, breath: 0.2 }); return b; },
  tractor: function () { var b = buf(2); engine(b, 0, 2, 13, 13, 1, 1.4); return fade(b, 0.2, 0.4); },
  gravel_slide: function () { var b = buf(1); gravel(b, 0, 0.9, 170, 0.8, 0); burst(b, 0, 0.9, 700, 0.6, 0.6, 0, function (x) { return Math.sin(Math.PI * x); }); return b; },
  ball: function () { var b = buf(1.4), t = 0, g = 0.36; for (var k = 0; k < 6; k++) { thump(b, t, 230, 32, 0.8 * Math.pow(0.85, k), -0.6 + k * 0.15, 0.2); tone(b, t, 0.06, 480, 0.2, -0.6 + k * 0.15, { decay: 40 }); t += g; g *= 0.78; } return b; },
  backup: function () { var b = buf(1.9); for (var k = 0; k < 3; k++) tone(b, k * 0.65, 0.34, 1250, 0.4, 0, { wave: "square" }); return b; },
  bark: function () { var b = buf(1.1); bark(b, 0, 260, 0.9, 0); bark(b, 0.28, 280, 0.9, 0); bark(b, 0.72, 250, 0.9, 0); return b; },
  // Walking up to the door
  truckdoor: function () { var b = buf(1.1); click(b, 0, 1500, 0.6, 0, 0.03); sweep(b, 0.05, 0.35, 300, 800, 2, 0.25, 0); thump(b, 0.55, 85, 20, 1, 0, 1); click(b, 0.56, 1000, 0.5, 0, 0.04); return b; },
  step_path: function () { var b = buf(0.28); thump(b, 0, 110, 38, 0.6, 0, 0.7); burst(b, 0.01, 0.1, 1700, 0.7, 0.35, 0); return b; },
  step_gravel: function () { var b = buf(0.32); thump(b, 0, 90, 34, 0.4, 0, 0.6); gravel(b, 0, 0.2, 90, 0.7, 0); return b; },
  step_wood: function () { var b = buf(0.45); thump(b, 0, 125, 22, 0.9, 0, 0.5); thump(b, 0.02, 240, 40, 0.4, 0, 0.3); if (rnd() < 2) sweep(b, 0.12, 0.2, 700, 950, 14, 0.5, 0.1); return b; },
  windchime: function () { var b = buf(1.5); [0, 0.07, 0.19, 0.3].forEach(function (t, k) { bell(b, t, mtof([84, 88, 91, 96][k]), 0.35, 0, 1.1); }); return b; },
  bush: function () { var b = buf(0.6); for (var k = 0; k < 5; k++) burst(b, k * 0.08, 0.12, 3000 + rnd() * 2500, 0.7, 0.6, rnd() * 0.6 - 0.3, function (x) { return Math.sin(Math.PI * x); }); return b; },
  // At the door
  knock: function () { var b = buf(0.95); rap(b, 0, 1, 0); rap(b, 0.22, 0.9, 0); rap(b, 0.5, 1, 0); return b; },
  knock_soft: function () { var b = buf(0.8); rap(b, 0, 0.35, 0); rap(b, 0.24, 0.3, 0); return shift(b, 0.5); },
  doorbell: function () { var b = buf(2.2); bell(b, 0, mtof(76), 0.6, 0, 1.4); bell(b, 0.55, mtof(72), 0.6, 0, 1.6); return b; },
  answer: function () { var b = buf(2.2); for (var k = 0; k < 4; k++) { thump(b, k * 0.3, 100, 30, 0.12 + k * 0.1, 0.2 - k * 0.05, 0.5); } click(b, 1.3, 1500, 0.5, 0.1, 0.03); sweep(b, 1.45, 0.6, 500, 900, 9, 0.4, 0); return b; },
  door_close: function () { var b = buf(0.6); thump(b, 0, 80, 17, 0.9, 0, 0.8); click(b, 0.03, 1300, 0.5, 0, 0.03); return b; },
  baby: function () { var b = buf(2.4); [0, 0.85, 1.6].forEach(function (t) { voice(b, t, 0.65, 460, "a", 0.8, 0.2, { to: 390, vib: 0.03, attack: 0.05, release: 0.15, size: 1.5, breath: 0.15 }); }); return b; },
  alarm: function () { var b = buf(2); for (var k = 0; k < 5; k++) tone(b, k * 0.4, 0.38, 900, 0.4, 0, { wave: "square", to: 1500 }); return b; },
  chicken: function () { var b = buf(1.5); [0, 0.18, 0.36, 0.56].forEach(function (t, k) { voice(b, t, k === 3 ? 0.45 : 0.09, 420 + k * 40, "a", 0.7, 0.2, { to: k === 3 ? 640 : 390, attack: 0.01, size: 1.4, breath: 0.2 }); }); return b; },
  bees: function () { var b = buf(2.2); for (var k = 0; k < 6; k++) tone(b, 0, 2.2, 190 + k * 13, 0.12, k / 3 - 0.8, { wave: "saw", vib: 0.05, vibRate: 3 + k, attack: 0.4, release: 0.5 }); return b; },
  // The brass parcels and the mail
  tickslow: function () { var b = buf(2.6); click(b, 0, 1500, 0.8, 0, 0.04); thump(b, 0, 330, 45, 0.5, 0, 0.3); click(b, 1.4, 1100, 0.8, 0, 0.04); thump(b, 1.4, 250, 45, 0.5, 0, 0.3); return b; },
  chainrattle: function () { var b = buf(1.2); for (var k = 0; k < 30; k++) glass(b, rnd() * 0.9, 2600 + rnd() * 2600, 0.14, rnd() * 0.8 - 0.4); return b; },
  bellsmall: function () { var b = buf(2.2); bell(b, 0, 880, 0.7, 0, 2.1); return b; },
  ratchet: function () { var b = buf(1); for (var k = 0; k < 11; k++) { click(b, k * 0.07, 2300, 0.8, 0, 0.012); thump(b, k * 0.07, 380, 80, 0.3, 0, 0.3); } return b; },
  keys: function () { var b = buf(1); for (var k = 0; k < 16; k++) glass(b, rnd() * 0.7, 3600 + rnd() * 3000, 0.2, rnd() * 0.6 - 0.3); return b; },
  heartbeat: function () { var b = buf(1.8); [0, 0.9].forEach(function (t) { thump(b, t, 58, 16, 0.9, 0, 0.1); }); return b; },
  midnight: function () { var b = buf(16.5); for (var k = 0; k < 12; k++) gong(b, k * 1.05, 0.5); return b; },
  frogsound: function () { var b = buf(1.4); [0, 0.45, 0.9].forEach(function (t) { voice(b, t, 0.28, 150, "i", 0.7, 0, { to: 105, flutter: 48 }); }); return b; },
  chicks: function () { var b = buf(1.4); for (var k = 0; k < 14; k++) tone(b, rnd() * 1.2, 0.06, 3600 + rnd() * 900, 0.3, rnd() - 0.5, { to: 2900, attack: 0.005, release: 0.02 }); return b; },
  // Broken things
  fan_click: function () { var b = buf(3); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, Math.sin(PI2 * 118 * t) * 0.16, 0); } var lp = lowpass(700); for (i = 0; i < b.l.length; i++) put(b, i, lp(noise()) * 0.5, 0); for (var k = 0; k < 24; k++) { click(b, k * 0.125, 2400, 1, 0.1, 0.012); } return fade(b, 0.1, 0.2); },
  fan_grind: function () { var b = buf(3), bp = bandpass(480, 1.2), bp2 = bandpass(1900, 3); for (var i = 0; i < b.l.length; i++) { var t = i / RATE, m = 0.55 + 0.45 * Math.sin(PI2 * 31 * t); put(b, i, bp(noise()) * m * 1.4 + bp2(noise()) * m * m * 0.9 + Math.sin(PI2 * 93 * t) * 0.15, 0); } return fade(b, 0.3, 0.3); },
  beep_1: function () { var b = buf(0.8); pips(b, 0.05, [0.16]); return b; },
  beep_3: function () { var b = buf(3.2); pips(b, 0.05, [0.16, 0.16, 0.16, -0.75, 0.16, 0.16, 0.16]); return b; },
  beep_12: function () { var b = buf(2); pips(b, 0.05, [0.7, 0.16, 0.16]); return b; },
  beep_fast: function () { var b = buf(2.4); for (var k = 0; k < 20; k++) tone(b, 0.05 + k * 0.11, 0.06, 1000, 0.5, 0, { wave: "square", attack: 0.002, release: 0.005 }); return b; },
  fridge_click: function () { var b = buf(4); [0, 2.2].forEach(function (t) { click(b, t, 1300, 1, 0, 0.04); for (var i = 0; i < at(1.1); i++) { var x = i / RATE; put(b, at(t) + i, (Math.sin(PI2 * 60 * x) + 0.5 * Math.sin(PI2 * 120 * x) + 0.2 * Math.sin(PI2 * 180 * x)) * 0.35 * Math.min(1, x * 20) * Math.min(1, (1.1 - x) * 20), 0); } click(b, t + 1.12, 1000, 0.9, 0, 0.04); }); return b; },
  washer_thump: function () { var b = buf(4), t = 0.1, g = 0.55; while (t < 3.6) { thump(b, t, 62, 14, 1, 0.3 * Math.sin(t * 9), 0.7); thump(b, t + g * 0.4, 90, 22, 0.4, -0.3, 0.8); t += g; g = Math.max(0.17, g * 0.9); } return b; },
  squeal: function () { var b = buf(2.6); for (var k = 0; k < 4; k++) tone(b, k * 0.62, 0.52, 1750, 0.35, 0, { wave: "saw", to: 1980, vib: 0.02, vibRate: 23, attack: 0.08, release: 0.12 }); roomTone(b, 0.4, 220); return b; },
  disk_click: function () { var b = buf(3); for (var i = 0; i < b.l.length; i++) put(b, i, Math.sin(PI2 * 120 * i / RATE) * 0.05, 0); [0.2, 0.55, 0.9, 1.7, 2.05, 2.4].forEach(function (t) { click(b, t, 1900, 1, 0, 0.018); click(b, t + 0.05, 1300, 0.6, 0, 0.02); }); return b; },
  printer_jam: function () { var b = buf(2.4); for (var k = 0; k < 14; k++) { burst(b, k * 0.09, 0.08, 900 + (k % 3) * 300, 2, 0.6, 0); } for (k = 0; k < 90; k++) click(b, 0.8 + rnd() * 1.1, 2500 + rnd() * 3500, 0.7, rnd() * 0.6 - 0.3, 0.01); thump(b, 2, 120, 24, 0.9, 0, 0.7); return b; },
  hum60: function () { var b = buf(3); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, (Math.sin(PI2 * 60 * t) + 0.7 * Math.sin(PI2 * 120 * t) + 0.35 * Math.sin(PI2 * 180 * t) + 0.25 * Math.sin(PI2 * 240 * t) + 0.12 * Math.sin(PI2 * 420 * t)) * 0.35, 0); } return fade(b, 0.05, 0.1); },
  crackle: function () { var b = buf(2.2); for (var k = 0; k < 150; k++) click(b, rnd() * 2, 900 + rnd() * 5000, 0.2 + rnd() * 0.8, rnd() * 0.4 - 0.2, 0.004 + rnd() * 0.02); return b; },
  whistle_vac: function () { var b = buf(2.8), bp = bandpass(900, 0.6); for (var i = 0; i < b.l.length; i++) put(b, i, bp(noise()) * 0.8 + Math.sin(PI2 * 190 * i / RATE) * 0.12, 0); tone(b, 0.2, 2.4, 2350, 0.4, 0, { vib: 0.01, vibRate: 7, attack: 0.3, release: 0.3 }); return fade(b, 0.2, 0.3); },
  gurgle: function () { var b = bubbles(2.8, 0.6); for (var i = 0; i < b.l.length; i++) put(b, i, Math.sin(PI2 * 100 * i / RATE) * 0.12, 0); return b; },
  slowtune: function () { var b = buf(5), t = 0, k = 1; S1.concat(S1).forEach(function (x) { var d = x[1] * 0.42 * k; tone(b, t, d * 0.95, mtof(x[0]) * Math.pow(0.5, (k - 1) * 0.8), 0.4, 0, { wave: "tri", vib: 0.012, vibRate: 1.7, attack: 0.02, release: 0.05, to: mtof(x[0]) * Math.pow(0.5, (k - 1) * 0.8) * 0.97 }); t += d; k *= 1.07; }); return fade(b, 0.01, 0.4); },
  garage: function () { var b = buf(3); engine(b, 0, 2.8, 45, 38, 0.6, 0.8); for (var k = 0; k < 9; k++) { burst(b, 0.4 + k * 0.27, 0.1, 1300, 1.5, 0.9, 0); thump(b, 0.4 + k * 0.27, 140, 30, 0.6, 0, 0.8); } return fade(b, 0.1, 0.3); },
  bell_stuck: function () { var b = buf(3.6); for (var k = 0; k < 6; k++) bell(b, k * 0.5, mtof(k % 2 ? 72 : 76), 0.5, 0, 0.9); return b; },
  amp_pop: function () { var b = buf(2.6); thump(b, 0.1, 80, 25, 1.2, 0, 1); click(b, 0.1, 1500, 1, 0, 0.05); tone(b, 0.4, 2, 120, 0.12, 0, { wave: "saw", attack: 0.3, release: 0.3 }); return b; },
  arcade_glitch: function () { var b = buf(3.6), t = 0; [0, 1].forEach(function () { [72, 76, 79, 84, 83, 79].forEach(function (m) { tone(b, t, 0.13, mtof(m), 0.35, 0, { wave: "square" }); t += 0.15; }); burst(b, t, 0.18, 3000, 0.6, 0.5, 0); tone(b, t, 0.18, 90, 0.4, 0, { wave: "square" }); t += 0.6; }); return b; },
  slowvoice: function () { var b = buf(2.8), t = 0; [["i", 0.4], ["i", 0.35], ["o", 0.6], ["e", 0.4], ["o", 0.7]].forEach(function (x) { voice(b, t, x[1], 58, x[0], 1, 0, { to: 50, size: 0.6, attack: 0.04, release: 0.08 }); t += x[1] + 0.05; }); return b; },
  // Fixing things
  unplug: function () { var b = buf(0.4); click(b, 0, 1200, 0.8, 0, 0.03); thump(b, 0.03, 170, 35, 0.6, 0, 0.5); return b; },
  zap: function () { var b = buf(0.6); for (var k = 0; k < 40; k++) click(b, rnd() * 0.4, 3000 + rnd() * 5000, 0.9, rnd() * 0.6 - 0.3, 0.005); tone(b, 0, 0.4, 120, 0.3, 0, { wave: "saw" }); return b; },
  turnscrew: function () { var b = buf(0.22); for (var k = 0; k < 4; k++) click(b, k * 0.035, 2600, 0.7, 0, 0.01); return b; },
  sol_left: function () { var b = buf(0.35); marimba(b, 0, mtof(60), 0.8, -0.7); return b; },
  sol_down: function () { var b = buf(0.35); marimba(b, 0, mtof(64), 0.8, -0.2); return b; },
  sol_up: function () { var b = buf(0.35); marimba(b, 0, mtof(67), 0.8, 0.2); return b; },
  sol_right: function () { var b = buf(0.35); marimba(b, 0, mtof(72), 0.8, 0.7); return b; },
  hiss: function () { var b = buf(0.6), hp = highpass(3500); for (var i = 0; i < b.l.length; i++) put(b, i, hp(noise()) * 0.6, 0); return fade(b, 0.05, 0.15); },
  puff: function () { var b = buf(0.45); burst(b, 0, 0.4, 2200, 0.5, 1, 0, function (x) { return Math.sin(Math.PI * Math.sqrt(x)); }); return b; },
  works: function () { var b = buf(1.6); [60, 67, 72, 76].forEach(function (m, k) { marimba(b, k * 0.1, mtof(m), 0.6, 0); }); bell(b, 0.45, mtof(84), 0.4, 0, 1.1); return b; },
  // Music, all original
  theme: function () { return theme(false); },
  theme_night: function () { return theme(true); },
  radio: function () { var lead = tune([[64, 0.5], [67, 0.5], [69, 1], [67, 0.5], [64, 0.5], [62, 1], [60, 0.5], [62, 0.5], [64, 1], [69, 0.5], [71, 0.5], [72, 1.5], [71, 0.5], [69, 1], [67, 1], [64, 0.5], [62, 0.5], [60, 2]], 104, "pluck", 1.1, 1, 0.25), low = tune([[45, 1], [52, 1], [48, 1], [55, 1], [41, 1], [48, 1], [43, 1], [50, 1], [45, 1], [52, 1], [43, 1], [50, 1], [48, 1], [43, 1], [36, 1]], 104, "piano", 0.7, 1, -0.2), b = mix(lead, low, 0.9); for (var k = 0; k < 15; k++) { burst(b, k * 0.577 + 0.288, 0.08, 4500, 0.6, 0.12, 0.3); thump(b, k * 0.577, 60, 14, 0.3, 0, 0.2); } return b; },
  hymn: function () { return tune([[[53, 60, 69], 1.5], [[53, 60, 70], 0.5], [[52, 60, 72], 2], [[50, 58, 74], 1], [[53, 60, 72], 1], [[48, 58, 70], 2], [[50, 57, 69], 1], [[46, 58, 70], 1], [[48, 60, 72], 1.5], [[48, 58, 67], 0.5], [[41, 57, 65], 3]], 84, "organ", 0.8, 1); },
  // Places and the truck, looped
  eng0: function () { return engineLoop(24, 0.35); }, eng1: function () { return engineLoop(36, 0.4); }, eng2: function () { return engineLoop(47, 0.45); }, eng3: function () { return engineLoop(60, 0.5); }, eng4: function () { return engineLoop(75, 0.55); },
  road_paved: function () { return loopify(asphalt(5, 0.6), 1); },
  road_gravel: function () { var b = asphalt(5, 0.3); gravel(b, 0, 4.9, 110, 0.6); return loopify(b, 1); },
  road_wet: function () { var b = buf(5), h = highpass(2200), g = highpass(2000); for (var i = 0; i < b.l.length; i++) { b.l[i] = h(noise()) * 0.4; b.r[i] = g(noise()) * 0.4; } return loopify(mix(b, asphalt(5, 0.4), 0.8, 0), 1); },
  amb_city: function () { var b = buf(9), i; roomTone(b, 0.5, 180); for (i = 0; i < 3; i++) { var c = asphalt(3, 0.25); fade(c, 1.3, 1.4); b = mix(b, c, 1, i * 2.8); } carHorn(b, 5.2, 0.15, 0.02, 0.8, 380); chirps(b, 0, 8, 0.01); return loopify(b, 1); },
  amb_rain: function () { var b = rainy(9, 0.2); for (var k = 0; k < 7; k++) { sweep(b, k * 1.28, 0.4, 700, 1300, 2, 0.35, -0.3); sweep(b, k * 1.28 + 0.62, 0.4, 1300, 700, 2, 0.35, 0.3); } return loopify(b, 1); },
  amb_fog: function () { var b = buf(10); roomTone(b, 0.4, 150); tone(b, 2, 2.2, 92, 0.25, -0.6, { wave: "saw", attack: 0.4, release: 0.7 }); tone(b, 7.5, 1, 1175, 0.012, 0.7, { attack: 0.02, release: 0.7 }); return loopify(b, 1); },
  amb_wind: function () { return loopify(windy(9, 0.5, 380), 1); },
  amb_snow: function () { return loopify(windy(9, 0.25, 300), 1); },
  amb_country: function () { var b = windy(10, 0.12, 420); birds(b, 9, 13, 0.07); chirps(b, 0, 8.8, 0.012); voice(b, 6.4, 1.1, 128, "u", 0.05, 0.7, { to: 145, attack: 0.2, release: 0.4, size: 0.8 }); return loopify(b, 1); },
  amb_town: function () { var b = buf(10); roomTone(b, 0.2, 260); birds(b, 9, 11, 0.06); engine(b, 0, 10, 57, 57, 0.035, 0.6); bark(b, 5.6, 270, 0.05, -0.8); bark(b, 5.95, 270, 0.05, -0.8); return loopify(b, 1); },
  amb_garage: function () { var b = buf(9); roomTone(b, 0.25, 200); for (var t = 0.5; t < 8; t += 2.1) { bell(b, t, 1800, 0.03, 0.6, 0.4); } click(b, 3.3, 2000, 0.1, -0.5, 0.02); return loopify(b, 1); }
};
var MAKERS = M;
var SOUND_NAMES = Object.keys(MAKERS);
var LEVEL = { click: 0.3, tick: 0.5, page: 0.4, good: 0.6, bad: 0.45, coins: 0.5, gps_left: 0.7, gps_right: 0.7, gps_ahead: 0.6, gps_new: 0.55, ping: 0.6, lock: 0.65, signal: 0.35, light_red: 0.6, light_green: 0.55, brake: 0.4, skid: 0.55, start_engine: 0.6, stop_engine: 0.5, horn_truck: 0.6, horn_music: 0.6, siren: 0.6, backup: 0.5, step_path: 0.5, step_gravel: 0.55, step_wood: 0.65,
  windchime: 0.6, bush: 0.5, knock_soft: 0.3, answer: 0.55, baby: 0.6, alarm: 0.45, bees: 0.5, hum60: 0.6, squeal: 0.4, beep_1: 0.45, beep_3: 0.45, beep_12: 0.45, beep_fast: 0.4, crackle: 0.5, whistle_vac: 0.5, hiss: 0.5, puff: 0.5, theme: 0.55, theme_night: 0.45, radio: 0.4, hymn: 0.5,
  eng0: 0.3, eng1: 0.34, eng2: 0.38, eng3: 0.42, eng4: 0.45, road_paved: 0.12, road_gravel: 0.3, road_wet: 0.16, amb_city: 0.14, amb_rain: 0.17, amb_fog: 0.16, amb_wind: 0.2, amb_snow: 0.13, amb_country: 0.14, amb_town: 0.13, amb_garage: 0.09 };
// For the sound list: [sound, what it means]
var GUIDE = [["gps_left", "Turn left at the next corner"], ["gps_right", "Turn right at the next corner"], ["gps_ahead", "Go straight on"], ["gps_new", "A new way: you left the route"], ["ping", "The house: it comes from the side where the house is, and gets faster as you come near"], ["lock", "You are right at the house: stop here"],
  ["light_red", "A red light: stop"], ["light_green", "Green: go"], ["signal", "Your turn signal is on"], ["horn_car", "A car pulls out: slow down"], ["clunk", "A pothole on that side: steer away from it"], ["bikebell", "A bicycle on that side: give it room"], ["siren", "An ambulance: pull over to the right"], ["gravel_slide", "You are sliding to that side: steer the other way"],
  ["windchime", "The way to the door: go toward the chimes"], ["bush", "That is not the path"], ["hiss", "Dust: clean on that side"], ["coins", "Money"], ["badge", "You earned a badge"]];
var LOOPS = ["eng0", "eng1", "eng2", "eng3", "eng4", "road_paved", "road_gravel", "road_wet", "amb_city", "amb_rain", "amb_fog", "amb_wind", "amb_snow", "amb_country", "amb_town", "amb_garage"];

function normalize(b, peak) { var m = 0; for (var i = 0; i < b.l.length; i++) m = Math.max(m, Math.abs(b.l[i]), Math.abs(b.r[i])); if (m > 0) { var k = peak / m; for (var j = 0; j < b.l.length; j++) { b.l[j] *= k; b.r[j] *= k; } } return b; }
function make(name) { seed = 12345 + name.length * 977 + name.charCodeAt(0) * 31; var b = (MAKERS[name] || MAKERS.click)(); return normalize(b, LEVEL[name] || 0.8); }
// A short tone that tells a height: how fast you go, or how far a screw is turned.
function windTone(pos) { var b = buf(0.08), f = 330 * Math.pow(2, pos * 2); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, Math.sin(PI2 * f * t) * Math.min(1, t / 0.005) * Math.min(1, (0.08 - t) * 60) * 0.3, 0); } return b; }
function wavBytes(b) {
  var n = b.l.length, out = new Uint8Array(44 + n * 6), v = new DataView(out.buffer);
  var w = function (o, s) { for (var i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 6, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true); w(36, "data"); v.setUint32(40, n * 6, true);
  for (var i = 0, o = 44; i < n; i++) for (var c = 0; c < 2; c++) { var x = Math.max(-1, Math.min(1, (c ? b.r : b.l)[i])), s = Math.round(x * 8388607); if (s < 0) s += 16777216; out[o++] = s & 255; out[o++] = (s >> 8) & 255; out[o++] = (s >> 16) & 255; }
  return out;
}
var LOOP_SECONDS = { amb_fog: 9, amb_country: 9, amb_town: 9 }; LOOPS.forEach(function (l) { if (!LOOP_SECONDS[l]) LOOP_SECONDS[l] = l.indexOf("amb") === 0 ? 8 : 4; });
return { LOOP_SECONDS: LOOP_SECONDS, RATE: RATE, SOUND_NAMES: SOUND_NAMES, LOOPS: LOOPS, GUIDE: GUIDE, make: make, windTone: windTone, wavBytes: wavBytes };
}
var KKS = KnockKnockSounds();
if (typeof module !== "undefined") module.exports = KKS;
