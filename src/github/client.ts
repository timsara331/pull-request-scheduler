import { Octokit } from '@octokit/rest';
import { paginateRest } from '@octokit/plugin-paginate-rest';
import { retry } from '@octokit/plugin-retry';
import { throttling } from '@octokit/plugin-throttling';

// Using Octokit as the exported type avoids a TypeScript portability error
// caused by the deeply inferred plugin type from @octokit/plugin-rest-endpoint-methods.
type PrrClient = InstanceType<typeof Octokit>;

let _client: PrrClient | null = null;

export function getClient(token?: string): PrrClient {
  if (_client && !token) return _client;

  const auth = token ?? process.env['GITHUB_TOKEN'];
  if (!auth) throw new Error('No GitHub token available. Run `prr list` to authenticate.');

  const PrrOctokit = Octokit.plugin(paginateRest, retry, throttling);

  _client = new PrrOctokit({
    auth,
    throttle: {
      onRateLimit: (retryAfter: number, options: { method: string; url: string }, _octokit: unknown, retryCount: number) => {
        console.warn(`Rate limit hit for ${options.method} ${options.url}. Retrying after ${retryAfter}s (attempt ${retryCount + 1})`);
        return retryCount < 2;
      },
      onSecondaryRateLimit: (retryAfter: number, options: { method: string; url: string }) => {
        console.warn(`Secondary rate limit hit for ${options.method} ${options.url}. Waiting ${retryAfter}s...`);
        return true;
      },
    },
  }) as unknown as PrrClient;

  return _client;
}

export function setClient(token: string): void {
  _client = null;
  getClient(token);
}
