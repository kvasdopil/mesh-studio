// Linear blend skinning in bind-space coordinates; angles are local FK rotations.
// Pure functions: runs in the browser and in Node (mesh-tools/articulation.ts).
import type { Layer, Rig } from "./rig.ts";

export type Point = [number, number];
type Numbers = Partial<Record<string, number>>;
type Strings = Partial<Record<string, string>>;
export type Frame = {
  id: string;
  x: number;
  y: number;
  X: number;
  Y: number;
  a: number;
  c: number;
  s: number;
};

// Rigs without per-vertex depth (before mesh-studio-4) turn on these constants.
const facialDepth = (x: number, y: number) =>
  8 + 16 * Math.exp(-((x - 192) ** 2 / 480 + (y - 119) ** 2 / 680));
const layerDepth = (layer: Layer, x: number, y: number) => {
  if (layer.face || layer.id === "head") return facialDepth(x, y);
  if (layer.id === "hair" || layer.strand) return -9;
  return layer.id === "body" ? 10 : 4;
};

/** A control named `<bone>Twist` turns that bone's part about its own vertical axis. */
/** The control that nods the head, in degrees; positive looks down. */
export const HEAD_PITCH = "headPitch";
/** Bones that move with the head: the head bone and everything hanging from it. */
function headBones(rig: Rig) {
  const inside = new Set<number>();
  for (const [i, [id, parent]] of rig.bones.entries()) {
    const p = rig.bones.findIndex((b) => b[0] === parent);
    if (id === "head" || inside.has(p)) inside.add(i);
  }
  return inside;
}
export const twistKey = (bone: string) => `${bone}Twist`;
/** A bone and everything hanging from it, as bone indices. */
function subtree(rig: Rig, index: number) {
  const members = new Set([index]);
  for (const [i, [, parent]] of rig.bones.entries())
    if (parent && members.has(rig.bones.findIndex((b) => b[0] === parent))) members.add(i);
  return members;
}

type Twist = {
  index: number;
  x: number;
  z: number;
  angle: number;
  members: Set<number>;
  radius?: number;
};

/** Hands and feet are small and their depth is noisy: they twist as bulging cards. */
const ROUND = /^(wrist|foot)/;

/**
 * Twists in rig order with the bones each one carries (itself and its descendants). A twist
 * turns its part in depth about a vertical axis through the bone, before any skinning, so a
 * flat texture shows its volume the way the head and body turns do. Large parts use their
 * depth map, x' = px + (x − px)·cos a + (z − pz)·sin a. Hands and feet are cards with a
 * smooth bulge instead, because their outline is in the texture: they narrow towards their
 * axis and stay whole up to ±60°.
 */
function twists(rig: Rig, controls: Numbers): Twist[] {
  const out: Twist[] = [];
  for (const [index, [id, , x, , z]] of rig.bones.entries()) {
    const degrees = controls[twistKey(id)];
    if (!degrees) continue;
    const members = subtree(rig, index);
    const twist: Twist = { index, x, z: z ?? 0, angle: (degrees * Math.PI) / 180, members };
    if (ROUND.test(id)) {
      let radius = 1;
      for (const layer of rig.layers)
        for (const [vx, , , , weights] of layer.vertices)
          if (weights.reduce((sum, [i, w]) => sum + (members.has(i) ? w : 0), 0) >= 0.5)
            radius = Math.max(radius, Math.abs(vx - x) + 1);
      twist.radius = radius;
    }
    out.push(twist);
  }
  // A twist inside another one turns about its pivot after the outer twist moved it.
  for (const [k, t] of out.entries())
    for (const inner of out.slice(k + 1))
      if (t.members.has(inner.index) && inner.index !== t.index)
        [inner.x, inner.z] = turn(inner.x, inner.z, t, 1);
  return out;
}
const turn = (x: number, z: number, t: Twist, share: number): [number, number] => {
  const a = t.angle * share;
  if (t.radius) {
    // A card with a gentle bulge a quarter of its half-width deep: it narrows as it turns
    // and cannot fold before about 63°.
    const d = x - t.x;
    const bulge = 0.25 * t.radius * (1 - Math.min(1, (d / t.radius) ** 2));
    return [
      t.x + d * Math.cos(a) + bulge * Math.sin(a),
      z - d * Math.sin(a) + bulge * (Math.cos(a) - 1),
    ];
  }
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [t.x + (x - t.x) * c + (z - t.z) * s, t.z + (z - t.z) * c - (x - t.x) * s];
};

