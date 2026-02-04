# Deploy to Vercel (with Neon Postgres)

Follow these steps so multiple people can use the app at `https://claim-drafting.vercel.app` with the same behavior as localhost.

## 1. Vercel project settings

In your Vercel project → **Settings** → **General**:

- **Framework Preset:** Other
- **Root Directory:** (leave default)
- **Build Command:** `npm run build`
- **Output Directory:** `dist/public`
- **Install Command:** `npm install` (or leave default)

## 2. Create a Neon database

1. Go to [neon.tech](https://neon.tech) and sign up.
2. Create a new project (pick a region close to you or your users).
3. In the dashboard, open **Connection details** and copy the **connection string** (URI). It looks like:
   ```
   postgresql://user:password@ep-xxx-xxx.region.aws.neon.tech/neondb?sslmode=require
   ```

## 3. Add environment variables in Vercel

1. Vercel project → **Settings** → **Environment Variables**.
2. Add each variable (use your real values; names from `.env.example`):

   | Name | Value | Notes |
   |------|--------|------|
   | `DATABASE_URL` | (Neon connection string from step 2) | **Required** |
   | `OPENAI_API_KEY` | your OpenAI key | For analysis / claims |
   | `GOOGLE_API_KEY` | your Google AI key | For problem / invention steps |
   | `PERPLEXITY_API_KEY` | your Perplexity key | For prior art search |

   Add any others from `.env.example` you use locally.  
   Apply to **Production** (and **Preview** if you want).

3. **Redeploy** after changing env vars: **Deployments** → ⋮ on latest → **Redeploy**.

## 4. Create tables in Neon (one-time)

Your app needs the database schema in Neon. From your machine:

1. In `.env`, set `DATABASE_URL` to the **same** Neon connection string you added in Vercel.
2. Run:
   ```bash
   npm run db:push
   ```
   This creates the tables in Neon. You only need to do this once (or when the schema changes).

## 5. Deploy and test

1. Push to your connected branch; Vercel will deploy automatically.
2. Open `https://claim-drafting.vercel.app` and test: create a project, run the wizard.
3. If you see **404** on `/api/***:
   - Open **Deployments** → click the latest deployment.
   - Check **Building** succeeded (no red X).
   - Open **Functions** (or **Logs**) and see if `api/index` runs when you hit the site. If the function never runs, the rewrite or build may be wrong.
   - In **Settings** → **General**, confirm **Output Directory** is `dist/public` and **Build Command** is `npm run build`.
4. If you see **500** or DB errors: check **DATABASE_URL** and that you ran `npm run db:push` against Neon.

## Summary

- **DATABASE_URL** = Neon connection string (not `localhost`).
- **Vercel** = static from `dist/public` + serverless function `api/index.ts` for all routes (API + SPA).
- **Neon** = shared Postgres so everyone using the site sees the same data.
