-- Import exportu z data-pipeline (export.json servírovaný cez HTTP, napr. zo sandboxu)
create extension if not exists http with schema extensions;
create schema if not exists import;
revoke all on schema import from anon, authenticated;
create table if not exists import.raw (id serial primary key, fetched_at timestamptz default now(), data jsonb);
-- insert into import.raw (data) select content::jsonb from extensions.http_get('<URL>/export.json');
-- potom: regions, categories, places, challenges, challenge_places (viď README) a 003_data_fixes.sql