/** A bone's own angle: the pose's, plus what a driver adds (see Rig.drivers). */
export function own(rig: Rig, angles: Numbers, id: string) {
  const driver = rig.drivers[id];
  if (!driver) return angles[id] ?? 0;
  const [source, share, start] = driver;
  const beyond = ((angles[source] ?? 0) - start) * Math.sign(start);
  return (angles[id] ?? 0) + share * Math.max(0, beyond) * Math.sign(start);
}

/** Controls that move the root (the hips) and so the whole body, in bind px. */
export const HIP_X = "hipX";
export const HIP_Y = "hipY";

/** Bones in posed bind space: joint position (X, Y) and absolute angle a, in rig order. */
export function skeleton(rig: Rig, angles: Numbers, controls: Numbers = {}, skins: Strings = {}) {
  const frame: Frame[] = [];
  const turned = twists(rig, controls);
  for (const [index, [id, parent, rawX, y, rawZ]] of rig.bones.entries()) {
    const side = id.slice(-1);
    const front = id.startsWith("toe") && skins[`shoe${side}`] === "front";
    let bindX = front ? (rig.bones.find((b) => b[0] === `foot${side}`)?.[2] ?? rawX) : rawX;
    let bindZ = rawZ ?? 0;
    for (const t of turned)
      if (t.index !== index && t.members.has(index)) [bindX, bindZ] = turn(bindX, bindZ, t, 1);
    const x = bindX;
    let dx = 0;
    let dy = 0;
    if (id.startsWith("pupil")) {
      dx = (controls[`lookX${side}`] ?? 0) * 0.045;
      dy = (controls[`lookY${side}`] ?? 0) * 0.027;
    }
    if (id.startsWith("brow")) dy = -(controls[`brow${side}`] ?? 0) * 0.038;
    if (id.startsWith("lid")) dy = (controls[`lidHeight${side}`] ?? 0) * 0.016;
    const p = frame.find((b) => b.id === parent);
    const a = ((own(rig, angles, id) + (rig.rest[id] ?? 0)) * Math.PI) / 180 + (p?.a ?? 0);
    const X = p ? p.X + p.c * (x + dx - p.x) - p.s * (y + dy - p.y) : x + (controls[HIP_X] ?? 0);
    const Y = p ? p.Y + p.s * (x + dx - p.x) + p.c * (y + dy - p.y) : y + (controls[HIP_Y] ?? 0);
    frame.push({ id, x, y, X, Y, a, c: Math.cos(a), s: Math.sin(a) });
  }
  return frame;
}

/** Screen x of a point at depth z after a body turn by yaw radians; turnX inverts it. */
export const turnedX = (x: number, z: number, yaw: number) =>
  192 + (x - 192) * Math.cos(yaw) + z * Math.sin(yaw);
export const turnX = (x: number, z: number, yaw: number) =>
  192 + (x - 192 - z * Math.sin(yaw)) / Math.cos(yaw);

