"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Section,
  Segmented,
  Select,
  Slider,
  Studio,
  styles as ui,
} from "@/components/studio/Studio.tsx";
import { CLIPS, MY_ANIMATION, PAUSE, sample } from "@/lib/mesh/clips.ts";
import {
  cameraFor,
  DEFAULT_OPENING,
  drawFrame,
  loadAssets,
  TEXELS,
  type Assets,
} from "@/lib/mesh/draw.ts";
import type { MeshPose } from "@/lib/mesh/rig.ts";
import { LIMB_LIMITS } from "@/lib/mesh/ik.ts";
import { EMOTION_NAMES, randomEmotion } from "@/lib/character/emotions.ts";
import { HAIR_LIMITS, START_SKINS } from "@/lib/character/parts.ts";
import { reachZones } from "@/lib/character/behaviour.ts";
import { HEAD_PITCH } from "@/lib/mesh/engine.ts";
import { exportRig } from "@/lib/mesh/zip.ts";
import { download } from "@/lib/download.ts";
import { publicUrl } from "@/lib/publicUrl.ts";
import { useLimbDrag } from "./limbDrag.ts";
import { BODY_LIMIT, useSpin } from "./spin.ts";
import { GazePad } from "./GazePad.tsx";
import { useBehaviour } from "./useBehaviour.ts";
import styles from "./mesh-studio.module.css";

const RIG_URL = publicUrl("/mesh/rig.json");
const ARCHIVE_URL = publicUrl("/mesh/character.zip");
const EMPTY: MeshPose = { angles: {}, head: 0, body: 0, skins: {}, controls: {} };
const SIDES = [
  ["L", "Left"],
  ["R", "Right"],
] as const;

/** Joint list labels: the body's joints by bone, the rest by name and side. */
const JOINT_NAMES: Partial<Record<string, string>> = {
  hip: "Pelvis",
  spine: "Waist",
  neck: "Neck",
  clavicleL: "Left collarbone",
  upperL: "Left shoulder",
  lowerL: "Left elbow",
  clavicleR: "Right collarbone",
  upperR: "Right shoulder",
  lowerR: "Right elbow",
  thighL: "Left hip",
  shinL: "Left knee",
  thighR: "Right hip",
  shinR: "Right knee",
};
const BONE_LABELS: Partial<Record<string, string>> = {
  head: "Head",
  foot: "ankle",
  toe: "toe",
  wrist: "wrist",
  brow: "brow",
  lid: "eyelid",
  jaw: "Jaw",
  hairBack: "Back hair",
  lock: "hair lock",
  bow: "bow loop",
  bowKnot: "Bow knot",
};
function jointLabel(id: string) {
  const named = JOINT_NAMES[id];
  if (named) return named;
  const base = BONE_LABELS[id.replace(/[LR]$/, "")];
  if (!base) return null;
  if (id.endsWith("L")) return `Left ${base}`;
  if (id.endsWith("R")) return `Right ${base}`;
  return base;
}

const SHOES: [string, string][] = [
  ["side", "Side (original)"],
  ["front", "Front"],
];
const HANDS: [string, string][] = [
  ["original", "Relaxed"],
  ["palm", "Open palm"],
  ["fist", "Fist"],
];
const LIDS: [string, string][] = [
  ["open", "Open"],
  ["closed", "Closed"],
  ["tight", "Squeezed"],
];
const MOUTHS: [string, string][] = [
  ["smile", "Smile"],
  ["closed", "Closed"],
  ["oh", "Oh"],
];

/** Smallest canvas width, in pixels. */
const SCENE_MIN = 240;

/** The layer holding the apron and its belt. */
const APRON = "body";

