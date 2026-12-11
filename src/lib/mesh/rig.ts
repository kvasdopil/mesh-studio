// The mesh rig contract (public/mesh/rig.json, format mesh-studio-4), described in
// memory/spec/domain/index.md and public/mesh/README.txt. parseRig is the one place the
// file's shape is checked.

/** [bone index, weight] pairs; the weights of one vertex sum to 1. */
export type Weights = [number, number][];
/** x, y in bind space (384 × 512), normalised u, v, weights, then depth z in bind
 * pixels towards the viewer (mesh-studio-4; older rigs have none). */
export type Vertex = [number, number, number, number, Weights, number?];
export type Triangle = [number, number, number];
/** Name, parent name, x, y and (mesh-studio-4) depth z of the joint in the bind pose (the arms in an A-pose). */
export type Bone = [string, string | null, number, number, number?];

export type Layer = {
  id: string;
  label: string;
  image: string;
  vertices: Vertex[];
  triangles: Triangle[];
  variants?: Record<string, string>;
  variantTriangles?: Record<string, Triangle[]>;
  frontWeights?: Weights[];
  group?: string;
  shoeSide?: string;
  openOnly?: string;
  aperture?: string;
  face?: boolean;
  strand?: boolean;
};

export type Rig = {
  format: string;
  width: number;
  height: number;
  bones: Bone[];
  layers: Layer[];
  controlDefaults: Record<string, number>;
  defaults: Record<string, string>;
  /** Degrees added to a bone's own angle: they turn the bind pose (arms in an A-pose) to the pose
   * every angle of 0 means (arms hanging down). */
  rest: Record<string, number>;
  /** Bones that follow another: [source bone, share, start]. The bone adds `share` of the source's
   * angle beyond `start` degrees (on the side of `start`'s sign): the collarbones shrug as the
   * upper arms rise. */
  drivers: Record<string, Driver>;
};

export type Driver = [string, number, number];

/** A pose as stored in keys and session.json. */
export type MeshPose = {
  angles: Partial<Record<string, number>>;
  head: number;
  body: number;
  skins: Partial<Record<string, string>>;
  controls: Partial<Record<string, number>>;
};

class RigError extends Error {}
const fail = (where: string): never => {
  throw new RigError(`rig.json: bad ${where}`);
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, where: string) =>
  typeof v === "number" && Number.isFinite(v) ? v : fail(where);
const str = (v: unknown, where: string) => (typeof v === "string" ? v : fail(where));
const isList = (v: unknown): v is unknown[] => Array.isArray(v);
const list = (v: unknown, where: string): unknown[] => (isList(v) ? v : fail(where));
const record = <T>(
  v: unknown,
  where: string,
  item: (x: unknown, w: string) => T,
): Record<string, T> =>
  Object.fromEntries(
    Object.entries(isObject(v) ? v : fail(where)).map(([k, x]) => [k, item(x, `${where}.${k}`)]),
  );
const optional = <T>(v: unknown, read: (x: unknown) => T) =>
  v === undefined ? undefined : read(v);

function weights(v: unknown, bones: number, where: string): Weights {
  const rows = list(v, where).map((pair): [number, number] => {
    const [i, w] = list(pair, where);
    const index = num(i, where);
    if (!Number.isInteger(index) || index < 0 || index >= bones) fail(`${where} bone index`);
    return [index, num(w, where)];
  });
  if (Math.abs(rows.reduce((s, [, w]) => s + w, 0) - 1) > 1e-5) fail(`${where} weight sum`);
  return rows;
}

function triangles(v: unknown, count: number, where: string): Triangle[] {
  return list(v, where).map((t) => {
    const [a, b, c] = list(t, where).map((i) => num(i, where));
    if ([a, b, c].some((i) => i === undefined || !Number.isInteger(i) || i < 0 || i >= count))
      fail(where);
    return [a ?? 0, b ?? 0, c ?? 0];
  });
}

function layer(v: unknown, bones: number, k: number): Layer {
  const where = `layers[${k}]`;
  const o = isObject(v) ? v : fail(where);
  const vertices = list(o.vertices, `${where}.vertices`).map((row, i): Vertex => {
    const at = `${where}.vertices[${i}]`;
    const [x, y, u, w, ws, z] = list(row, at);
    const uv = [num(u, at), num(w, at)] as const;
    if (uv.some((n) => n < 0 || n > 1)) fail(`${at} uv`);
    const vertex: Vertex = [num(x, at), num(y, at), uv[0], uv[1], weights(ws, bones, at)];
    if (z !== undefined) vertex.push(num(z, `${at} z`));
    return vertex;
  });
  const n = vertices.length;
  return {
    id: str(o.id, `${where}.id`),
    label: str(o.label, `${where}.label`),
    image: str(o.image, `${where}.image`),
    vertices,
    triangles: triangles(o.triangles, n, `${where}.triangles`),
    variants: optional(o.variants, (x) => record(x, `${where}.variants`, str)),
    variantTriangles: optional(o.variantTriangles, (x) =>
      record(x, `${where}.variantTriangles`, (t, w) => triangles(t, n, w)),
    ),
    frontWeights: optional(o.frontWeights, (x) =>
      list(x, `${where}.frontWeights`).map((row) => weights(row, bones, `${where}.frontWeights`)),
    ),
    group: optional(o.group, (x) => str(x, `${where}.group`)),
    shoeSide: optional(o.shoeSide, (x) => str(x, `${where}.shoeSide`)),
    openOnly: optional(o.openOnly, (x) => str(x, `${where}.openOnly`)),
    aperture: optional(o.aperture, (x) => str(x, `${where}.aperture`)),
    face: o.face === true,
    strand: o.strand === true,
  };
}

/** Checks a parsed rig.json and returns it typed. Throws on any shape the engine can't use. */
export function parseRig(value: unknown): Rig {
  const o = isObject(value) ? value : fail("root");
  const bones = list(o.bones, "bones").map((b, i): Bone => {
    const [id, parent, x, y, z] = list(b, `bones[${i}]`);
    const bone: Bone = [
      str(id, "bone id"),
      parent === null ? null : str(parent, "bone parent"),
      num(x, "bone x"),
      num(y, "bone y"),
    ];
    if (z !== undefined) bone.push(num(z, "bone z"));
    return bone;
  });
  const names = new Set<string>();
  for (const [id, parent] of bones) {
    if (parent !== null && !names.has(parent)) fail(`bone ${id}: parent must come first`);
    names.add(id);
  }
  return {
    format: str(o.format, "format"),
    width: num(o.width, "width"),
    height: num(o.height, "height"),
    bones,
    layers: list(o.layers, "layers").map((l, k) => layer(l, bones.length, k)),
    controlDefaults: record(o.controlDefaults, "controlDefaults", num),
    defaults: record(o.defaults, "defaults", str),
    rest: o.rest === undefined ? {} : record(o.rest, "rest", num),
    drivers:
      o.drivers === undefined
        ? {}
        : record(o.drivers, "drivers", (d, w): Driver => {
            const [source, share, start] = list(d, w);
            return [str(source, `${w}[0]`), num(share, `${w}[1]`), num(start, `${w}[2]`)];
          }),
  };
}

/** Texture file for a layer in a given variant. */
export const layerImage = (l: Layer, skin: string | undefined) =>
  (skin && l.variants?.[skin]) || l.image;
