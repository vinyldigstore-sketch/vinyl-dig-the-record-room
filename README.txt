VINYL DIG Central Auth — production package 0.1.13

Purpose
- One WordPress account page for the four VINYL DIG services.
- Supabase Auth handles email/password authentication.
- After the user selects central login, the same browser tab returns to the official VINYL DIG homepage.
- The homepage hands the session to the four embedded services through origin-checked postMessage messages. Each app stores and validates the session in its own iframe storage partition.
- Global sign-out revokes Supabase refresh sessions; already-issued access JWTs may remain valid until expiry.

Shortcode
[vinyl_dig_account]

Admin settings
Settings > VINYL DIG Auth
The production Supabase URL and publishable key are preconfigured. Only a publishable key is used in browser code.
Never enter or store a Supabase secret or service_role key in WordPress.

Services that receive central login
- MY RECORD COLLECTION
- THE RECORD ROOM
- VINYL DIG WORLD MAP
- VINYL DIG COMMUNITY

VIRTUAL RECORD ROOM is intentionally excluded and remains login-free.

Handoff flow
1. Sign in on https://vinyldigstore.com/account/
2. Select “4サービス共通ログインを有効化”.
3. The same tab returns to https://vinyldigstore.com/.
4. The homepage removes the short-lived session fragment immediately, then sends the session only to the four known GitHub Pages iframes.
5. Each embedded service validates the session with Supabase before acknowledging success to the homepage.
6. Use “中央ログアウト” from the account page to revoke refresh sessions globally.

Security notes
- Browser code uses only the Supabase publishable key.
- Supabase secret credentials remain in Edge Function environment variables.
- Session data is carried temporarily in the browser URL fragment, which is removed immediately by the homepage head script before page content scripts run.
- postMessage handoff is restricted to the exact homepage origin, iframe source, and service target.
- Logout revokes refresh sessions globally; access tokens already issued can remain valid until their expiry.