export function MeshStudio() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [assets, setAssets] = useState<Assets | null>(null);
  const [error, setError] = useState("");
  const [manual, setManual] = useState<MeshPose>(EMPTY);
  const [clip, setClipState] = useState(PAUSE);
  const [clipStart, setClipStart] = useState(0);
  const [now, setNow] = useState(0);
  const [keys, setKeys] = useState<MeshPose[]>([]);
  const [closeup, setCloseup] = useState(false);
  const [showMesh, setShowMesh] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [showReach, setShowReach] = useState(false);
  // The apron (with its belt) starts hidden for now; the layer list turns it back on.
  const [disabled, setDisabled] = useState<ReadonlySet<string>>(new Set([APRON]));
  const [joint, setJoint] = useState("lowerR");
  const [follow, setFollow] = useState(true);
  const [hair, setHair] = useState(true);
  const [size, setSize] = useState<[number, number]>([SCENE_MIN, (SCENE_MIN * 4) / 3]);

  // The canvas draws one pixel per device pixel of the box it fills, but no more than the textures
  // hold: past that, the browser's smooth scaling of the canvas looks the same and costs nothing.
  useEffect(() => {
    const el = canvas.current;
    if (!el || !assets) return;
    // The canvas takes the box's shape: the camera frames the figure in it and shows more around.
    const fit = () => {
      const box = el.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return;
      const [width, height] = [box.width, box.height].map((v) => v * window.devicePixelRatio);
      const most = TEXELS * cameraFor(assets.rig, closeup, width / height).w;
      const k = Math.min(most / width, Math.max(1, SCENE_MIN / Math.min(width, height)));
      setSize([Math.round(width * k), Math.round(height * k)]);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    fit();
    return () => watch.disconnect();
  }, [assets, closeup]);

  useEffect(() => {
    let live = true;
    loadAssets(RIG_URL).then(
      (loaded) => {
        if (!live) return;
        setAssets(loaded);
        setManual({
          ...EMPTY,
          skins: { ...loaded.rig.defaults, ...START_SKINS },
          controls: { ...loaded.rig.controlDefaults },
        });
      },
      (reason: unknown) =>
        live && setError(reason instanceof Error ? reason.message : String(reason)),
    );
    return () => {
      live = false;
    };
  }, []);

  // While a clip plays, advance the clock about 25 times a second.
  useEffect(() => {
    if (clip === PAUSE) return;
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      if (time - last > 40) {
        last = time;
        setNow(time);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [clip]);

  const boneIds = useMemo(() => assets?.rig.bones.map(([id]) => id) ?? [], [assets]);
  const sampleAt = (time: number) => sample(clip, (time - clipStart) / 1000, manual, keys, boneIds);
  const shown = useMemo(
    () =>
      clip === PAUSE
        ? manual
        : sample(clip, Math.max(0, now - clipStart) / 1000, manual, keys, boneIds),
    [clip, now, clipStart, manual, keys, boneIds],
  );
  // Her behaviour (following the pointer, emotions, hair) lies over the shown pose on screen
  // only; poses and keys keep their own values.
  const behaviour = useBehaviour(canvas, assets?.rig, closeup, shown, {
    follow,
    hair,
    mouth: clip !== "Talk",
  });
  const drawn = behaviour.drawn;
  const enabled = useMemo(
    () => new Set(assets?.rig.layers.map((l) => l.id).filter((id) => !disabled.has(id))),
    [assets, disabled],
  );

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !assets) return;
    drawFrame(ctx, assets, drawn, {
      closeup,
      mesh: showMesh,
      skeleton: showSkeleton,
      enabled,
      marks: showReach ? reachZones(assets.rig, drawn) : [],
    });
  }, [assets, drawn, closeup, showMesh, showSkeleton, showReach, enabled, size]);

  const setClip = (name: string) => {
    const t = performance.now();
    setClipState(name);
    setClipStart(t);
    setNow(t);
  };
  /** Any edit during playback first freezes the frame on screen, then applies to it. */
  const edit = (change: (m: MeshPose) => MeshPose) => {
    if (clip === PAUSE) return setManual(change);
    const frozen = sampleAt(performance.now());
    setClip(PAUSE);
    setManual(
      change({
        ...frozen,
        skins: { ...assets?.rig.defaults, ...frozen.skins },
        controls: { ...assets?.rig.controlDefaults, ...frozen.controls },
      }),
    );
  };
  /** The next variant of a hand (relaxed, palm, fist) or a shoe (side, front). */
  const switchVariant = (end: string) => {
    const id = end.replace(/^wrist/, "hand").replace(/^foot/, "shoe");
    const names = Object.keys(assets?.rig.layers.find((l) => l.id === id)?.variants ?? {});
    if (names.length < 2) return;
    edit((m) => {
      const now = m.skins[id] ?? assets?.rig.defaults[id] ?? names[0];
      const next = names[(names.indexOf(now ?? "") + 1) % names.length] ?? names[0] ?? "";
      return { ...m, skins: { ...m.skins, [id]: next } };
    });
  };
  /** Clicking a hand or a foot switches it to its next shape. */
  const tap = (part: string) => {
    if (/^(wrist|foot)/.test(part)) switchVariant(part);
  };
  useSpin(drawn.body, edit);
  const limbDrag = useLimbDrag(canvas, assets?.rig, closeup, drawn, edit, {
    grab: setJoint,
    tap,
    nose: () => behaviour.show(randomEmotion(behaviour.emotion)),
  });

  const scene = (
    <canvas
      ref={canvas}
      className={styles.canvas}
      width={size[0]}
      height={size[1]}
      aria-label="The character in the current pose. Drag a hand or a foot to move the limb, or the head, neck, hair, chest or apron to turn it. Ctrl-drag anywhere to turn her round. Click a hand or a foot to switch its shape, or the nose for a random emotion."
      {...limbDrag}
    />
  );
  if (!assets) {
    return (
      <Studio title="Mesh Studio" scene={scene}>
        <Section title={error ? "Error" : "Loading…"}>
          <p className={ui.hint}>{error || "Loading the rig and textures."}</p>
        </Section>
      </Studio>
    );
  }
  const { rig } = assets;

  const loadPose = (state: MeshPose) => {
    setClip(PAUSE);
    setManual({
      angles: { ...state.angles },
      head: state.head,
      body: state.body,
      skins: { ...rig.defaults, ...state.skins },
      controls: { ...rig.controlDefaults, ...state.controls },
    });
  };
  const freeze = () => loadPose(sampleAt(performance.now()));
  const setAngle = (id: string, v: number) =>
    edit((m) => ({ ...m, angles: { ...m.angles, [id]: v } }));
  const setSkin = (id: string, v: string) =>
    edit((m) => ({ ...m, skins: { ...m.skins, [id]: v } }));
  const setControl = (values: Record<string, number>) =>
    edit((m) => ({ ...m, controls: { ...m.controls, ...values } }));
  const session = () => ({
    format: "mesh-keyframes-3",
    secondsPerSegment: 1,
    loop: true,
    pose: sampleAt(performance.now()),
    keys,
  });
  const skin = (id: string) => manual.skins[id] ?? rig.defaults[id] ?? "";
  const amount = (id: string, label: string) => (
    <Slider
      id={id}
      label={label}
      min={-100}
      max={100}
      unit="%"
      value={manual.controls[id] ?? 0}
      onChange={(v) => setControl({ [id]: v })}
    />
  );
  const look = (side: "L" | "R"): [number, number] => [
    drawn.controls[`lookX${side}`] ?? 0,
    drawn.controls[`lookY${side}`] ?? 0,
  ];
  const jointLimit = HAIR_LIMITS[joint] ?? LIMB_LIMITS[joint] ?? 90;
  const downloadRig = async () => {
    try {
      download(await exportRig(session(), ARCHIVE_URL), "character.zip");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  return (
    <Studio title="Mesh Studio" scene={scene}>
      <Section
        title="Motion"
        action={<span className={ui.value}>{clip === PAUSE ? "Manual pose" : clip}</span>}
      >
        <div className={ui.grid}>
          {CLIPS.map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={name === clip}
              onClick={() => (name === PAUSE ? freeze() : setClip(name))}
            >
              {name}
            </button>
          ))}
        </div>
        {error ? <p className={ui.hint}>{error}</p> : null}
      </Section>
      <Section
        title="Emotions"
        action={<span className={ui.value}>{behaviour.emotion ?? "Click her nose"}</span>}
      >
        <div className={ui.grid}>
          {EMOTION_NAMES.map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={name === behaviour.emotion}
              onClick={() => behaviour.show(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </Section>
      <Section title="View">
        <Segmented
          label="Camera"
          options={[
            ["full", "Full body"],
            ["face", "Face"],
          ]}
          value={closeup ? "face" : "full"}
          onChange={(v) => setCloseup(v === "face")}
        />
        <div className={ui.buttons}>
          <Check label="Mesh" checked={showMesh} onChange={setShowMesh} />
          <Check label="Bones" checked={showSkeleton} onChange={setShowSkeleton} />
          <Check label="Reach zone" checked={showReach} onChange={setShowReach} />
        </div>
      </Section>
      <Section title="Gaze and mouth">
        <div className={styles.gazeRow}>
          <GazePad
            left={look("L")}
            right={look("R")}
            disabled={follow}
            onChange={(x, y) => setControl({ lookXL: x, lookXR: x, lookYL: y, lookYR: y })}
          />
          <button
            type="button"
            disabled={follow}
            onClick={() => setControl({ lookXL: 0, lookXR: 0, lookYL: 0, lookYR: 0 })}
          >
            Centre
          </button>
        </div>
        <Check label="Follow cursor" checked={follow} onChange={setFollow} />
        <Check label="Hair physics" checked={hair} onChange={setHair} />
        <Select
          id="mouth"
          label="Lips"
          value={shown.skins.mouth ?? "smile"}
          options={MOUTHS}
          onChange={(v) => setSkin("mouth", v)}
        />
        <Slider
          id="jaw"
          label="Open"
          min={0}
          max={100}
          unit="%"
          value={Math.round(shown.controls.jaw ?? DEFAULT_OPENING)}
          onChange={(v) => setControl({ jaw: v })}
        />
      </Section>
      <Section
        title="Pose"
        action={
          <button type="button" onClick={() => loadPose(EMPTY)}>
            Reset
          </button>
        }
      >
        <Slider
          label="Head turn"
          min={-24}
          max={24}
          unit="°"
          value={manual.head}
          onChange={(v) => edit((m) => ({ ...m, head: v }))}
        />
        <Slider
          label="Head nod"
          min={-20}
          max={20}
          unit="°"
          value={manual.controls[HEAD_PITCH] ?? 0}
          onChange={(v) => setControl({ [HEAD_PITCH]: v })}
        />
        <Slider
          label="Body turn"
          min={-BODY_LIMIT}
          max={BODY_LIMIT}
          unit="°"
          value={manual.body}
          onChange={(v) => edit((m) => ({ ...m, body: v }))}
        />
        <Select
          id="joint"
          label="Joint"
          value={joint}
          options={rig.bones.flatMap(([id]): [string, string][] => {
            const label = jointLabel(id);
            return label ? [[id, label]] : [];
          })}
          onChange={setJoint}
        />
        <Slider
          label="Angle"
          min={-jointLimit}
          max={jointLimit}
          unit="°"
          value={manual.angles[joint] ?? 0}
          onChange={(v) => setAngle(joint, v)}
        />
        <p className={ui.hint}>
          Drag a hand or a foot to move the limb; drag the head, neck, hair, chest or apron to turn
          it. Click a hand or a foot to switch its shape.
        </p>
      </Section>
      <Section title="Hands and feet" collapsible>
        {SIDES.map(([side, name]) => (
          <div key={side}>
            <div className={ui.subhead}>{name}</div>
            <Select
              id={`hand${side}`}
              label="Hand"
              value={skin(`hand${side}`)}
              options={HANDS}
              onChange={(v) => setSkin(`hand${side}`, v)}
            />
            <Select
              id={`shoe${side}`}
              label="Shoe"
              value={skin(`shoe${side}`)}
              options={SHOES}
              onChange={(v) => setSkin(`shoe${side}`, v)}
            />
            {(
              [
                ["wrist", "Wrist"],
                ["foot", "Ankle"],
                ["toe", "Toe"],
              ] as const
            ).map(([base, label]) => (
              <Slider
                key={base}
                label={label}
                min={-90}
                max={90}
                unit="°"
                value={manual.angles[base + side] ?? 0}
                onChange={(v) => setAngle(base + side, v)}
              />
            ))}
          </div>
        ))}
      </Section>
      <Section title="Face" collapsible>
        {SIDES.map(([side, name]) => (
          <div key={side}>
            <div className={ui.subhead}>{name} eye</div>
            <Select
              id={`lid${side}`}
              label="Eyelid"
              value={skin(`lid${side}`)}
              options={LIDS}
              onChange={(v) => setSkin(`lid${side}`, v)}
            />
            {amount(`brow${side}`, "Brow")}
            {amount(`lidHeight${side}`, "Lid height")}
            {amount(`lookX${side}`, "Look X")}
            {amount(`lookY${side}`, "Look Y")}
          </div>
        ))}
      </Section>
      <Section title="Keyframes">
        <div className={ui.buttons}>
          <button type="button" onClick={() => setKeys([...keys, sampleAt(performance.now())])}>
            Add key
          </button>
          <button
            type="button"
            disabled={keys.length < 2}
            aria-pressed={clip === MY_ANIMATION}
            onClick={() => (clip === MY_ANIMATION ? freeze() : setClip(MY_ANIMATION))}
          >
            {clip === MY_ANIMATION ? "Stop" : "Play"}
          </button>
          <button
            type="button"
            disabled={keys.length === 0}
            onClick={() => {
              if (clip === MY_ANIMATION) freeze();
              setKeys([]);
            }}
          >
            Clear
          </button>
        </div>
        <div className={styles.keys} aria-label="Keyframes">
          {keys.map((key, i) => (
            <button
              type="button"
              // Keys are only appended or cleared, so the position is a stable identity.
              key={i}
              title={`Open key ${i + 1}`}
              aria-label={`Open key ${i + 1}`}
              onClick={() => loadPose(key)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <p className={ui.hint}>Pose the character and add keys; two keys play, one second apart.</p>
      </Section>
      <Section title="Export">
        <div className={ui.buttons}>
          <button type="button" className={ui.primary} onClick={() => void downloadRig()}>
            Download rig (.zip)
          </button>
          <button
            type="button"
            disabled={keys.length === 0}
            onClick={() =>
              download(
                new Blob([JSON.stringify(session(), null, 2)], { type: "application/json" }),
                "keyframes.json",
              )
            }
          >
            Keyframes JSON
          </button>
        </div>
      </Section>
      <Section title="Layers" collapsible>
        {[...rig.layers].reverse().map((l) => (
          <Check
            key={l.id}
            label={l.label}
            checked={!disabled.has(l.id)}
            onChange={(on) => {
              const next = new Set(disabled);
              if (on) next.delete(l.id);
              else next.add(l.id);
              setDisabled(next);
            }}
          />
        ))}
      </Section>
    </Studio>
  );
}
