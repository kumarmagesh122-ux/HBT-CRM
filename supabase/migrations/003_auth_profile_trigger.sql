-- ============================================================================
-- HBT ONE — Automatic Profile Creation on Supabase Auth Sign-Up
-- First registered user automatically receives 'management' (Admin) role.
-- ============================================================================

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_role hbt_role;
  v_name text;
begin
  select count(*) into v_count from public.profiles;
  if v_count = 0 then
    v_role := 'management';
  else
    v_role := 'office_staff';
  end if;

  v_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(coalesce(NEW.email, 'Staff'), '@', 1)
  );

  insert into public.profiles (id, full_name, email, role, is_active)
  values (NEW.id, v_name, NEW.email, v_role, true)
  on conflict (id) do nothing;

  return NEW;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Starter construction materials (inserted only if materials table is empty)
insert into public.materials (name, name_ta, category, unit, reorder_level, opening_stock, current_stock, unit_price)
select * from (
  values
    ('OPC 53 Grade Cement', 'OPC 53 சிமெண்ட்', 'Binding', 'Bags', 100::numeric, 0::numeric, 0::numeric, 410::numeric),
    ('Fe550D TMT Steel (12mm/16mm)', 'TMT இரும்பு கம்பி', 'Reinforcement', 'Tons', 3::numeric, 0::numeric, 0::numeric, 64000::numeric),
    ('M-Sand (Plastering Grade)', 'எம்-சாண்ட் மணல்', 'Aggregates', 'Units', 6::numeric, 0::numeric, 0::numeric, 4800::numeric),
    ('Red Clay Chamber Bricks', 'செங்கல்', 'Masonry', 'Nos', 3000::numeric, 0::numeric, 0::numeric, 11::numeric)
) as v(name, name_ta, category, unit, reorder_level, opening_stock, current_stock, unit_price)
where not exists (select 1 from public.materials limit 1);
