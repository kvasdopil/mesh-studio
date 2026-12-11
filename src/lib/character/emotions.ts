// Facial expressions built from the rig's own controls. Pure data and maths: the UI lays one
// over the pose for a moment, and it never changes the pose or the keys.
import type { MeshPose } from "../mesh/rig.ts";

/** Changes an emotion makes to a pose; anything it leaves out keeps its value. */
export type Emotion = {
  angles?: Record<string, number>;
  controls?: Record<string, number>;
  skins?: Record<string, string>;
};

/**
 * The library. Brows: `brow` raises (+) or lowers (−), the `brow` bone angle tilts the inner
 * end down when positive on the left (screen) brow and when negative on the right. Lids:
 * `lidHeight` lowers the upper lid (+); the `lid` skin is open, tight or closed. Mouth: the
 * `mouth` skin and `jaw` opening, where 65 is the painted smile and 0 closes every shape.
 */
export const EMOTIONS: Record<string, Emotion> = {
  Happy: {
    angles: { head: -6 },
    controls: { browL: 25, browR: 25, jaw: 80 },
    skins: { mouth: "smile" },
  },
  Laughing: {
    angles: { head: 8 },
    controls: { browL: 45, browR: 45, lidHeightL: 35, lidHeightR: 35, jaw: 100 },
    skins: { mouth: "smile" },
  },
  Surprised: {
    controls: { browL: 100, browR: 100, lidHeightL: -60, lidHeightR: -60, jaw: 70 },
    skins: { mouth: "oh", handL: "palm", handR: "palm" },
  },
  Scared: {
    angles: { browL: -14, browR: 14 },
    controls: {
      browL: 70,
      browR: 70,
      lidHeightL: -40,
      lidHeightR: -40,
      jaw: 35,
      lookYL: 10,
      lookYR: 10,
    },
    skins: { mouth: "oh" },
  },
  Sad: {
    angles: { browL: -16, browR: 16, head: 10 },
    controls: {
      browL: 15,
      browR: 15,
      lidHeightL: 45,
      lidHeightR: 45,
      jaw: 0,
      lookYL: 60,
      lookYR: 60,
    },
    skins: { mouth: "closed" },
  },
  Angry: {
    angles: { browL: 18, browR: -18, head: -3 },
    controls: { browL: -70, browR: -70, lidHeightL: 30, lidHeightR: 30, jaw: 0 },
    skins: { mouth: "closed", handL: "fist", handR: "fist" },
  },
  Sleepy: {
    angles: { head: 16 },
    controls: { browL: -20, browR: -20, jaw: 15 },
    skins: { mouth: "oh", lidL: "closed", lidR: "closed" },
  },
  Wink: {
    angles: { head: -8 },
    controls: { browL: -20, browR: 35, jaw: 70 },
    skins: { mouth: "smile", lidL: "closed" },
  },
  Shy: {
    angles: { head: 14 },
    controls: {
      browL: 20,
      browR: 20,
      lidHeightL: 35,
      lidHeightR: 35,
      jaw: 25,
      lookXL: -60,
      lookXR: -60,
      lookYL: 70,
      lookYR: 70,
    },
    skins: { mouth: "smile" },
  },
  Skeptical: {
    angles: { head: -5, browL: 10 },
    controls: { browL: -45, browR: 80, lidHeightL: 30, jaw: 0, lookXL: 40, lookXR: 40 },
    skins: { mouth: "closed" },
  },
  Thinking: {
    angles: { head: -9, browR: -8 },
    controls: { browL: 10, browR: 60, jaw: 0, lookXL: 70, lookXR: 70, lookYL: -80, lookYR: -80 },
    skins: { mouth: "closed" },
  },
};

/** The tip of the nose in bind space, on the head bone: clicking it shows an emotion. */
export const NOSE = { bone: "head", x: 192, y: 128, radius: 7 } as const;

export const EMOTION_NAMES = Object.keys(EMOTIONS);

/** A random emotion other than `not`, the one on screen now. */
export function randomEmotion(not?: string | null, random = Math.random) {
  const pool = EMOTION_NAMES.filter((name) => name !== not);
  return pool[Math.floor(random() * pool.length)] ?? EMOTION_NAMES[0] ?? "";
}

/** How strongly an emotion shown for `length` ms shows at `t` ms: eased in and out. */
export function emotionWeight(t: number, length: number, fade = 180) {
  if (t <= 0 || t >= length) return 0;
  const x = Math.min(1, t / fade, (length - t) / fade);
  return x * x * (3 - 2 * x);
}

/**
 * The pose with an emotion laid over it at weight `w` (0 to 1). Numbers blend from the pose's
 * own values; variants switch at the middle of the fade.
 */
export function withEmotion(state: MeshPose, emotion: Emotion | undefined, w: number): MeshPose {
  if (!emotion || w <= 0) return state;
  const blend = (from: Partial<Record<string, number>>, to: Record<string, number> = {}) => {
    const out = { ...from };
    for (const [id, v] of Object.entries(to)) out[id] = (from[id] ?? 0) + (v - (from[id] ?? 0)) * w;
    return out;
  };
  return {
    ...state,
    angles: blend(state.angles, emotion.angles),
    controls: blend(state.controls, emotion.controls),
    skins: w >= 0.5 ? { ...state.skins, ...emotion.skins } : state.skins,
  };
}
