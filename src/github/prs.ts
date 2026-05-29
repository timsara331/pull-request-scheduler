import { getClient } from './client.js';

export interface PrSummary {
  id: number;
  number: number;
  title: string;
  repo: string; // "owner/repo"
  owner: string;
  author: string;
  isDraft: boolean;
  reviewState: 'approved' | 'changes_requested' | 'pending' | 'none';
  checksStatus: 'success' | 'failure' | 'pending' | 'neutral';
  updatedAt: string;
  url: string;
  headSha: string;
  baseBranch: string;
  headBranch: string;
}

interface SearchIssueItem {
  id: number;
  number: number;
  title: string;
  html_url: string;
  pull_request?: {
    url: string;
    merged_at: string | null;
  };
  repository_url: string;
  user: { login: string } | null;
  draft?: boolean;
  updated_at: string;
}

export async function listPrs(): Promise<PrSummary[]> {
  const octokit = getClient();

  // Get the authenticated user
  const { data: user } = await octokit.users.getAuthenticated();
  const username = user.login;

  // Search for authored + involved PRs in parallel
  const [authoredRes, involvedRes] = await Promise.all([
    octokit.search.issuesAndPullRequests({
      q: `is:pr is:open author:${username}`,
      per_page: 100,
      sort: 'updated',
    }),
    octokit.search.issuesAndPullRequests({
      q: `is:pr is:open involves:${username} -author:${username}`,
      per_page: 100,
      sort: 'updated',
    }),
  ]);

  // Merge and deduplicate by PR id
  const seen = new Set<number>();
  const items: SearchIssueItem[] = [];
  for (const item of [...authoredRes.data.items, ...involvedRes.data.items]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      items.push(item as SearchIssueItem);
    }
  }

  // Enrich each PR with review + check state in parallel (batched to avoid hammering the API)
  const enriched = await Promise.all(
    items.map((item) => enrichPr(item, username))
  );

  return enriched.filter((pr): pr is PrSummary => pr !== null);
}

async function enrichPr(item: SearchIssueItem, _username: string): Promise<PrSummary | null> {
  const octokit = getClient();

  // Extract owner/repo from repository_url: "https://api.github.com/repos/owner/repo"
  const repoMatch = item.repository_url.match(/repos\/([^/]+)\/([^/]+)$/);
  if (!repoMatch) return null;
  const [, owner, repo] = repoMatch;

  try {
    // Fetch PR detail, reviews, and check runs in parallel
    const [prDetail, reviewsRes] = await Promise.all([
      octokit.pulls.get({ owner, repo, pull_number: item.number }),
      octokit.pulls.listReviews({ owner, repo, pull_number: item.number, per_page: 100 }),
    ]);

    const pr = prDetail.data;
    const reviews = reviewsRes.data;

    // Determine overall review state (latest review per user wins)
    const latestByUser = new Map<string, string>();
    for (const review of reviews) {
      if (review.user && review.state !== 'COMMENTED') {
        latestByUser.set(review.user.login, review.state);
      }
    }
    const states = Array.from(latestByUser.values());
    let reviewState: PrSummary['reviewState'] = 'none';
    if (states.includes('CHANGES_REQUESTED')) reviewState = 'changes_requested';
    else if (states.includes('APPROVED')) reviewState = 'approved';
    else if (reviews.length > 0) reviewState = 'pending';

    // Fetch check runs for head SHA
    let checksStatus: PrSummary['checksStatus'] = 'neutral';
    try {
      const checksRes = await octokit.checks.listForRef({
        owner,
        repo,
        ref: pr.head.sha,
        per_page: 100,
      });
      const runs = checksRes.data.check_runs;
      if (runs.length > 0) {
        if (runs.some((r) => r.conclusion === 'failure' || r.conclusion === 'action_required')) {
          checksStatus = 'failure';
        } else if (runs.some((r) => r.status !== 'completed')) {
          checksStatus = 'pending';
        } else if (runs.every((r) => r.conclusion === 'success' || r.conclusion === 'skipped' || r.conclusion === 'neutral')) {
          checksStatus = 'success';
        }
      }
    } catch {
      // checks API might not be available for all repos
    }

    return {
      id: item.id,
      number: item.number,
      title: item.title,
      repo: `${owner}/${repo}`,
      owner,
      author: item.user?.login ?? 'unknown',
      isDraft: pr.draft ?? false,
      reviewState,
      checksStatus,
      updatedAt: item.updated_at,
      url: item.html_url,
      headSha: pr.head.sha,
      baseBranch: pr.base.ref,
      headBranch: pr.head.ref,
    };
  } catch {
    return null;
  }
}
