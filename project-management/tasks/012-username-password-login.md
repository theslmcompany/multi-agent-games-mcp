---
status: done
phase: 2
---

# Add username and password sign-up and sign-in

Offer an account option that does not require GitHub. Users sign up with a
username, email and password, and sign in with username and password.
Depends on task 006.

## Scope

- Enable better-auth email-and-password plus the username plugin; regenerate
  the auth schema and add a migration for the new user columns
- Portal: sign-in form (username, password), sign-up form (username, email,
  password), errors shown inline, GitHub button kept beside them
- Minimum password length enforced server-side; usernames unique,
  case-insensitive

## Done when

- A new user can sign up with username, email and password and lands on the
  signed-in home page
- Signing out and back in with username and password works; a wrong
  password shows an error and does not sign in
- `GET /api/me` returns the user after a password sign-in
- GitHub sign-in still works unchanged

## Outcome (2026-09-22)

Done. better-auth `emailAndPassword` (min length 8) plus the `username`
plugin; migration `drizzle/0001_*.sql` adds `username` and
`display_username`. Portal has Sign in / Create account tabs with inline
errors and the GitHub button beneath. Verified against Postgres: sign-up
lands on the signed-in home (browser), sign-out, wrong password rejected
(401), sign-in with mixed-case username works, duplicate username and short
password rejected (400), `/api/me` reflects the session. GitHub redirect
still issued; a real GitHub sign-in remains blocked on the OAuth app
credentials (task 006).
