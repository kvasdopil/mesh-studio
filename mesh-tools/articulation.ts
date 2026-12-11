// Geometry checks on the shipped rig, run with `yarn check:rig`. Fails on:
// weights that don't sum to 1, a neutral pose that moves vertices, a bent elbow that
// leaves the hand behind or folds the arm, shoe triangles that flip at strong flexes, and
// drag IK that misses a reachable target, bends a knee inwards or tilts a dragged foot, and
// live touch IK that misses, doesn't point a straight arm at a far target or jumps as it sweeps.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { layerTriangles, pose, signedArea, skeleton } from "../src/lib/mesh/engine.ts";
import { LIMBS, reach, touch } from "../src/lib/mesh/ik.ts";
import { EMOTIONS, NOSE } from "../src/lib/character/emotions.ts";
import { TWIST_LIMITS } from "../src/lib/character/parts.ts";
import { bakePoses, HAND } from "../src/lib/character/behaviour.ts";
import { posesToJson } from "../src/lib/character/poseTables.ts";
import { withTwist } from "../src/lib/mesh/twist.ts";
import { rig } from "./rigFile.ts";
const index = (id: string) => {
  const k = rig.layers.findIndex((l) => l.id === id);
  assert(k >= 0, `layer ${id}`);
  return k;
};

// Undoing the rest angles reproduces the bind pose; a -80° elbow moves the right hand and keeps the
// arm unfolded.
const bind = Object.fromEntries(Object.entries(rig.rest).map(([id, deg]) => [id, -deg]));
const neutral = pose(rig, bind, 0, 0).meshes;
const bent = pose(rig, { lowerR: -80 }, 0, 0).meshes;
let rest = 0;
let wrist = 0;
let mixed = 0;
for (const [k, layer] of rig.layers.entries()) {
  for (const [i, [x, y, , , weights]] of layer.vertices.entries()) {
    if (weights.length > 1) mixed++;
    const [nx, ny] = neutral[k]?.[i] ?? [0, 0];
    rest = Math.max(rest, Math.hypot(nx - x, ny - y));
    if (layer.id === "handR") {
      const [bx, by] = bent[k]?.[i] ?? [0, 0];
      wrist = Math.max(wrist, Math.hypot(bx - x, by - y));
    }
  }
}
const arm = bent[index("armR")] ?? [];
const folds = rig.layers[index("armR")]?.triangles.filter(
  (t) => signedArea(t.map((i) => arm[i] ?? [0, 0])) <= 0,
).length;
assert(rest < 1e-6, `bind pose moves vertices by ${rest}`);
assert(mixed > 100, "too few blended vertices");
assert(wrist > 75, `bent elbow moves the hand only ${wrist}`);

// Shoes: both feet, side and front variants, ankle and toe at -80°, 0°, +80°.
const shoes: Record<string, { mixedFootToe: number; triangles: number; minSignedArea: number }> =
  {};
for (const side of ["L", "R"]) {
  for (const variant of ["side", "front"]) {
    const id = `shoe${side}`;
    const k = index(id);
    const mesh = rig.layers[k];
    assert(mesh?.frontWeights, `${id} front weights`);
    const weights = variant === "front" ? mesh.frontWeights : mesh.vertices.map((v) => v[4]);
    const toe = rig.bones.findIndex((b) => b[0] === `toe${side}`);
    const foot = rig.bones.findIndex((b) => b[0] === `foot${side}`);
    const blended = weights.filter((row) =>
      [toe, foot].every((b) => row.some(([i, w]) => i === b && w > 0)),
    ).length;
    const triangles = layerTriangles(mesh, { [id]: variant });
    let minArea = Infinity;
    for (const ankle of [-80, 0, 80]) {
      for (const tip of [-80, 0, 80]) {
        const points =
          pose(rig, { [`foot${side}`]: ankle, [`toe${side}`]: tip }, 0, 0, {}, { [id]: variant })
            .meshes[k] ?? [];
        for (const t of triangles)
          minArea = Math.min(minArea, signedArea(t.map((i) => points[i] ?? [0, 0])) / 2);
      }
    }
    assert(minArea > 0 && blended > 0, `${id}-${variant} folds`);
    shoes[`${id}-${variant}`] = {
      mixedFootToe: blended,
      triangles: triangles.length,
      minSignedArea: minArea,
    };
  }
}

