VINYL DIG Central Auth — production package 0.1.12

Purpose
- One WordPress account page for the four VINYL DIG services.
- Supabase Auth handles email/password authentication.
- A one-time magic-link handoff establishes the shared browser session on the GitHub Pages origin.
- Global sign-out revokes Supabase refresh sessions; already-issued access JWTs may remain valid until expiry.

Shortcode
[vinyl_dig_account]

Admin settings
Settings > VINYL DIG Auth
The production Supabase URL and publishable key are preconfigured. Only a publishable key is used in the browser.
Never enter or store a Supabase secret or service_role key in WordPress.

Services
- MY RECORD COLLECTION
- THE RECORD ROOM
- VINYL DIG WORLD MAP
- VINYL DIG COMMUNITY

VIRTUAL RECORD ROOM is intentionally excluded and remains login-free.

Handoff flow
1. Sign in on https://vinyldigstore.com/account/
2. Select “4サービス共通ログインを有効化”.
3. The same tab completes the one-time handoff in THE RECORD ROOM.
4. After verification, the same tab returns to the VINYL DIG official homepage. The four embedded services then restore the shared Supabase session.
5. Use “中央ログアウト” from the account page to revoke refresh sessions globally.

Security notes
- The browser receives only the Supabase publishable key.
- Supabase service credentials remain in Edge Function environment variables.
- Handoff is a one-time token_hash verified by THE RECORD ROOM.
- Logout revokes refresh sessions globally; access tokens already issued can remain valid until their expiry.
