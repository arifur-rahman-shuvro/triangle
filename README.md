# ত্রিভুজ (Trivuz)

SSC ও HSC শিক্ষার্থীদের জন্য বাংলা-প্রথম MCQ অনুশীলন ও মক পরীক্ষা: **বুঝি → অনুশীলন করি → আয়ত্ত করি**।

Next.js 16 · TypeScript · Tailwind 4 · Supabase (Postgres, Auth, RLS) · Cloudflare Workers (OpenNext)

## Run locally
    cp .env.example .env.local   # Supabase URL + publishable key
    npm ci && npm run dev

## Check
    npm test                     # unit tests
    npx tsc --noEmit && npx eslint src tests
    npm run build && npm run test:e2e   # public pages, route protection, offline flow, accessibility

## Database
SQL migrations in `supabase/migrations/`, applied in file-name order. Business rules live in database functions so a future Flutter client gets the same behaviour.

## Docs
`docs/` — ROADMAP, ARCHITECTURE_DECISIONS, MODULE_MAP, AUDIT, RISKS, PRODUCT_IDEAS, ADMIN_GUIDE (বাংলা), DEPLOY, DEVLOG.
