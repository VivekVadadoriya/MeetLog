-- Newer Supabase projects don't auto-grant table privileges to API roles.
-- Signed-in users get table access; row-level security ("own rows") still limits
-- them to their own data. The anon role (not signed in) gets nothing.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
