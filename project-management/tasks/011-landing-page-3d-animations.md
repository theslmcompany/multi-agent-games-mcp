---
status: todo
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
  (TODO: pick a number, e.g. 500 kB gzipped including the 3D library)

## Done when

- Visiting `/` signed out shows the landing page with the 3D scene animating
  at a steady frame rate on a laptop and a recent phone
- With reduced motion enabled the page shows the static fallback and no
  animation loop runs
- Signing in from the call to action lands the user on their home page
- Lighthouse performance score for `/` is at or above a target (TODO: pick,
  e.g. 80 on mobile)