export function pose(
  rig: Rig,
  angles: Numbers,
  headYaw: number,
  bodyYaw: number,
  controls: Numbers = {},
  skins: Strings = {},
) {
  const frame = skeleton(rig, angles, controls, skins);
  const project = (x: number, y: number, yaw: number, depth: number): Point => [
    turnedX(x, depth, yaw),
    y,
  ];
  const body = (bodyYaw * Math.PI) / 180;
  const head = (headYaw * Math.PI) / 180;
  // The head turns about the neck: a vertical axis at the depth of the neck joint.
  const neck = rig.bones.find((b) => b[0] === "neck")?.[4] ?? 0;
  // A nod tips the head about a horizontal axis through the head joint: deep points (nose,
  // chin) move further than the head's edges, and the head foreshortens a little.
  const pitch = ((controls[HEAD_PITCH] ?? 0) * Math.PI) / 180;
  const nodding = headBones(rig);
  const headIndex = rig.bones.findIndex((b) => b[0] === "head");
  const pivotY = frame[headIndex]?.Y ?? 150;
  const turnHead = (
    [px, py]: Point,
    X: number,
    Y: number,
    depth: number,
    pivot: number,
    nod: number,
  ): Point => [
    px + (X - 192) * (Math.cos(head) - 1) + (depth - pivot) * Math.sin(head),
    py + nod * ((Y - pivotY) * (Math.cos(pitch) - 1) + (depth - pivot) * Math.sin(pitch)),
  ];
  const turned = twists(rig, controls);
  // Each vertex's depth, so a layer's own triangles can be drawn back to front.
  const depths: number[][] = rig.layers.map(() => []);
  const meshes = rig.layers.map((layer, k) =>
    layer.vertices.map(([bindX, y, , , bind, bindZ], index): Point => {
      let weights = bind;
      const variant = skins[layer.shoeSide ? `shoe${layer.shoeSide}` : layer.id];
      if (layer.frontWeights && variant === "front") weights = layer.frontWeights[index] ?? bind;
      let x = bindX;
      let z = bindZ;
      for (const t of turned) {
        const share = weights.reduce((sum, [i, w]) => sum + (t.members.has(i) ? w : 0), 0);
        if (share > 0) [x, z] = turn(x, z ?? layerDepth(layer, bindX, y), t, share);
      }
      let X = 0;
      let Y = 0;
      for (const [i, w] of weights) {
        const b = frame[i];
        if (!b) continue;
        X += w * (b.X + b.c * (x - b.x) - b.s * (y - b.y));
        Y += w * (b.Y + b.s * (x - b.x) + b.c * (y - b.y));
      }
      const depth = z ?? layerDepth(layer, x, y);
      depths[k]?.push(depth);
      const point = project(X, Y, body, depth);
      const onHead = layer.face || layer.id === "head" || layer.id === "hair" || layer.strand;
      if (!onHead) return point;
      const nod = pitch ? weights.reduce((sum, [i, w]) => sum + (nodding.has(i) ? w : 0), 0) : 0;
      return turnHead(point, X, Y, depth, z === undefined ? 0 : neck, nod);
    }),
  );
  const bones = frame.map((b, i): Point => {
    const facial = /^(lid|brow|pupil|jaw)/.test(b.id);
    let z = rig.bones[i]?.[4];
    let x = rig.bones[i]?.[2] ?? b.x;
    for (const t of turned)
      if (t.index !== i && t.members.has(i) && z !== undefined) [x, z] = turn(x, z, t, 1);
    const depth = z ?? (facial ? facialDepth(b.x, b.y) : 4);
    const point = project(b.X, b.Y, body, depth);
    return facial ? turnHead(point, b.X, b.Y, depth, z === undefined ? 0 : neck, 1) : point;
  });
  return { meshes, bones, depths };
}

/** Triangles drawn for a layer in its current variant. */
export const layerTriangles = (layer: Layer, skins: Strings) =>
  layer.variantTriangles?.[skins[layer.id] ?? ""] ?? layer.triangles;

/** Twice the signed area of a triangle; positive when it keeps the bind orientation. */
export const signedArea = ([a, b, c]: Point[]) =>
  a && b && c ? (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) : 0;

type Texture = Pick<ImageData, "data" | "width" | "height">;
export type Camera = { x: number; y: number; w: number };

