# SPDX-License-Identifier: AGPL-3.0-or-later
# Knock Knock Routes. Copyright (C) 2026 Carol and Josh (jhdrummer3).
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core, libsoup_3, glib-networking
, gsettings-desktop-schemas, python3, espeak-ng, procps, piper-tts }:

stdenv.mkDerivation {
  pname = "knock-knock-routes";
  version = "1.0.1";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection ];
  buildInputs = [ gjs gtk3 at-spi2-core libsoup_3 glib-networking gsettings-desktop-schemas
    gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good ];
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/knock-knock-routes
    mkdir -p $d/www $d/linux $out/bin
    cp www/town.js www/midnight.js www/county.js www/repairs.js www/sounds.js www/road.js www/game.js www/draw.js $d/www/
    cp linux/main.js linux/makesounds.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/knock-knock-routes <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/knock-knock-routes
    install -Dm644 data/org.sona.KnockKnockRoutes.desktop $out/share/applications/org.sona.KnockKnockRoutes.desktop
    install -Dm644 data/org.sona.KnockKnockRoutes.svg $out/share/icons/hicolor/scalable/apps/org.sona.KnockKnockRoutes.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps gjs ]} --set-default BP_PIPER ${piper-tts}/bin/piper)
  '';
  meta = {
    description = "Knock Knock Routes: drive by ear, knock on doors and meet people. Midnight courier, country mail and repairs. An accessible audio game";
    license = lib.licenses.agpl3Plus;
    mainProgram = "knock-knock-routes";
    platforms = lib.platforms.linux;
  };
}
