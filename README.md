# VINYL DIG · THE RECORD ROOM

THE RECORD ROOM is VINYL DIG's browser-based 3D listening room. Users browse the published record catalog, select a record, move its jacket and disc to the turntable, and listen through the supported Spotify player or a user-selected local audio file.

## GitHub Pages

- Repository: `https://github.com/vinyldigstore-sketch/vinyl-dig-the-record-room`
- Project site: `https://vinyldigstore-sketch.github.io/vinyl-dig-the-record-room/`
- Vite base path: `/vinyl-dig-the-record-room/`
- The Pages workflow validates pull requests, builds the static app, and copies the built entry page to `404.html` so direct app routes can boot the SPA.

## Configure the public browser settings

In GitHub, open **Settings → Secrets and variables → Actions → Variables** and add:

| Variable | Required | Value |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Existing VINYL-DIG Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Existing project's active publishable key (preferred) |
| `VITE_SPOTIFY_CLIENT_ID` | Optional | Spotify public client ID for PKCE login and Web Playback SDK |

The workflow also accepts the existing `VITE_SUPABASE_ANON_KEY` and `VITE_SPOTIFY_CLIENT_ID` names as Actions secrets for compatibility. The Supabase URL and browser key are public client configuration: they will be embedded in the deployed JavaScript. The publishable/anon key is designed for browser use and must be protected by the existing Supabase RLS policies. **Never add a Supabase service-role key, Spotify client secret, access token, or refresh token to repository variables, secrets, or source files.**

The Spotify client ID is optional for the build and initial deployment. Without it, Spotify PKCE login and the Web Playback SDK cannot initialize; Spotify's official embed may still be available where the app has a valid album link.

## Provider configuration required for production

Before relying on authentication or Spotify login at this Pages URL:

1. Add `https://vinyldigstore-sketch.github.io/vinyl-dig-the-record-room/` and the `/auth/handoff` route to the existing Supabase Auth redirect allow list.
2. Add the exact Spotify Redirect URI `https://vinyldigstore-sketch.github.io/vinyl-dig-the-record-room/spotify/callback` to the Spotify app's allow list.
3. If another site sends a Supabase handoff to THE RECORD ROOM, configure that sender separately to target `/vinyl-dig-the-record-room/auth/handoff#token_hash=...`. This migration does not modify WordPress or the MY RECORD COLLECTION repository.

The callback receiver accepts only a one-time `token_hash` fragment, removes the fragment before verification, checks the expected Supabase project, and uses Supabase `verifyOtp`. Do not put access or refresh tokens in URLs or `postMessage`.

## Static-hosting boundaries

- **Browser capabilities:** 3D rendering, static assets, public record browsing, Supabase Auth and RLS-protected reads, Spotify PKCE/API/official embeds (subject to provider configuration), and user-selected local audio.
- **Not included:** Replit-managed API/server routes, server-side secrets, or backend functions. The current room flow does not call the Replit API server.
- Spotify playback depends on a supported browser, Spotify account/device eligibility, and the Spotify Dashboard Redirect URI. Official Embed playback retains Spotify's own control limitations.
- Supabase-backed catalog and account features require the public configuration above and the existing project's policies and redirect settings. This migration does not change the Supabase database, schema, RLS, credentials, or auth settings.

## Validation

Pull requests run dependency installation, TypeScript checks, auth handoff regression tests, and a production build. Deployment from `main` is skipped until the required Supabase URL and browser key are configured.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test:auth-handoff
pnpm build
```