/** Each texture's pixels as 32-bit words (little-endian: red in the low byte), made once. */
const words = new WeakMap<Uint8ClampedArray, Uint32Array>();
function packed(data: Uint8ClampedArray) {
  let w = words.get(data);
  if (!w) {
    const aligned = data.byteOffset % 4 ? data.slice() : data;
    w = new Uint32Array(aligned.buffer, aligned.byteOffset, aligned.length >> 2);
    words.set(data, w);
  }
  return w;
}
/**
 * A triangle whose texture lies on screen texel for pixel, unturned and unscaled to within this
 * much per pixel (small textures map a texel short, a few %), samples its nearest texel, as
 * sharp and cheap as can be; any other blends the four texels around (bilinear), so a turned
 * limb's outline doesn't step from pixel to pixel. Arms and hands are always turned: their
 * textures lie at another angle than the A-pose.
 */
const SHARP = 0.05;

// Scan-convert UV triangles into one RGBA buffer. Half-open horizontal spans
// let neighboring triangles meet exactly without antialiased clipping seams.
export function raster(
  out: ImageData,
  rig: Rig,
  textures: Texture[],
  meshes: Point[][],
  enabled: ReadonlySet<string>,
  camera: Camera,
  apertures: (Texture | undefined)[],
  skins: Strings,
  depths?: number[][],
) {
  const { width, height } = out;
  const scale = width / camera.w;
  const dst = out.data;
  const stencil = new Uint8Array(width * height);
  for (const [k, layer] of rig.layers.entries()) {
    const tex = textures[k];
    const points = meshes[k];
    if (!enabled.has(layer.id) || !tex || !points) continue;
    const src = tex.data;
    const texels = packed(src);
    const tw = tex.width;
    const [lastX, lastY] = [tw - 2, tex.height - 2];
    const mask = apertures[k]?.data;
    const iris = layer.id.startsWith("pupil");
    const eye = layer.id.endsWith("L") ? 1 : 2;
    // Within a layer, the far triangles go first: turned, the side hair slides behind the cheek.
    const z = depths?.[k];
    const mean = (t: number[]) => t.reduce((sum, i) => sum + (z?.[i] ?? 0), 0);
    const triangles = z
      ? [...layerTriangles(layer, skins)].sort((m, n) => mean(m) - mean(n))
      : layerTriangles(layer, skins);
    for (const ids of triangles) {
      const q = ids.map((i) => {
        const [px, py] = points[i] ?? [0, 0];
        const [, , u, v] = layer.vertices[i] ?? [0, 0, 0, 0];
        return [
          (px - camera.x) * scale,
          (py - camera.y) * scale,
          u * (tex.width - 1),
          v * (tex.height - 1),
        ];
      });
      q.sort((m, n) => (m[1] ?? 0) - (n[1] ?? 0));
      const [a = [], b = [], c = []] = q;
      const [ax = 0, ay = 0, au = 0, av = 0] = a;
      const [bx = 0, by = 0, bu = 0, bv = 0] = b;
      const [cx = 0, cy = 0, cu = 0, cv = 0] = c;
      // How the texture changes per screen pixel across and down.
      const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay) || 1;
      const sharp =
        Math.abs(((bu - au) * (cy - ay) - (cu - au) * (by - ay)) / det - 1) < SHARP &&
        Math.abs(((bv - av) * (cy - ay) - (cv - av) * (by - ay)) / det) < SHARP &&
        Math.abs(((cu - au) * (bx - ax) - (bu - au) * (cx - ax)) / det) < SHARP &&
        Math.abs(((cv - av) * (bx - ax) - (bv - av) * (cx - ax)) / det - 1) < SHARP;
      for (
        let y = Math.max(0, Math.ceil(ay - 0.5));
        y < Math.min(height, Math.ceil(cy - 0.5));
        y++
      ) {
        const sy = y + 0.5;
        const upper = sy < by;
        const [lx, ly, lu, lv] = upper ? [ax, ay, au, av] : [bx, by, bu, bv];
        const [hx, hy, hu, hv] = upper ? [bx, by, bu, bv] : [cx, cy, cu, cv];
        const t = (sy - ay) / (cy - ay);
        const s = (sy - ly) / (hy - ly);
        let x0 = ax + t * (cx - ax);
        let x1 = lx + s * (hx - lx);
        let u = au + t * (cu - au);
        let v = av + t * (cv - av);
        let U = lu + s * (hu - lu);
        let W = lv + s * (hv - lv);
        if (x1 < x0) {
          [x0, x1] = [x1, x0];
          [u, U] = [U, u];
          [v, W] = [W, v];
        }
        const du = (U - u) / (x1 - x0);
        const dv = (W - v) / (x1 - x0);
        const start = Math.max(0, Math.ceil(x0 - 0.5));
        const end = Math.min(width, Math.ceil(x1 - 0.5));
        u += (start + 0.5 - x0) * du;
        v += (start + 0.5 - x0) * dv;
        for (let x = start; x < end; x++, u += du, v += dv) {
          const off = 4 * (Math.round(v) * tw + Math.round(u));
          const dest = y * width + x;
          if (mask && (mask[off + 3] ?? 0) > 127) stencil[dest] = eye;
          if (iris && stencil[dest] !== eye) continue;
          let alpha: number;
          let r: number;
          let g: number;
          let bl: number;
          if (sharp) {
            alpha = src[off + 3] ?? 0;
            if (!alpha) continue;
            r = src[off] ?? 0;
            g = src[off + 1] ?? 0;
            bl = src[off + 2] ?? 0;
          } else {
            // Bilinear, weighting each texel's colour by its alpha (no dark fringe off the
            // transparent texels around an outline).
            const x0 = Math.min(lastX, Math.max(0, Math.floor(u)));
            const y0 = Math.min(lastY, Math.max(0, Math.floor(v)));
            const fx = Math.min(1, Math.max(0, u - x0));
            const fy = Math.min(1, Math.max(0, v - y0));
            const k = y0 * tw + x0;
            const c00 = texels[k] ?? 0;
            const c10 = texels[k + 1] ?? 0;
            const c01 = texels[k + tw] ?? 0;
            const c11 = texels[k + tw + 1] ?? 0;
            const w00 = (1 - fx) * (1 - fy) * (c00 >>> 24);
            const w10 = fx * (1 - fy) * (c10 >>> 24);
            const w01 = (1 - fx) * fy * (c01 >>> 24);
            const w11 = fx * fy * (c11 >>> 24);
            alpha = w00 + w10 + w01 + w11;
            if (alpha < 0.5) continue;
            r =
              ((c00 & 255) * w00 + (c10 & 255) * w10 + (c01 & 255) * w01 + (c11 & 255) * w11) /
              alpha;
            g =
              (((c00 >>> 8) & 255) * w00 +
                ((c10 >>> 8) & 255) * w10 +
                ((c01 >>> 8) & 255) * w01 +
                ((c11 >>> 8) & 255) * w11) /
              alpha;
            bl =
              (((c00 >>> 16) & 255) * w00 +
                ((c10 >>> 16) & 255) * w10 +
                ((c01 >>> 16) & 255) * w01 +
                ((c11 >>> 16) & 255) * w11) /
              alpha;
            if (alpha > 254.5) alpha = 255;
          }
          const i = 4 * dest;
          const under = dst[i + 3] ?? 0;
          if (alpha === 255 || under === 0) {
            dst[i] = r;
            dst[i + 1] = g;
            dst[i + 2] = bl;
            dst[i + 3] = alpha;
          } else {
            const back = under * (1 - alpha / 255);
            const sum = alpha + back;
            dst[i] = (r * alpha + (dst[i] ?? 0) * back) / sum;
            dst[i + 1] = (g * alpha + (dst[i + 1] ?? 0) * back) / sum;
            dst[i + 2] = (bl * alpha + (dst[i + 2] ?? 0) * back) / sum;
            dst[i + 3] = sum;
          }
        }
      }
    }
  }
}
