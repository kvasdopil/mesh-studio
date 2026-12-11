// Composes one frame of the mesh studio onto a canvas: skinned layers, then optional overlays.
import { layerImage, parseRig, type MeshPose, type Rig } from "./rig.ts";
import { layerTriangles, pose, raster, type Camera, type Point } from "./engine.ts";
import { mouthAnimator, texture, type TextureBank } from "./mouth.ts";

export type Assets = {
  rig: Rig;
  bank: TextureBank;
  mouth: (form: string, opening: number) => ImageData;
  apertures: (ImageData | undefined)[];
};

/**
 * A guide drawn over the scene in bind coordinates: a circle or a line, optionally kept inside
 * a box (x0, y0, x1, y1) and labelled at `label`'s point.
 */
export type Mark = {
  shape: { circle: Point; r: number } | { line: [Point, Point] } | { polygon: Point[] };
  colour: string;
  fill?: string;
  dashed?: boolean;
  clip?: [number, number, number, number];
  label?: { text: string; at: Point };
};

export type View = {
  closeup: boolean;
  mesh: boolean;
  skeleton: boolean;
  enabled: ReadonlySet<string>;
  marks?: readonly Mark[];
};

function drawMark(ctx: CanvasRenderingContext2D, mark: Mark) {
  ctx.save();
  if (mark.clip) {
    const [x0, y0, x1, y1] = mark.clip;
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
  }
  ctx.beginPath();
  if ("circle" in mark.shape) {
    ctx.arc(mark.shape.circle[0], mark.shape.circle[1], mark.shape.r, 0, 2 * Math.PI);
  } else if ("polygon" in mark.shape) {
    for (const [x, y] of mark.shape.polygon) ctx.lineTo(x, y);
    ctx.closePath();
  } else {
    const [from, to] = mark.shape.line;
    ctx.moveTo(from[0], from[1]);
    ctx.lineTo(to[0], to[1]);
  }
  if (mark.fill) {
    ctx.fillStyle = mark.fill;
    ctx.fill();
  }
  ctx.strokeStyle = mark.colour;
  ctx.lineWidth = 1;
  ctx.setLineDash(mark.dashed ? [4, 3] : []);
  ctx.stroke();
  ctx.restore();
  if (mark.label) {
    ctx.fillStyle = mark.colour;
    ctx.font = "7px system-ui, sans-serif";
    ctx.fillText(mark.label.text, mark.label.at[0], mark.label.at[1]);
  }
}

/** Texture pixels per bind unit: the layers are cut from a picture three times the bind size. */
export const TEXELS = 3;
const CLOSEUP: Camera = { x: 121, y: 23, w: 142 };
/** The shape of the picture the camera frames (width over height): the bind space's 3:4. */
export const FRAME = 3 / 4;
/**
 * The part of bind space a canvas of the given shape (width over height) shows: the whole figure,
 * or the face, fitted in and centred, with as much around it as the canvas has room for.
 */
export function cameraFor(rig: Rig, closeup: boolean, aspect = FRAME): Camera {
  const frame = closeup ? CLOSEUP : { x: 0, y: 0, w: rig.width };
  const height = frame.w / FRAME;
  if (aspect >= FRAME) {
    const w = height * aspect;
    return { x: frame.x - (w - frame.w) / 2, y: frame.y, w };
  }
  return { x: frame.x, y: frame.y - (frame.w / aspect - height) / 2, w: frame.w };
}
/** The camera for a canvas: framed to its shape. */
export const cameraOn = (rig: Rig, closeup: boolean, canvas: { width: number; height: number }) =>
  cameraFor(rig, closeup, canvas.width / canvas.height);
export const DEFAULT_OPENING = 65;

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  assets: Assets,
  state: MeshPose,
  view: View,
) {
  const { rig, bank } = assets;
  const opening = state.controls.jaw ?? DEFAULT_OPENING;
  const { meshes, bones, depths } = pose(
    rig,
    state.angles,
    state.head,
    state.body,
    state.controls,
    state.skins,
  );
  const on = view.enabled;
  const visible = new Set(
    rig.layers
      .filter(
        (l) =>
          on.has(l.id) &&
          (!l.group || on.has(l.group)) &&
          (!l.openOnly ||
            (state.skins[`lid${l.openOnly}`] === "open" && on.has(`lid${l.openOnly}`))),
      )
      .map((l) => l.id),
  );
  const textures = rig.layers.map((l) =>
    l.id === "mouth"
      ? assets.mouth(state.skins.mouth ?? "smile", opening)
      : texture(bank, layerImage(l, state.skins[l.id])),
  );
  const camera = cameraOn(rig, view.closeup, ctx.canvas);
  const out = ctx.createImageData(ctx.canvas.width, ctx.canvas.height);
  raster(out, rig, textures, meshes, visible, camera, assets.apertures, state.skins, depths);
  ctx.putImageData(out, 0, 0);
  ctx.save();
  const scale = ctx.canvas.width / camera.w;
  ctx.scale(scale, scale);
  ctx.translate(-camera.x, -camera.y);
  const to = (p: Point | undefined, move: boolean) => {
    if (!p) return;
    if (move) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  };
  if (view.mesh) {
    ctx.strokeStyle = "rgba(19,122,98,.64)";
    ctx.lineWidth = 0.55;
    rig.layers.forEach((l, k) => {
      const m = meshes[k];
      if (!visible.has(l.id) || !m) return;
      ctx.beginPath();
      for (const [a, b, c] of layerTriangles(l, state.skins)) {
        to(m[a], true);
        to(m[b], false);
        to(m[c], false);
        ctx.closePath();
      }
      ctx.stroke();
    });
  }
  if (view.skeleton) {
    ctx.strokeStyle = "#235994";
    ctx.fillStyle = "#f5c551";
    ctx.lineWidth = 2;
    rig.bones.forEach(([, parent], i) => {
      const j = rig.bones.findIndex((b) => b[0] === parent);
      if (j < 0) return;
      ctx.beginPath();
      to(bones[j], true);
      to(bones[i], false);
      ctx.stroke();
    });
    for (const [x, y] of bones) {
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
  }
  for (const mark of view.marks ?? []) drawMark(ctx, mark);
  ctx.restore();
}

/** Loads rig.json and every texture it names. Paths in the rig are relative to the rig file. */
export async function loadAssets(rigUrl: string): Promise<Assets> {
  const response = await fetch(rigUrl);
  if (!response.ok) throw new Error("Could not load the rig");
  const rig = parseRig(await response.json());
  const files = new Set(
    rig.layers.flatMap((l) => [
      l.image,
      ...Object.values(l.variants ?? {}),
      ...(l.aperture ? [l.aperture] : []),
    ]),
  );
  const base = new URL(rigUrl, window.location.href);
  const bank = new Map<string, ImageData>();
  await Promise.all(
    [...files].map(async (file) => {
      // createImageBitmap, unlike HTMLImageElement.decode(), also resolves in a background tab.
      const res = await fetch(new URL(file, base));
      if (!res.ok) throw new Error(`Could not load ${file}`);
      const img = await createImageBitmap(await res.blob());
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D is unavailable");
      ctx.drawImage(img, 0, 0);
      img.close();
      bank.set(file, ctx.getImageData(0, 0, c.width, c.height));
    }),
  );
  const mouthLayer = rig.layers.find((l) => l.id === "mouth");
  if (!mouthLayer) throw new Error("The rig has no mouth layer");
  return {
    rig,
    bank,
    mouth: mouthAnimator(mouthLayer, bank),
    apertures: rig.layers.map((l) => (l.aperture ? bank.get(l.aperture) : undefined)),
  };
}
