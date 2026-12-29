// SPDX-License-Identifier: AGPL-3.0-or-later
// Knock Knock Routes: the voices, the three maps, the weather, what can happen on the road, the
// workshop's upgrades and the badges.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
var KKT = (function () {
var ROLES = [
  { id: "narrator", name: "The narrator", voice: "en_US-ryan-high", pitch: 1, rate: 1 },
  { id: "gps", name: "Penny, the GPS", voice: "en_US-kristin-medium", pitch: 1.1, rate: 1.1 },
  { id: "boss", name: "Dot, the dispatcher", voice: "en_US-lessac-medium", pitch: 0.95, rate: 1.05 },
  { id: "m1", name: "Men, voice one", voice: "en_US-joe-medium", pitch: 0.8, rate: 1 },
  { id: "m2", name: "Men, voice two", voice: "en_US-hfc_male-medium", pitch: 0.95, rate: 1 },
  { id: "w1", name: "Women, voice one", voice: "en_US-hfc_female-medium", pitch: 1.2, rate: 1.05 },
  { id: "w2", name: "Women, voice two", voice: "en_US-amy-medium", pitch: 1.05, rate: 0.95 },
  { id: "old", name: "Older folks", voice: "en_GB-alan-medium", pitch: 0.7, rate: 0.95 }
];
var PIPER_VOICES = [["en_US-ryan-high", "Ryan, United States"], ["en_US-kristin-medium", "Kristin, United States"], ["en_US-lessac-medium", "Lessac, United States"], ["en_US-joe-medium", "Joe, United States"],
  ["en_US-hfc_male-medium", "Hal, United States"], ["en_US-hfc_female-medium", "Faith, United States"], ["en_US-amy-medium", "Amy, United States"], ["en_US-norman-medium", "Norman, United States"],
  ["en_US-john-medium", "John, United States"], ["en_GB-alan-medium", "Alan, England"], ["en_GB-cori-high", "Cori, England"], ["en_GB-northern_english_male-medium", "Northern English man"]];

// The maps are grids. down: the roads that run north and south, from west to east. across: the roads
// that run east and west, from south to north. block: meters between two corners. gears: miles an hour.
var MAPS = {
  city: { name: "Lantern City", block: 220, gears: [0, 15, 25, 35], lights: 0.4, depot: [2, 2],
    down: ["First Avenue", "Cherry Avenue", "Market Avenue", "Union Avenue", "Harbor Avenue", "Lantern Avenue"], across: ["Water Street", "Baker Street", "Clock Street", "Piano Street", "Garden Street", "Hill Street"], gravel: [],
    hazards: ["cat", "carout", "potholeL", "potholeR", "bike", "ambulance", "bottle"] },
  rural: { name: "Willow County", block: 380, gears: [0, 15, 25, 40, 55], lights: 0, depot: [2, 2],
    down: ["Old Mill Road", "Creek Road", "Church Road", "Pine Road", "Quarry Road"], across: ["River Road", "County Road 5", "Highway 12", "Meadow Lane", "Ridge Road"], gravel: ["Old Mill Road", "Creek Road", "Pine Road", "Quarry Road", "Meadow Lane", "Ridge Road"],
    hazards: ["deer", "tractor", "potholeL", "potholeR", "driftL", "driftR", "cows", "geese"] },
  town: { name: "Maplewood", block: 240, gears: [0, 15, 25, 35], lights: 0.25, depot: [1, 2],
    down: ["Elm Drive", "Oak Drive", "Birch Drive", "Willow Drive", "Aspen Drive"], across: ["School Lane", "Park Lane", "Station Road", "Mill Lane", "Lake Road"], gravel: [],
    hazards: ["ball", "carout", "garbage", "potholeL", "potholeR", "bike", "dog"] }
};
// need: the key that helps. "slow" is the Down arrow or Space. side: where you hear it.
var HAZARDS = {
  cat: { snd: "cat", side: 0, need: "slow", say: "A cat runs into the street!", good: "The cat strolls off, as if it owned the street.", bad: "You swerve hard. The cat is fine, and very offended." },
  carout: { snd: "horn_car", side: 0, need: "slow", say: "A car pulls out in front of you!", good: "You let it in. The driver waves.", bad: "Bumpers kiss. Nobody is hurt, but everything in the back slides." },
  potholeL: { snd: "clunk", side: -0.9, need: "right", say: "Pothole on the left!", good: "You steer around it.", bad: "Straight through the pothole. Everything in the back jumps." },
  potholeR: { snd: "clunk", side: 0.9, need: "left", say: "Pothole on the right!", good: "You steer around it.", bad: "Straight through the pothole. Everything in the back jumps." },
  bike: { snd: "bikebell", side: 0.9, need: "left", say: "A bicycle on the right!", good: "You give the bicycle plenty of room.", bad: "Much too close. The rider stops in time, and gives you a talking to." },
  ambulance: { snd: "siren", side: -0.4, need: "right", say: "An ambulance behind you! Pull over to the right!", good: "It rushes past. Somebody is glad that you moved over.", bad: "The ambulance has to squeeze past you. Listen for it next time." },
  bottle: { snd: "glassbreak", side: -0.8, need: "right", say: "Broken glass on the left!", good: "You steer around the glass.", bad: "The tires crunch over the glass. They hold, just." },
  deer: { snd: "hooves", side: 0, need: "slow", say: "Deer on the road!", good: "Three deer cross. The last one looks back at you.", bad: "You swerve onto the grass. The deer are fine. The mail is all over the truck." },
  cows: { snd: "cow", side: 0, need: "slow", say: "Cows on the road!", good: "You wait. The cows take their time. Cows always do.", bad: "You stop with your bumper against a fence post. The cow keeps chewing." },
  geese: { snd: "geese", side: 0, need: "slow", say: "Geese crossing!", good: "Eleven geese cross in a line. Then one goes back, because it forgot something.", bad: "The geese scatter, honking, and one of them pecks your truck." },
  tractor: { snd: "tractor", side: 0, need: "slow", say: "A slow tractor ahead!", good: "You slow down, and the farmer waves you past.", bad: "You brake so late that the seat belt hugs you." },
  driftL: { snd: "gravel_slide", side: -0.9, need: "right", say: "You are sliding to the left!", good: "You steer back to the middle.", bad: "Two wheels go into the ditch, and out again." },
  driftR: { snd: "gravel_slide", side: 0.9, need: "left", say: "You are sliding to the right!", good: "You steer back to the middle.", bad: "Two wheels go into the ditch, and out again." },
  ball: { snd: "ball", side: 0, need: "slow", say: "A ball rolls into the street!", good: "A child comes running after it. Good thing that you stopped.", bad: "You swerve around it, and your tools fly around the truck." },
  garbage: { snd: "backup", side: 0.8, need: "left", say: "A garbage truck on the right!", good: "You go around it. The crew salutes.", bad: "You scrape a trash can. It rolls away, down the hill." },
  dog: { snd: "bark", side: 0, need: "slow", say: "A dog on the road!", good: "The dog sits down and wags its tail at you. Then it goes home.", bad: "You swerve into a hedge. The dog brings you a stick." }
};
var WEATHER = {
  clear: { name: "clear", grip: 1, text: { city: "A clear night, and hardly any wind.", rural: "A blue sky, and birds on every wire.", town: "A sunny day. Somebody is mowing a lawn." } },
  rain: { name: "rain", grip: 0.7, text: { city: "Rain drums on the windshield. The streets are slippery.", rural: "Rain, and the dirt roads turn to mud. Brake early.", town: "Steady rain. Brake a little earlier today." } },
  fog: { name: "fog", grip: 0.9, text: { city: "Thick fog rolls in from the harbor. You are used to going by ear.", rural: "Fog lies over the fields.", town: "Morning fog." } },
  snow: { name: "snow", grip: 0.6, text: { rural: "Snow. The whole county is quiet, and the roads are slick." } },
  wind: { name: "wind", grip: 0.85, text: { rural: "A strong wind pushes at the truck.", city: "The wind howls between the houses." } }
};
var SKY = { city: ["clear", "clear", "rain", "fog", "wind"], rural: ["clear", "clear", "rain", "snow", "wind"], town: ["clear", "clear", "clear", "rain"] };

// [id, name, prices of each level, what it does]
var SHOP = [
  ["brakes", "Better brakes", [60, 150], "You stop sooner, and you have more time when something is in the road."],
  ["tires", "All-weather tires", [70, 160], "Rain, snow and gravel bother you less."],
  ["springs", "Soft springs", [50, 130], "Bumps do less harm to what you carry."],
  ["engine", "Stronger engine", [80, 180], "The truck gets up to speed faster."],
  ["gps", "Smarter GPS", [40, 120], "Penny tells you about turns and red lights earlier."],
  ["shelves", "More shelves", [90, 200], "One more stop on every shift, so more pay."],
  ["bag", "Heat bag", [75], "Hot food stays hot longer, so being late costs less."],
  ["tools", "Bigger toolkit", [50, 120, 220], "Opens harder repair jobs, which pay more."],
  ["radio", "Truck radio", [45], "Plays your own music when a shift starts, and between stops."],
  ["horn", "Musical horn", [30], "Press H on the road, and the whole block knows that you are here."],
  ["freshener", "A pine tree air freshener", [10], "It does nothing. It smells wonderful."]
];
var PAINTS = [["red", "Fire engine red"], ["blue", "Midnight blue"], ["green", "Forest green"], ["yellow", "Sunshine yellow"], ["purple", "Grape purple"], ["white", "Milk truck white"]];
var BADGES = [
  ["first", "First Knock", "finish your first stop"], ["shift", "Clocked Out", "finish a whole shift"], ["three", "Jack of All Routes", "finish a shift in all three jobs"], ["smooth", "Smooth as Butter", "finish a shift without one bump"],
  ["ontime", "Right on the Dot", "finish a midnight shift with everything on time"], ["park", "Perfect Parker", "stop right at the door 10 times"], ["riddle5", "Riddle Solver", "solve 5 riddles"], ["riddle20", "Riddle Master", "solve 20 riddles"],
  ["memory", "Mind Like a Map", "put 10 parcels in exactly the right spot"], ["clock", "The Last Stroke of Midnight", "solve the mystery of the brass parcels"], ["friend", "First Friend", "make a good friend in Willow County"], ["routes", "Every Road", "open every mail route"],
  ["supper", "Harvest Supper", "become good friends with the whole county"], ["fix5", "Handy", "fix 5 things"], ["fixall", "Can Fix Anything", "fix every kind of thing there is"], ["ear", "Golden Ear", "find the fault 5 times in a row, on the first try"],
  ["tools", "Full Toolbox", "buy the biggest toolkit"], ["rich", "Rainy Day Money", "have 500 dollars at once"], ["storm", "Neither Rain nor Snow", "finish a shift in the rain or the snow"], ["fifty", "Fifty Doors", "knock on 50 doors"]
];
return { ROLES: ROLES, PIPER_VOICES: PIPER_VOICES, MAPS: MAPS, HAZARDS: HAZARDS, WEATHER: WEATHER, SKY: SKY, SHOP: SHOP, PAINTS: PAINTS, BADGES: BADGES };
})();
if (typeof module !== "undefined") module.exports = KKT;
