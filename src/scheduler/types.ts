import type { MergeMethod } from '../github/merge.js';

export type ScheduleStatus = 'pending' | 'merged' | 'failed' | 'cancelled';

export interface ScheduledMerge {
  id: string;
  owner: string;
  repo: string;
  prNumber: number;
  mergeAt: string; // ISO 8601 UTC
  mergeMethod: MergeMethod;
  minApprovals: number;
  requireAllChecks: boolean;
  status: ScheduleStatus;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScheduleInput {
  owner: string;
  repo: string;
  prNumber: number;
  mergeAt: string;
  mergeMethod?: MergeMethod;
  minApprovals?: number;
  requireAllChecks?: boolean;
}
