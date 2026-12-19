# Supabase Database Setup for HBT ONE

1. Create a free or paid project at [supabase.com](https://supabase.com).
2. Open **SQL Editor -> New query** in your Supabase Dashboard.
3. Copy and run the single combined script:
   - `supabase/SETUP_ALL.sql`
   *(This sets up all tables, automatic `HBT-*` ID generators, Row Level Security, `hbt-files` storage bucket, Work Follow-Up Management, and the automatic first-admin profile trigger.)*
4. Copy `.env.example` to `.env` in the project root and paste your keys from **Project Settings -> API**:
   ```env
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR-ANON-PUBLIC-KEY
   ```
5. Start the app (`npm run dev`).
6. On the login screen, click **Create Account** for your first user — the first user automatically gets the **Management (Admin)** role! Additional staff can then sign up and have their roles assigned under **Settings -> Team Staff & Role Permissions**.
