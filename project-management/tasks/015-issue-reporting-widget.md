---
status: blocked
phase: 3
---

# Add an in-portal "Report an issue" widget using Sentry User Feedback

Give portal users a one-click way to report a bug or confusing behaviour
without leaving the page, and give us the context (URL, browser, recent
JS errors, optional screenshot) needed to act on it. Uses Sentry's User
Feedback widget rather than a home-grown form so this is a few lines of
setup, and it doubles as client-side error capture for the portal.

## Scope

- `SENTRY_DSN` is an optional server env var; the server exposes it (and
  nothing secret) at `GET /api/config` so the Docker image stays generic
  and the DSN is set per deployment, not baked in at build time
- The portal fetches `/api/config` at startup and, only if a DSN is set,
  dynamically imports a Sentry chunk and initialises it with the feedback
  widget (floating "Report an issue" button, screenshots on, themed to the
  portal's dark palette); no DSN means no Sentry code is downloaded
- Signed-in users are attached to reports (`Sentry.setUser`) and cleared on
  sign-out
- Document the variable in `.env.example`, README and the Portainer stack

## Done when

- With `SENTRY_DSN` unset, `pnpm build` succeeds, the landing route ships no
  Sentry chunk, and the portal shows no feedback button
- With `SENTRY_DSN` set, every portal route shows a "Report an issue"
  button; submitting it creates a User Feedback item in the Sentry project
  with the URL and, when signed in, the user's name and email
- `GET /api/config` returns `{ "sentryDsn": <string|null> }` and no other
  env values
- `pnpm typecheck` and `pnpm test` pass

## Progress (2026-09-23)

Implemented and verified locally: `/api/config` returns the DSN or null;
with a DSN set headless Chrome shows the `#sentry-feedback` host on the
landing page, without one it is absent; Sentry is a separate 47 kB gzip
chunk not referenced from index.html; typecheck, tests and build pass.
Remaining: create the Sentry project, set `SENTRY_DSN` in the deployment,
and submit one report end-to-end to confirm it lands with the user attached.

## Blocked on

Blocked: the feedback widget is replaced by our own (task 045). Sentry error capture stays.
