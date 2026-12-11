# 0006. A Next.js app

**Context.** The studios were hand-written static pages: plain JS modules, two global stylesheets, assets in `dist/`,
and Playwright scripts in Python for checks.

**Decision.** The site is a Next.js App Router app on the team template (TypeScript 7, oxlint, knip, jscpd). Both pages
are client components over UI-free modules in `src/lib/`, prerendered as static routes. Assets moved to `public/`. Each
page's scene styles are a CSS module; the panel is one shared module. Tailwind's theme and utilities are imported
without its preflight, so the drawing code keeps browser default element styles. `rig.json` goes through one guard,
`parseRig`. The Playwright suite was dropped by the owner's choice; checks are `yarn lint:full`, `yarn build`,
`yarn check:rig` and the [acceptance scenarios](../spec/testing/scenarios/index.md) run in a browser.

**Consequences.** Rendering stayed byte-for-byte: the pose SVG geometry and the mesh canvas pixels match the static
version in every scenario checked at the port. Textures load with `createImageBitmap`, which also completes in a
background tab, where `HTMLImageElement.decode()` stalls. The Python generator remains for rebuilding the mesh.
