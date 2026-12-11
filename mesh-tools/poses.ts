// Solves the behaviour's pose tables for public/mesh/rig.json and writes public/mesh/poses.json
// (see bakePoses in src/lib/character/behaviour.ts). Run it after the rig or those poses change;
// `yarn check:rig` fails while the file is out of date.
import { writeFileSync } from "node:fs";
import { bakePoses } from "../src/lib/character/behaviour.ts";
import { posesToJson } from "../src/lib/character/poseTables.ts";
import { rig } from "./rigFile.ts";
const text = JSON.stringify(posesToJson(bakePoses(rig)));
writeFileSync(new URL("../public/mesh/poses.json", import.meta.url), text);
console.log(`poses.json: ${Math.round(text.length / 1024)} KB`);
