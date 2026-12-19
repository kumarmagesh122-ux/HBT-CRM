# Supabase Setup for HBT ONE

1. Create a free or paid project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard and execute:
   - `supabase/migrations/001_hbt_one_schema.sql`
3. Create your staff accounts under **Authentication -> Users**, then insert their matching rows in `public.profiles` with one of the 6 roles:
   - `management`
   - `accountant`
   - `office_staff`
   - `project_manager`
   - `supervisor`
   - `store_manager`
4. Copy `.env.example` to `.env` in the project root and set:
   ```env
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR-ANON-KEY
   ```
5. Run `npm run dev` to launch HBT ONE connected to your live Supabase PostgreSQL database and Storage bucket (`hbt-files`).
