import { getClient } from './client.js';
import { getPrDetail } from './review.js';

export type MergeMethod = 'merge' | 'squash' | 'rebase';

export interface MergeValidationResult {
  canMerge: boolean;
  reason?: string;
}

export interface MergeOptions {
  owner: string;
  repo: string;
  prNumber: number;
  mergeMethod: MergeMethod;
  minApprovals: number;
  requireAllChecks: boolean;
}

export async function validateMerge(options: MergeOptions): Promise<MergeValidationResult> {
  const detail = await getPrDetail(options.owner, options.repo, options.prNumber);

  if (detail.state !== 'open') {
    return { canMerge: false, reason: `PR is not open (state: ${detail.state})` };
  }

  if (detail.isDraft) {
    return { canMerge: false, reason: 'PR is a draft' };
  }

  if (detail.hasChangesRequested) {
    return { canMerge: false, reason: 'PR has outstanding change requests' };
  }

  if (detail.approvalCount < options.minApprovals) {
    return {
      canMerge: false,
      reason: `Insufficient approvals: ${detail.approvalCount}/${options.minApprovals} required`,
    };
  }

  if (options.requireAllChecks && !detail.allChecksPass) {
    const failing = detail.checkRuns.filter(
      (r) => r.status !== 'completed' || (r.conclusion !== 'success' && r.conclusion !== 'skipped' && r.conclusion !== 'neutral')
    );
    const names = failing.map((r) => r.name).join(', ');
    return {
      canMerge: false,
      reason: `Not all checks pass. Failing/pending: ${names || 'unknown'}`,
    };
  }

  if (detail.mergeable === false) {
    return { canMerge: false, reason: 'PR has merge conflicts' };
  }

  return { canMerge: true };
}

export async function executeMerge(options: MergeOptions): Promise<void> {
  const octokit = getClient();
  await octokit.pulls.merge({
    owner: options.owner,
    repo: options.repo,
    pull_number: options.prNumber,
    merge_method: options.mergeMethod,
  });
}
