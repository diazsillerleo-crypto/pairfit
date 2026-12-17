-- Supabase projects created after 30 Oct 2026 no longer give the Data API
-- (supabase-js) automatic access to new public tables: every table needs an
-- explicit GRANT. RLS policies still decide which rows each person sees.
-- Signed-out visitors (anon) get nothing.

revoke all on public.profiles from anon, authenticated;
grant select, update on public.profiles to authenticated; -- rows are created by the sign-up trigger

revoke all on public.body_metrics, public.training_setups, public.user_equipment,
  public.user_exercises, public.baseline_routines from anon;
grant select, insert, update, delete on public.body_metrics, public.training_setups,
  public.user_equipment, public.user_exercises, public.baseline_routines to authenticated;
