# Deploying ত্রিভুজ to Cloudflare Workers

Path: **OpenNext (`@opennextjs/cloudflare`)** — the stable, production-grade adapter. Cloudflare now also recommends *vinext*, but it is in beta, so it is deliberately not used for production (see ROADMAP "Fixed decisions"). Revisit when vinext is GA.

Verified in the build sandbox: `next build` ✅, `opennextjs-cloudflare build` ✅, `wrangler deploy --dry-run` ✅ (5.8 MB assets, 1.2 MB gzip).
NOT verified: a real deployment and the running site (the sandbox has no Cloudflare credentials/network).

## Option A — Workers Builds from GitHub (recommended, no local tooling)
1. Cloudflare dashboard → Workers & Pages → Create → **Import a repository** → connect GitHub → `arifur-rahman-shuvro/triangle`, branch `main`.
2. Worker name: `triangle` (must match `name` in `wrangler.jsonc`; the first successful deploy created it).
3. Build command: `npx opennextjs-cloudflare build`
   Deploy command: `npx wrangler deploy`
   (Workers Builds runs `npm clean-install` itself first. Do NOT add `--legacy-peer-deps`: the dependency tree is consistent and verified with a clean install.)
4. **Build variables** (not just runtime — `NEXT_PUBLIC_*` values are baked in at build time):
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://aafbksupyahqxhxeitfn.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the `sb_publishable_…` key (public by design; safe in the browser, protected by RLS)
5. Save and deploy. The site appears at `https://triangle.<your-subdomain>.workers.dev`.

## Option B — from your computer
```
git clone https://github.com/arifur-rahman-shuvro/triangle && cd triangle
cp .env.example .env.local   # fill the two NEXT_PUBLIC_ values
npm ci
npx wrangler login
npm run deploy
```

## After the first deploy (Supabase dashboard → Authentication → URL Configuration)
- Site URL = your workers.dev (later custom) URL.
- Add it to Redirect URLs. Without this, email-confirmation and password-reset links point to the wrong place.
- Decide whether "Confirm email" stays ON (recommended for production).

## Notes
- Never put the Supabase **service role** key in build variables or the repo. The app does not use it.
- Next 16's `proxy.ts` runs on the Node runtime, which OpenNext does not support yet, so the session-refresh file is `src/middleware.ts` (edge runtime). Migrate back when OpenNext supports Node middleware.
- Use a separate Supabase project and Worker for staging before real student data arrives.

## Supabase Auth URLs (needed for password reset and email confirmation)
Authentication → URL Configuration: Site URL = the live address; Redirect URLs include `https://triangle.arifurrahmanshuvroars.workers.dev/**`.
