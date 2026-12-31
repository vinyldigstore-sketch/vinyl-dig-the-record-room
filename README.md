# VINYL DIG · THE RECORD ROOM

THE RECORD ROOM is VINYL DIG's browser-based 3D listening room. Users browse the published record catalog, select a record, move its jacket and disc to the turntable, and listen through the supported Spotify player or a user-selected local audio file.

## GitHub Pages

- Repository: `https://github.com/vinyldigstore-sketch/vinyl-dig-the-record-room`
- Project site: `https://vinyldigstore-sketch.github.io/vinyl-dig-the-record-room/`
- Vite base path: `/vinyl-dig-the-record-room/`
- The Pages workflow builds the static app and copies the built entry page to `404.html` so direct app routes such as `/auth/handoff` and `/spotify/callback` can boot the SPA.

The workflow uses `pnpm install --frozen-lockfile`, type-checks, runs the auth handoff tests, and builds the static app. It deploys only when all required browser configuration is present. With configuration missing, validation and build still complete, while Pages artifact upload and deployment are skipped.

## GitHub Actions secrets

Add these repository **Actions secrets** before the first successful deployment:

| Secret | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Existing Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | One of the two keys is required | Existing public anon key |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | One of the two keys is required | Existing public publishable key, if used instead of the anon key |
| `VITE_SPOTIFY_CLIENT_ID` | Yes for Spotify login/playback | Spotify public client ID used by PKCE |

These `VITE_*` values are inserted into the public browser bundle during build; GitHub Secrets protect them only while Actions runs and do not make them private in the deployed app. The Supabase anon/publishable key is intended for browser use and must remain protected by the existing Supabase RLS policies. **Never add a Supabase service-role key, Spotify client secret, access token, or refresh token to GitHub Secrets or this repository.** Spotify uses the browser PKCE flow; no client secret is needed.

The published app reads Supabase directly from the browser. No Replit API server or database proxy is included.

## Provider configuration required for production

The application code does not change provider dashboards or project settings. Before relying on authentication or Spotify playback at this Pages URL:

1. Add `https://vinyldigstore-sketch.github.io/vinyl-dig-the-record-room/` and the `/auth/handoff` route to the existing Supabase Auth redirect allow list.
2. Add the exact Spotify Redirect URI `https://vinyldigstore-sketch.github.io/vinyl-dig-the-record-room/spotify/callback` to the Spotify app's allow list.
3. If another site sends a Supabase handoff to THE RECORD ROOM, configure that sender separately to target `/vinyl-dig-the-record-room/auth/handoff#token_hash=...`. This migration does not modify WordPress or the MY RECORD COLLECTION repository.

The callback receiver accepts only a one-time `token_hash` fragment, removes the fragment before verification, checks the expected Supabase project, and uses Supabase `verifyOtp`. Do not put access or refresh tokens in URLs or `postMessage`.

## Static-hosting boundaries

- **Works in a browser:** 3D rendering, static assets, record browsing, Supabase Auth and RLS-protected reads, Spotify PKCE/API/official embeds, WordPress public REST reads, and user-selected local audio.
- **Not included:** Replit-managed API/server routes, server-side secrets, or any backend function. This app's current room flow does not call the Replit API server.
- Spotify playback still depends on a supported browser, Spotify account/device eligibility, and the Spotify Dashboard Redirect URI. Official Embed playback retains Spotify's own control limitations.
- Supabase-backed catalog and account features require the Actions secrets above and the existing project's policies and redirect settings. The migration does not change the Supabase database, schema, RLS, credentials, or auth settings.

## Local checks

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test:auth-handoff
pnpm build
```
