-- Holds such as a dead hang or plank store seconds in rep_min/rep_max, so allow up to 3 minutes.
-- (Also lifts the old cap of 50 reps, which was lower than the routine screen allowed.)
-- No new tables, so no new Data API grants are needed.
alter table public.plan_exercises drop constraint plan_exercises_rep_min_check;
alter table public.plan_exercises drop constraint plan_exercises_check;
alter table public.plan_exercises
  add constraint plan_exercises_rep_min_check check (rep_min between 1 and 180),
  add constraint plan_exercises_rep_max_check check (rep_max between rep_min and 180);
