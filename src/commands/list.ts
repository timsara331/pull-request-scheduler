import chalk from 'chalk';
import Table from 'cli-table3';
import { listPrs } from '../github/prs.js';

const REVIEW_COLORS: Record<string, (s: string) => string> = {
  approved: chalk.green,
  changes_requested: chalk.red,
  pending: chalk.yellow,
  none: chalk.gray,
};

const REVIEW_LABELS: Record<string, string> = {
  approved: '✓ Approved',
  changes_requested: '✗ Changes',
  pending: '● Review',
  none: '— None',
};

const CHECK_COLORS: Record<string, (s: string) => string> = {
  success: chalk.green,
  failure: chalk.red,
  pending: chalk.yellow,
  neutral: chalk.gray,
};

const CHECK_LABELS: Record<string, string> = {
  success: '✓ Pass',
  failure: '✗ Fail',
  pending: '● Running',
  neutral: '— N/A',
};

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export async function listCommand(): Promise<void> {
  console.log(chalk.dim('Fetching pull requests...'));

  const prs = await listPrs();

  if (prs.length === 0) {
    console.log(chalk.yellow('No open pull requests found.'));
    return;
  }

  const table = new Table({
    head: [
      chalk.bold('PR'),
      chalk.bold('Title'),
      chalk.bold('Reviews'),
      chalk.bold('Checks'),
      chalk.bold('Updated'),
    ],
    colWidths: [24, 45, 14, 10, 10],
    style: { head: [], border: ['gray'] },
    wordWrap: true,
  });

  for (const pr of prs) {
    const reviewFn = REVIEW_COLORS[pr.reviewState] ?? chalk.gray;
    const checkFn = CHECK_COLORS[pr.checksStatus] ?? chalk.gray;

    table.push([
      chalk.cyan(`${pr.repo}`) + '\n' + chalk.dim(`#${pr.number}${pr.isDraft ? ' [draft]' : ''}`),
      pr.title,
      reviewFn(REVIEW_LABELS[pr.reviewState] ?? pr.reviewState),
      checkFn(CHECK_LABELS[pr.checksStatus] ?? pr.checksStatus),
      chalk.dim(timeAgo(pr.updatedAt)),
    ]);
  }

  console.log(table.toString());
  console.log(chalk.dim(`\n${prs.length} open PR${prs.length !== 1 ? 's' : ''}`));
  console.log(chalk.dim('Use `prr review <owner/repo#number>` to view details'));
}
