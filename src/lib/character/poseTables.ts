// Poses solved once ahead of time over a regular grid of goals, then read back by interpolating
// between the nearest grid points, so the character needs no IK while she moves.

/** Values (`width` per point) over a grid of `size` points per axis from `origin` by `step`. */
export type Table = {
  origin: readonly number[];
  step: readonly number[];
  size: readonly number[];
  width: number;
  data: Float32Array;
};

/** Solves `at` once for every point of the grid. */
export function bake(
  origin: readonly number[],
  step: readonly number[],
  size: readonly number[],
  width: number,
  at: (point: number[]) => readonly number[],
): Table {
  const count = size.reduce((a, b) => a * b, 1);
  const data = new Float32Array(count * width);
  for (let index = 0; index < count; index++) {
    const point: number[] = [];
    let rest = index;
    for (const [axis, n] of size.entries()) {
      point.push((origin[axis] ?? 0) + (rest % n) * (step[axis] ?? 1));
      rest = Math.floor(rest / n);
    }
    data.set(at(point).slice(0, width), index * width);
  }
  return { origin, step, size, width, data };
}

/** The table's values at `point`, interpolated between its grid points; outside, the edge's. */
export function sample(table: Table, point: readonly number[]): number[] {
  const { origin, step, size, width, data } = table;
  const cells: { low: number; t: number; stride: number }[] = [];
  let stride = 1;
  for (const [axis, n] of size.entries()) {
    const at = ((point[axis] ?? 0) - (origin[axis] ?? 0)) / (step[axis] ?? 1);
    const clamped = Math.max(0, Math.min(n - 1, at));
    const low = Math.min(Math.floor(clamped), Math.max(0, n - 2));
    cells.push({ low, t: n > 1 ? clamped - low : 0, stride });
    stride *= n;
  }
  const out = Array.from({ length: width }, () => 0);
  for (let corner = 0; corner < 1 << cells.length; corner++) {
    let weight = 1;
    let index = 0;
    for (const [axis, { low, t, stride: s }] of cells.entries()) {
      const high = (corner >> axis) & 1;
      weight *= high ? t : 1 - t;
      index += (low + high) * s;
    }
    if (weight === 0) continue;
    for (let k = 0; k < width; k++)
      out[k] = (out[k] ?? 0) + weight * (data[index * width + k] ?? 0);
  }
  return out;
}

type Sides = { L: Table; R: Table };
/** The behaviour's tables (see `bakePoses` in behaviour.ts). */
export type PoseTables = { arm: Sides; lift: Sides; weight: Sides };

/** Tables as JSON, values rounded to `digits` decimals. */
export function posesToJson(poses: PoseTables, digits = 2) {
  const round = (v: number) => Number(v.toFixed(digits));
  const table = ({ origin, step, size, width, data }: Table) => ({
    origin: origin.map(round),
    step,
    size,
    width,
    data: Array.from(data, round),
  });
  const sides = ({ L, R }: Sides) => ({ L: table(L), R: table(R) });
  return { arm: sides(poses.arm), lift: sides(poses.lift), weight: sides(poses.weight) };
}

/** Tables from `posesToJson`'s JSON; throws on anything else. */
export function parsePoses(json: unknown): PoseTables {
  const fail = (): never => {
    throw new Error("poses.json: bad tables");
  };
  const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);
  const field = (v: unknown, key: string) => (isObject(v) ? v[key] : fail());
  const isNumbers = (v: unknown): v is number[] =>
    Array.isArray(v) && v.every((n) => typeof n === "number");
  const numbers = (v: unknown) => (isNumbers(v) ? v : fail());
  const table = (v: unknown): Table => {
    const o = isObject(v) ? v : fail();
    const size = numbers(o.size);
    const width = typeof o.width === "number" ? o.width : fail();
    const data = numbers(o.data);
    if (data.length !== size.reduce((a, b) => a * b, 1) * width) fail();
    return {
      origin: numbers(o.origin),
      step: numbers(o.step),
      size,
      width,
      data: Float32Array.from(data),
    };
  };
  const sides = (v: unknown): Sides => ({ L: table(field(v, "L")), R: table(field(v, "R")) });
  return {
    arm: sides(field(json, "arm")),
    lift: sides(field(json, "lift")),
    weight: sides(field(json, "weight")),
  };
}
