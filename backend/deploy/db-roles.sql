-- Local and CI only: the passwords here are fixed dev values. Production roles get generated ones.
-- Runs as a superuser, once, before the first migration.
create role ats_owner   login password 'dev' createdb;   -- owns schema and tables; migrations, seeds and one test database per test process
create role ats_app     login password 'dev';            -- api and worker; RLS applies
create role ats_purge   login password 'dev' bypassrls;  -- privacy.purge job only
create role ats_definer nologin bypassrls;               -- owns SECURITY DEFINER functions and public views

-- Lets migrations hand function ownership to ats_definer.
-- INHERIT FALSE: ats_owner does not pick up ats_definer's table grants.
grant ats_definer to ats_owner with inherit false, set true;

alter database ats owner to ats_owner;
create database ats_test owner ats_owner;
