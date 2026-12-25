import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

test('migration 0022 applies cleanly on PostgreSQL and enforces notification deduplication & new columns', async () => {
  const db = new PGlite();
  try {
    // Minimal prerequisite schemas matching Supabase auth + existing 0001-0021 tables
    await db.exec(`
      create schema if not exists auth;
      create table if not exists auth.users (id uuid primary key);
      create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
      create table if not exists public.matches (id text primary key);
      create table if not exists public.cricket_teams (id uuid primary key, owner_id uuid);
      create table if not exists public.live_tournaments (id uuid primary key, published boolean not null default true, created_at timestamptz not null default now());
      insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111');
      insert into auth.users(id) values ('22222222-2222-4222-8222-222222222222');
      insert into public.matches(id) values ('m1');
      insert into public.cricket_teams(id, owner_id) values ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111');
    `);

    const sql = readFileSync(
      new URL('../../supabase/migrations/0022_v3_authority_team_roles_and_notifications.sql', import.meta.url),
      'utf8'
    );
    await db.exec(sql);
    // Idempotent re-apply check
    await db.exec(sql);

    // Verify matches columns
    await db.query(
      `update public.matches set handover_log = $1::jsonb, pending_transfer = $2::jsonb where id = 'm1'`,
      [JSON.stringify([{ action: 'emergency-takeover' }]), JSON.stringify({ fromUserId: 'u1' })]
    );
    const m = await db.query<{ handover_log: unknown[]; pending_transfer: { fromUserId: string } }>(
      `select handover_log, pending_transfer from public.matches where id = 'm1'`
    );
    assert.equal(m.rows[0].handover_log.length, 1);
    assert.equal(m.rows[0].pending_transfer.fromUserId, 'u1');

    // Verify cricket_teams vice_captain_id, short_name, manager_ids
    await db.query(
      `update public.cricket_teams set vice_captain_id = $1, short_name = 'OMR', manager_ids = array[$1]::uuid[] where id = '33333333-3333-4333-8333-333333333333'`,
      ['22222222-2222-4222-8222-222222222222']
    );
    const t = await db.query<{ vice_captain_id: string; short_name: string; manager_ids: string[] }>(
      `select vice_captain_id, short_name, manager_ids from public.cricket_teams where id = '33333333-3333-4333-8333-333333333333'`
    );
    assert.equal(t.rows[0].vice_captain_id, '22222222-2222-4222-8222-222222222222');
    assert.equal(t.rows[0].short_name, 'OMR');
    assert.equal(t.rows[0].manager_ids.length, 1);

    // Verify tournament_notifications unique deduplication
    await db.query(
      `insert into public.tournament_notifications(user_id, dedupe_key, category, title, body) values ($1, 'reg:1', 'registration', 'Approved', 'Team approved')`,
      ['11111111-1111-4111-8111-111111111111']
    );
    await assert.rejects(() =>
      db.query(
        `insert into public.tournament_notifications(user_id, dedupe_key, category, title, body) values ($1, 'reg:1', 'registration', 'Approved', 'Dup')`,
        ['11111111-1111-4111-8111-111111111111']
      )
    );
  } finally {
    await db.close();
  }
});
