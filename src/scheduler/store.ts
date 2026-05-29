import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { ScheduledMerge, CreateScheduleInput, ScheduleStatus } from './types.js';

const DB_PATH = process.env['DB_PATH'] ?? path.join(process.cwd(), 'data', 'prr.db');

let _db: Database.Database | null = null;

function getDb(): Database.Database {
  if (_db) return _db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = WAL');
  migrate(_db);
  return _db;
}

function migrate(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS scheduled_merges (
      id              TEXT PRIMARY KEY,
      owner           TEXT NOT NULL,
      repo            TEXT NOT NULL,
      pr_number       INTEGER NOT NULL,
      merge_at        TEXT NOT NULL,
      merge_method    TEXT NOT NULL DEFAULT 'merge',
      min_approvals   INTEGER NOT NULL DEFAULT 1,
      require_all_checks INTEGER NOT NULL DEFAULT 1,
      status          TEXT NOT NULL DEFAULT 'pending',
      failure_reason  TEXT,
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_status ON scheduled_merges(status);
    CREATE INDEX IF NOT EXISTS idx_merge_at ON scheduled_merges(merge_at);
  `);
}

function rowToSchedule(row: Record<string, unknown>): ScheduledMerge {
  return {
    id: row['id'] as string,
    owner: row['owner'] as string,
    repo: row['repo'] as string,
    prNumber: row['pr_number'] as number,
    mergeAt: row['merge_at'] as string,
    mergeMethod: row['merge_method'] as ScheduledMerge['mergeMethod'],
    minApprovals: row['min_approvals'] as number,
    requireAllChecks: Boolean(row['require_all_checks']),
    status: row['status'] as ScheduleStatus,
    failureReason: (row['failure_reason'] as string | null) ?? null,
    createdAt: row['created_at'] as string,
    updatedAt: row['updated_at'] as string,
  };
}

export function createSchedule(input: CreateScheduleInput): ScheduledMerge {
  const db = getDb();
  const now = new Date().toISOString();
  const id = randomUUID();

  db.prepare(`
    INSERT INTO scheduled_merges
      (id, owner, repo, pr_number, merge_at, merge_method, min_approvals, require_all_checks, status, created_at, updated_at)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
  `).run(
    id,
    input.owner,
    input.repo,
    input.prNumber,
    input.mergeAt,
    input.mergeMethod ?? 'merge',
    input.minApprovals !== undefined ? input.minApprovals : 1,
    input.requireAllChecks !== false ? 1 : 0,
    now,
    now
  );

  return getSchedule(id)!;
}

export function getSchedule(id: string): ScheduledMerge | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM scheduled_merges WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return row ? rowToSchedule(row) : null;
}

export function listSchedules(status?: ScheduleStatus): ScheduledMerge[] {
  const db = getDb();
  const rows = status
    ? (db.prepare('SELECT * FROM scheduled_merges WHERE status = ? ORDER BY merge_at ASC').all(status) as Record<string, unknown>[])
    : (db.prepare('SELECT * FROM scheduled_merges ORDER BY merge_at DESC').all() as Record<string, unknown>[]);
  return rows.map(rowToSchedule);
}

export function findDueSchedules(): ScheduledMerge[] {
  const db = getDb();
  const now = new Date().toISOString();
  const rows = db
    .prepare("SELECT * FROM scheduled_merges WHERE status = 'pending' AND merge_at <= ? ORDER BY merge_at ASC")
    .all(now) as Record<string, unknown>[];
  return rows.map(rowToSchedule);
}

export function updateScheduleStatus(
  id: string,
  status: ScheduleStatus,
  failureReason?: string
): void {
  const db = getDb();
  db.prepare(
    'UPDATE scheduled_merges SET status = ?, failure_reason = ?, updated_at = ? WHERE id = ?'
  ).run(status, failureReason ?? null, new Date().toISOString(), id);
}

export function cancelSchedule(id: string): boolean {
  const db = getDb();
  const schedule = getSchedule(id);
  if (!schedule || schedule.status !== 'pending') return false;
  updateScheduleStatus(id, 'cancelled');
  return true;
}