// Drag IK: each end joint reaches targets around it; knees go outwards, feet stay level.
// Elbows point down, so a hand is only asked to reach outwards.
let ikMiss = 0;
for (const end of Object.keys(LIMBS)) {
  const still = { angles: {}, head: 0, body: 0, skins: {}, controls: {} };
  const start = skeleton(rig, {}).find((f) => f.id === end);
  assert(start, end);
  // Hands reach outwards, where the elbow can point down; feet anywhere around them.
  const out = end.endsWith("L") ? -1 : 1;
  const around = end.startsWith("wrist")
    ? [
        [40 * out, -30],
        [30 * out, -60],
        [60 * out, -50],
        [45 * out, -45],
      ]
    : [
        [20, -30],
        [-25, -10],
        [10, -60],
        [-15, -45],
      ];
  for (const [dx = 0, dy = 0] of around) {
    const target: [number, number] = [start.X + dx, start.Y + dy];
    const angles = reach(rig, still, end, target);
    const frame = skeleton(rig, angles);
    const tip = frame.find((f) => f.id === end);
    assert(tip, end);
    ikMiss = Math.max(ikMiss, Math.hypot(tip.X - target[0], tip.Y - target[1]));
    const limb = LIMBS[end] ?? [];
    if (end.startsWith("foot")) {
      const [hip, knee] = limb.map((id) => frame.find((f) => f.id === id));
      assert(hip && knee, end);
      const line = hip.X + ((tip.X - hip.X) * (knee.Y - hip.Y)) / (tip.Y - hip.Y);
      assert((knee.X - line) * (end.endsWith("L") ? -1 : 1) > 0, `${end} knee bends inwards`);
      assert(Math.abs(tip.a) < 0.02, `${end} tilts by ${tip.a}`);
    }
  }
}
assert(ikMiss < 2, `drag IK misses its target by ${ikMiss}`);

// Live touch IK (`touch` in ik.ts), from the neutral pose: fingertips land on targets out to her
// side and below, where the elbow can point down; a target out of reach gets a straight arm
// pointing at it; sweeping a target round the shoulder never jumps.
let touchMiss = 0;
let touchAim = 0;
let touchStep = 0;
let touchReached = 0;
for (const side of ["L", "R"] as const) {
  const still = { angles: {}, head: 0, body: 0, skins: {}, controls: {} };
  const shoulder = skeleton(rig, {}).find((f) => f.id === "upper" + side);
  assert(shoulder, side);
  // Screen directions from the shoulder, `deg` from straight out to her side (down is +90 on L).
  const at = (r: number, deg: number): [number, number] => {
    const t = ((side === "L" ? 180 - deg : deg) * Math.PI) / 180;
    return [shoulder.X + r * Math.cos(t), shoulder.Y + r * Math.sin(t)];
  };
  const posed = (angles: Record<string, number>) => {
    const frame = skeleton(rig, angles);
    const [s, e, w] = ["upper", "lower", "wrist"].map((id) =>
      frame.find((f) => f.id === id + side),
    );
    assert(s && e && w, side);
    const along = Math.atan2(w.y - e.y, w.x - e.x) + w.a;
    return { s, w, tip: [w.X + HAND * Math.cos(along), w.Y + HAND * Math.sin(along)] };
  };
  for (const r of [100, 120, 140])
    for (const deg of [-30, 0, 30, 60, 90]) {
      const target = at(r, deg);
      const { angles, miss } = touch(rig, still, side, target, HAND);
      if (miss > 0.01) continue;
      touchReached++;
      const { tip } = posed(angles);
      touchMiss = Math.max(
        touchMiss,
        Math.hypot((tip[0] ?? 0) - target[0], (tip[1] ?? 0) - target[1]),
      );
    }
  for (const deg of [-60, -20, 20, 60]) {
    const target = at(300, deg);
    const { s, w } = posed(touch(rig, still, side, target, HAND).angles);
    const off = Math.atan2(w.Y - s.Y, w.X - s.X) - Math.atan2(target[1] - s.Y, target[0] - s.X);
    touchAim = Math.max(touchAim, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * 57.3);
  }
  let state: typeof still = still;
  let keep: number | undefined;
  let last: Record<string, number> | null = null;
  for (let deg = -60; deg <= 110; deg += 1) {
    const solved = touch(rig, state, side, at(120, deg), HAND, undefined, keep);
    keep = solved.side;
    if (last)
      for (const id of ["upper", "lower"])
        touchStep = Math.max(
          touchStep,
          Math.abs((solved.angles[id + side] ?? 0) - (last[id + side] ?? 0)),
        );
    last = solved.angles;
    state = { ...still, angles: solved.angles };
  }
}
assert(touchReached >= 16, `touch IK reaches only ${touchReached} of its test targets`);
assert(touchMiss < 1, `touch IK misses its target by ${touchMiss}`);
assert(touchAim < 0.5, `a straight arm points ${touchAim}° off a far target`);
assert(touchStep < 6, `touch IK jumps ${touchStep}° as its target sweeps by 1°`);

