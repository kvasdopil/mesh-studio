# Mesh Studio

A browser studio for posing and animating a 2D baker character: a textured mesh with bones, linear blend skinning,
turns that use a depth map, facial controls, eyes that follow the cursor, lip sync for the Talk clip, keyframes, and
downloads of the keyframes JSON or the whole rig as a ZIP. Pose her by dragging: a hand or a foot moves the whole limb
(two-bone IK; knees bend outwards and feet stay level), and the head, neck, hair, chest or apron turns its own bone; Ctrl-drag anywhere to turn her round. Click a hand or a foot to switch its shape (relaxed, open
palm, fist; side or front shoe), and click her nose for a random emotion from the library for two seconds.

The scene fills the window; every control sits in one panel on the right (below the scene on phones).

## Run

Requires Node.js 24 and Yarn 1.

```sh
yarn install
yarn dev
```

Open <http://localhost:3000/>. `yarn build` produces a
fully static site (every route is prerendered).

## Deploy

Every push to `main` publishes the site to GitHub Pages at <https://kvasdopil.github.io/mesh-studio/>
(`.github/workflows/pages.yml`). The workflow runs the lint and type checks, then builds a static export under the
repository's path by setting `PAGES_BASE_PATH` (see `next.config.ts`). Files in `public/` are fetched through
`publicUrl()` (`src/lib/publicUrl.ts`) so they resolve under that path. To try the export locally:
`PAGES_BASE_PATH=/mesh-studio yarn build` writes `out/`. Pages must be set to deploy from GitHub Actions in the
repository settings.

## First animation

1. In Mesh Studio choose **Talk**, then set **Camera** to **Face**. The gizmo shows the gaze; **Open** shows the mouth.
2. Press **Pause**, change a joint or a hand shape, and press **Add key**. Change the pose again and add a second key.
3. Press **Play**. **Keyframes JSON** saves the keys and the current pose; **Download rig (.zip)** adds the session to
   the archive of textures and mesh. Save before reloading the page — the session lives only in the tab.

## Checks

```sh
yarn lint:full   # oxlint with type checks, oxfmt, knip, jscpd, scripts/check-source.ts
yarn typecheck
yarn check:rig   # mesh articulation: rest pose, bends, shoe triangles (writes mesh-review/articulation.json)
yarn build
```

## Rebuilding the mesh

The generator turns `assets/character.png` (1152 × 1536) into the mesh, the PNG layers, `public/mesh/rig.json` and
`public/mesh/character.zip`. It needs Python 3.12 and Inkscape CLI on `PATH`:

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-dev.txt
python mesh-tools/build.py
yarn check:rig
```

`build.py` ends by running `yarn poses`, which solves the poses the character takes (leg lifts, weight shift; arms
are solved live) over grids of goals and writes `public/mesh/poses.json`; the page interpolates them instead of running IK. Run
`yarn poses` again after changing those poses in `src/lib/character/behaviour.ts`; `yarn check:rig` fails while the
file is out of date.

Turning uses the depth map `assets/depth-raw.png` (Nano Banana 3 metric depth, decoded by `mesh-tools/depth.py`;
`assets/depth.png` is a grey preview). To request a new one, run `GEMINI_API_KEY=… python mesh-tools/depth_request.py`
with a paid-tier key, then rebuild and look at the turns: the model is not deterministic.

The mask coordinates are tuned to this illustration. The [memory bank](memory/index.md) holds the project map, the rig
contract, decisions and acceptance scenarios.
