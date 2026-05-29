import chalk from 'chalk';
import Table from 'cli-table3';
import { getPrDetail } from '../github/review.js';

function parsePrRef(ref: string): { owner: string; repo: string; number: number } | null {
  // Accept formats: owner/repo#123  or  owner/repo 123
  const match = ref.match(/^([^/]+)\/([^#\s]+)[#\s](\d+)$/);
  if (!match) return null;
  return { owner: match[1]!, repo: match[2]!, number: parseInt(match[3]!, 10) };
}

function colorDiffLine(line: string): string {
  if (line.startsWith('@@')) return chalk.cyan(line);
  if (line.startsWith('+')) return chalk.green(line);
  if (line.startsWith('-')) return chalk.red(line);
  return chalk.dim(line);
}

export async function reviewCommand(prRef: string): Promise<void> {
  const parsed = parsePrRef(prRef);
  if (!parsed) {
    console.error(chalk.red('Invalid PR reference. Use format: owner/repo#123'));
    process.exit(1);
  }

  console.log(chalk.dim(`Fetching ${parsed.owner}/${parsed.repo}#${parsed.number}...`));
  const pr = await getPrDetail(parsed.owner, parsed.repo, parsed.number);

  // Header
  console.log('\n' + chalk.bold.white(pr.title));
  console.log(
    chalk.cyan(`${pr.owner}/${pr.repo}`) +
    chalk.dim(` #${pr.number}`) +
    (pr.isDraft ? chalk.gray(' [draft]') : '') +
    '  ' +
    chalk.dim(`${pr.headBranch} → ${pr.baseBranch}`)
  );
  console.log(chalk.dim(`by ${pr.author}  ·  ${pr.url}`));

  // Status row
  const approvalText = pr.approvalCount > 0
    ? chalk.green(`✓ ${pr.approvalCount} approval${pr.approvalCount !== 1 ? 's' : ''}`)
    : chalk.yellow('● Awaiting review');
  const ciText = pr.checkRuns.length === 0
    ? chalk.gray('— No checks')
    : pr.allChecksPass
      ? chalk.green('✓ Checks pass')
      : chalk.red('✗ Checks failing');
  const conflictText = pr.mergeable === false ? chalk.red(' · Merge conflicts') : '';
  console.log(`\n${approvalText}  ${ciText}${conflictText}\n`);

  if (pr.body) {
    console.log(chalk.bold('Description'));
    console.log(chalk.dim('─'.repeat(60)));
    console.log(pr.body.slice(0, 500) + (pr.body.length > 500 ? chalk.dim('\n... (truncated)') : ''));
    console.log();
  }

  // Files changed
  console.log(chalk.bold(`Files changed (${pr.files.length})`));
  console.log(chalk.dim('─'.repeat(60)));
  for (const file of pr.files.slice(0, 30)) {
    const addPart = chalk.green(`+${file.additions}`);
    const delPart = chalk.red(`-${file.deletions}`);
    console.log(`  ${chalk.cyan(file.filename)} ${addPart} ${delPart}`);
  }
  if (pr.files.length > 30) {
    console.log(chalk.dim(`  ... and ${pr.files.length - 30} more files`));
  }

  // Diff (first 3 files or first 200 lines total)
  if (pr.files.some((f) => f.patch)) {
    console.log('\n' + chalk.bold('Diff (first 3 files)'));
    console.log(chalk.dim('─'.repeat(60)));
    let shown = 0;
    for (const file of pr.files) {
      if (!file.patch || shown >= 3) break;
      console.log(chalk.bold.blue(`\n  ${file.filename}`));
      const lines = file.patch.split('\n').slice(0, 60);
      for (const line of lines) console.log('  ' + colorDiffLine(line));
      if (file.patch.split('\n').length > 60) console.log(chalk.dim('  ... (truncated, use `prr web` for full diff)'));
      shown++;
    }
  }

  // Reviews
  const substantiveReviews = pr.reviews.filter((r) => r.state !== 'COMMENTED');
  if (substantiveReviews.length > 0) {
    console.log('\n' + chalk.bold('Reviews'));
    console.log(chalk.dim('─'.repeat(60)));
    for (const review of substantiveReviews) {
      const stateColor = review.state === 'APPROVED' ? chalk.green : review.state === 'CHANGES_REQUESTED' ? chalk.red : chalk.yellow;
      console.log(`  ${stateColor(review.state)}  ${chalk.bold(review.user)}  ${chalk.dim(new Date(review.submittedAt).toLocaleDateString())}`);
      if (review.body) console.log(chalk.dim('  ' + review.body.slice(0, 200)));
    }
  }

  // Check runs
  if (pr.checkRuns.length > 0) {
    console.log('\n' + chalk.bold('CI Checks'));
    console.log(chalk.dim('─'.repeat(60)));
    const table = new Table({
      head: [chalk.bold('Check'), chalk.bold('Status'), chalk.bold('Result')],
      style: { head: [], border: ['gray'] },
      colWidths: [35, 12, 12],
    });
    for (const run of pr.checkRuns) {
      const conclusionColor =
        run.conclusion === 'success' ? chalk.green :
        run.conclusion === 'failure' ? chalk.red : chalk.gray;
      table.push([run.name, chalk.dim(run.status), conclusionColor(run.conclusion ?? '—')]);
    }
    console.log(table.toString());
  }

  console.log('\n' + chalk.dim('Use `prr web` to view the full diff in your browser'));
  console.log(chalk.dim(`Use 'prr schedule ${pr.owner}/${pr.repo}#${pr.number} <datetime>' to schedule a merge\n`));
}