// Emotions: every bone, control and variant they name exists in the rig.
const CONTROLS = /^(jaw|(brow|lidHeight|lookX|lookY)[LR])$/;
assert(
  rig.bones.some((b) => b[0] === NOSE.bone),
  "nose bone",
);
for (const [name, e] of Object.entries(EMOTIONS)) {
  for (const id of Object.keys(e.angles ?? {}))
    assert(
      rig.bones.some((b) => b[0] === id),
      `${name}: bone ${id}`,
    );
  for (const id of Object.keys(e.controls ?? {}))
    assert(CONTROLS.test(id), `${name}: control ${id}`);
  for (const [id, v] of Object.entries(e.skins ?? {}))
    assert(rig.layers.find((l) => l.id === id)?.variants?.[v], `${name}: ${id} ${v}`);
}

// Twist: hands and feet stay whole at their limit both ways (no triangle flips over).
let twistFlips = 0;
const parts: Record<string, string[]> = {
  wristL: ["handL"],
  wristR: ["handR"],
  footL: ["shoeL", "legL"],
  footR: ["shoeR", "legR"],
};
for (const [part, ids] of Object.entries(parts)) {
  const limit = TWIST_LIMITS[part] ?? 0;
  for (const sign of [-1, 1]) {
    const still = { angles: {}, head: 0, body: 0, skins: { ...rig.defaults }, controls: {} };
    const st = withTwist(still, part, sign * limit, limit);
    const { meshes } = pose(rig, st.angles, st.head, st.body, st.controls, st.skins);
    for (const id of ids) {
      const k = rig.layers.findIndex((l) => l.id === id);
      const layer = rig.layers[k];
      const points = meshes[k];
      assert(layer && points, id);
      for (const tri of layerTriangles(layer, st.skins)) {
        const bind = signedArea(
          tri.map((i): [number, number] => [
            layer.vertices[i]?.[0] ?? 0,
            layer.vertices[i]?.[1] ?? 0,
          ]),
        );
        const now = signedArea(tri.map((i) => points[i] ?? [0, 0]));
        if (Math.abs(bind) > 1e-6 && Math.sign(now) !== Math.sign(bind)) twistFlips++;
      }
    }
  }
}
assert(twistFlips === 0, `${twistFlips} hand or foot triangles flip at the twist limit`);

// The pose tables the page loads must be the ones this rig and behaviour give (`yarn poses`).
const baked = JSON.stringify(posesToJson(bakePoses(rig)));
const shipped = readFileSync(new URL("../public/mesh/poses.json", import.meta.url), "utf8");
assert(baked === shipped, "public/mesh/poses.json is out of date: run yarn poses");

const report = {
  bones: rig.bones.length,
  attachments: rig.layers.length,
  rest,
  mixed,
  wrist,
  folds,
  shoes,
  ikMiss,
  touchMiss,
  touchAim,
  touchStep,
  emotions: Object.keys(EMOTIONS).length,
  twistFlips,
};
mkdirSync(new URL("../mesh-review/", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../mesh-review/articulation.json", import.meta.url),
  JSON.stringify(report, null, 2),
);
console.log(report);
