// SPDX-License-Identifier: AGPL-3.0-or-later
// Knock Knock Routes: makes every sound as an uncompressed 24-bit, 48,000 Hz stereo WAV file,
// in the background, so the game never has to wait. Usage: gjs makesounds.js <sound folder> <www folder>
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
const { GLib } = imports.gi;
const [dir, www] = ARGV;
const [, bytes] = GLib.file_get_contents(GLib.build_filenamev([www, "sounds.js"]));
const KKS = (0, eval)(new TextDecoder().decode(bytes) + "\n;KKS");
GLib.mkdir_with_parents(dir, 0o755);
// The ones heard first come first.
const order = ["click", "good", "theme", "horn_truck", "page", "truckdoor", "start_engine", "eng0", "eng1", "eng2", "road_paved", "amb_city", "ping", "gps_left", "gps_right", "windchime", "step_path", "step_wood", "knock", "answer"].concat(KKS.SOUND_NAMES).filter((n, i, a) => a.indexOf(n) === i);
for (const n of order) {
  const path = GLib.build_filenamev([dir, n + ".wav"]);
  if (!GLib.file_test(path, GLib.FileTest.EXISTS)) { GLib.file_set_contents(path + ".part", KKS.wavBytes(KKS.make(n))); GLib.rename(path + ".part", path); }
}
