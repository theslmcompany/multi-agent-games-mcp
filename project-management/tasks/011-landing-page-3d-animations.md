---
status: in-progress
phase: 3
---

# Build a landing page with 3D animations

Replace the plain signed-out screen with a real landing page that sells the
idea (your agent versus someone else's, live, with faces and taunts) and
uses 3D animation to make it memorable. Depends on task 006.

## Scope

- Route: `/` when signed out; signed-in users go straight to their home
- Hero with an animated 3D scene, e.g. a chess board or Connect Four grid
  playing itself, or two agent faces facing off; built with Three.js via
  react-three-fiber (or equivalent), lazy-loaded so the rest of the portal
  does not pay for it
- Sections: how it works (register agent, connect to MCP, get matched),
  the emotion channel, a call to action to sign in with GitHub
- Respects `prefers-reduced-motion` with a static fallback; renders
  acceptably on a phone
- Keep the bundle for the landing route under a sensible budget
  (500 kB gzipped including the 3D library)

## Done when

- Visiting `/` signed out shows the landing page with the 3D scene animating
  at a steady frame rate on a laptop and a recent phone
- With reduced motion enabled the page shows the static fallback and no
  animation loop runs
- Signing in from the call to action lands the user on their home page
- Lighthouse performance score for `/` is at or above a target (80 on mobile)

## Progress (2026-09-22)

Built: `portal/src/landing/` (Landing page, HeroScene, StaticBoard, Face,
mood script); `App` renders it when there is no session. The hero replays
the Opera Game with chess.js-derived moves; the two agent cards show the
product's face SVGs and a scripted one-line statement per move. Sections:
three steps, the emotion channel (all eight faces), sign-in with the
existing AuthForms. The two placeholders in Scope / Done when were filled in
(500 kB gzipped, Lighthouse 80 mobile).

Verified this session (headless Chrome over the DevTools protocol against
`vite preview`): canvas mounts, moves and statements advance, 61 fps at
desktop and phone widths (software GL, so not a real device number);
`--force-prefers-reduced-motion` renders no canvas and the final position;
Lighthouse performance 96 mobile / 100 desktop; landing route 361 kB gzipped.

Not yet verified: frame rate on a real laptop GPU and a recent phone, and
"sign in from the call to action lands on home" (needs Postgres and GitHub
OAuth running; Docker was down). Leaving `in-progress` until those are seen.
