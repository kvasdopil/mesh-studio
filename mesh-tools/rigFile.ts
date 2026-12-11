// The generated rig, public/mesh/rig.json, for the scripts here.
import { readFileSync } from "node:fs";
import { parseRig } from "../src/lib/mesh/rig.ts";

export const rig = parseRig(
  JSON.parse(readFileSync(new URL("../public/mesh/rig.json", import.meta.url), "utf8")),
);
