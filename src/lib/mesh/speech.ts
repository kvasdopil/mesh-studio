// "Talk": lip, gaze and head tracks share phrase boundaries; each has its own timing.
import type { MeshPose } from "./rig.ts";

type Track = [number, number][];
const duration = 7.4;
const syllables: Track = [
  [0, 0],
  [0.34, 0],
  [0.44, 51],
  [0.56, 17],
  [0.68, 66],
  [0.82, 24],
  [0.95, 0],
  [1.08, 0],
  [1.2, 82],
  [1.38, 63],
  [1.52, 0],
  [1.74, 0],
  [1.86, 42],
  [2, 12],
  [2.17, 62],
  [2.36, 0],
  [2.88, 0],
  [3.02, 41],
  [3.16, 8],
  [3.28, 74],
  [3.51, 35],
  [3.64, 0],
  [3.82, 0],
  [3.94, 45],
  [4.06, 18],
  [4.22, 57],
  [4.42, 0],
  [4.89, 0],
  [5.02, 32],
  [5.18, 63],
  [5.34, 0],
  [5.49, 0],
  [5.62, 80],
  [5.86, 69],
  [6.01, 0],
  [6.15, 0],
  [6.27, 38],
  [6.43, 18],
  [6.55, 49],
  [6.78, 0],
  [duration, 0],
];
const gaze: Track = [
  [0, 0],
  [0.27, 0],
  [0.57, -62],
  [1.76, -62],
  [2.13, -22],
  [2.65, -22],
  [3.02, 55],
  [4.36, 55],
  [4.75, 23],
  [5.52, 23],
  [5.88, -32],
  [6.46, -32],
  [7.08, 0],
  [duration, 0],
];
const gazeY: Track = [
  [0, 0],
  [0.3, 0],
  [0.61, -13],
  [1.8, -13],
  [2.3, 5],
  [3.1, -8],
  [4.3, -8],
  [4.8, 12],
  [5.58, 12],
  [6.1, -6],
  [6.7, -6],
  [7.2, 0],
  [duration, 0],
];
const tilt: Track = [
  [0, 0],
  [0.24, 0],
  [0.63, -4],
  [1.12, -4],
  [1.38, -1],
  [1.67, -3],
  [2.17, -2],
  [2.48, 0],
  [2.78, 0],
  [3.22, 5],
  [3.56, 2],
  [3.85, 4],
  [4.25, 3],
  [4.64, 1],
  [5.05, 2],
  [5.51, -1],
  [5.86, -4],
  [6.19, -1],
  [6.48, -2],
  [6.92, 0],
  [duration, 0],
];

/** Smoothstep interpolation of a looping track. */
function at(track: Track, time: number) {
  const t = ((time % duration) + duration) % duration;
  const i = track.findIndex(([end]) => end > t);
  const prev = track[i - 1];
  const next = track[i];
  if (i <= 0 || !prev || !next) return track[0]?.[1] ?? 0;
  const [x, a] = prev;
  const [y, b] = next;
  const f = (t - x) / (y - x);
  return a + (b - a) * f * f * (3 - 2 * f);
}

const between = (t: number, ranges: [number, number][]) => ranges.some(([a, b]) => t > a && t < b);

/** Applies the talking clip at `time` seconds on top of a pose. Hair and bow lag behind the head. */
export function speak(time: number, state: MeshPose): MeshPose {
  const t = time % duration;
  const turn = (d: number) => at(tilt, time - d);
  const head = turn(0);
  const drag = (delay: number, gain: number) => (turn(delay) - head) * gain;
  const look = at(gaze, time);
  const lid = between(t, [
    [2.5, 2.65],
    [4.65, 4.79],
  ])
    ? "closed"
    : "open";
  return {
    angles: {
      ...state.angles,
      neck: head,
      spine: 0.29 * turn(0.19),
      hairBack: drag(0.26, 1.04),
      lockL: drag(0.14, 1.52),
      lockR: drag(0.22, 1.36),
      bowKnot: drag(0.065, 0.55),
      bowL: drag(0.085, 2.7) - drag(0.21, 0.82),
      bowR: drag(0.12, 2.65) - drag(0.25, 0.86),
    },
    controls: {
      ...state.controls,
      lookXL: look,
      lookXR: look,
      lookYL: at(gazeY, time),
      lookYR: at(gazeY, time),
      jaw: at(syllables, time),
    },
    skins: {
      ...state.skins,
      lidL: lid,
      lidR: lid,
      mouth: between(t, [
        [1.02, 1.65],
        [3.17, 3.74],
        [5.42, 6.07],
      ])
        ? "oh"
        : "smile",
    },
    head: state.head + look * 0.078,
    body: state.body,
  };
}
