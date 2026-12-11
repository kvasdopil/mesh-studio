# Acceptance scenarios

Automated: `yarn lint:full`, `yarn build`, and `yarn check:rig` — the rest pose reproduces the source vertices, mixed
bends and the wrist move the mesh, and both shoes keep positive triangle areas in the side and front views at −80°, 0°
and +80°; drag IK reaches targets around each hand and foot within 2 px, with knees outwards and feet level; every emotion names bones, controls and variants the rig has; hands and feet twisted to ±60° flip no triangle.

Run in a browser after a UI or rendering change:

1. Dragging: a hand and a foot on each side (knees bend outwards, feet stay level), the head, the neck, the back hair,
   the chest and the apron; each drag selects its joint, and dragging again from the new pose continues smoothly. A
   click on a hand cycles relaxed, palm, fist (on a foot, side and front).
2. Mesh Studio at `/`: neutral frame, Face camera, mesh, bone and reach-zone overlays, a joint angle, mouth
   opening at 0, 20, 50, 65 and 100 for each lip shape, gaze by mouse, keys and Home, hand/shoe/lid variants on both
   sides, a hidden layer.
3. Keyframes: two keys, Play animates, Stop freezes the frame on screen, a key button reopens its pose; Keyframes JSON
   and Download rig (.zip) download, and the ZIP ends with `session.json`.
4. Every clip animates; Talk moves the jaw and the gaze can change while it plays.
5. A 375 px wide window shows the scene and the scrolling panel together.
6. Emotions: click the nose a few times (a different emotion each time, gone after two seconds, also during a clip);
   every emotion button.
