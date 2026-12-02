-- Explicit grants. Newer Supabase projects may not expose new tables to
-- the API roles automatically; row level security still decides which
-- rows each user can see.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
