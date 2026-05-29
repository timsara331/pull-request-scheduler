import { getClient } from './client.js';

export interface PrFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
}

export interface PrReview {
  id: number;
  user: string;
  state: string;
  body: string;
  submittedAt: string;
}

export interface PrComment {
  id: number;
  user: string;
  body: string;
  createdAt: string;
  path?: string;
  line?: number;
}

export interface CheckRun {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  url: string | null;
}

export interface PrDetail {
  number: number;
  title: string;
  body: string | null;
  state: string;
  isDraft: boolean;
  author: string;
  baseBranch: string;
  headBranch: string;
  headSha: string;
  repo: string;
  owner: string;
  url: string;
  createdAt: string;
  updatedAt: string;
  mergeable: boolean | null;
  files: PrFile[];
  reviews: PrReview[];
  comments: PrComment[];
  checkRuns: CheckRun[];
  approvalCount: number;
  hasChangesRequested: boolean;
  allChecksPass: boolean;
}

export async function getPrDetail(owner: string, repo: string, prNumber: number): Promise<PrDetail> {
  const octokit = getClient();

  const [prRes, filesRes, reviewsRes, prCommentsRes, issueCommentsRes] = await Promise.all([
    octokit.pulls.get({ owner, repo, pull_number: prNumber }),
    octokit.pulls.listFiles({ owner, repo, pull_number: prNumber, per_page: 100 }),
    octokit.pulls.listReviews({ owner, repo, pull_number: prNumber, per_page: 100 }),
    octokit.pulls.listReviewComments({ owner, repo, pull_number: prNumber, per_page: 100 }),
    octokit.issues.listComments({ owner, repo, issue_number: prNumber, per_page: 100 }),
  ]);

  const pr = prRes.data;

  // Check runs
  let checkRuns: CheckRun[] = [];
  try {
    const checksRes = await octokit.checks.listForRef({
      owner,
      repo,
      ref: pr.head.sha,
      per_page: 100,
    });
    checkRuns = checksRes.data.check_runs.map((r) => ({
      id: r.id,
      name: r.name,
      status: r.status,
      conclusion: r.conclusion ?? null,
      url: r.html_url ?? null,
    }));
  } catch {
    // checks not available
  }

  // Latest review state per reviewer
  const latestByUser = new Map<string, string>();
  for (const review of reviewsRes.data) {
    if (review.user && review.state !== 'COMMENTED') {
      latestByUser.set(review.user.login, review.state);
    }
  }
  const reviewStates = Array.from(latestByUser.values());
  const approvalCount = reviewStates.filter((s) => s === 'APPROVED').length;
  const hasChangesRequested = reviewStates.includes('CHANGES_REQUESTED');

  const allChecksPass =
    checkRuns.length > 0 &&
    checkRuns.every(
      (r) =>
        r.status === 'completed' &&
        (r.conclusion === 'success' || r.conclusion === 'skipped' || r.conclusion === 'neutral')
    );

  const reviews: PrReview[] = reviewsRes.data.map((r) => ({
    id: r.id,
    user: r.user?.login ?? 'unknown',
    state: r.state,
    body: r.body ?? '',
    submittedAt: r.submitted_at ?? '',
  }));

  const comments: PrComment[] = [
    ...prCommentsRes.data.map((c) => ({
      id: c.id,
      user: c.user?.login ?? 'unknown',
      body: c.body ?? '',
      createdAt: c.created_at,
      path: c.path,
      line: c.line ?? c.original_line ?? undefined,
    })),
    ...issueCommentsRes.data.map((c) => ({
      id: c.id,
      user: c.user?.login ?? 'unknown',
      body: c.body ?? '',
      createdAt: c.created_at,
    })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    number: pr.number,
    title: pr.title,
    body: pr.body,
    state: pr.state,
    isDraft: pr.draft ?? false,
    author: pr.user?.login ?? 'unknown',
    baseBranch: pr.base.ref,
    headBranch: pr.head.ref,
    headSha: pr.head.sha,
    repo,
    owner,
    url: pr.html_url,
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    mergeable: pr.mergeable ?? null,
    files: filesRes.data.map((f) => ({
      filename: f.filename,
      status: f.status,
      additions: f.additions,
      deletions: f.deletions,
      patch: f.patch,
    })),
    reviews,
    comments,
    checkRuns,
    approvalCount,
    hasChangesRequested,
    allChecksPass,
  };
}
