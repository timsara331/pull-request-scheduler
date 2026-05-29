import { loadCachedToken, validateToken, runDeviceFlow } from './oauth.js';

export async function getAuthToken(): Promise<string> {
  // 1. Try cached token
  const cached = loadCachedToken();
  if (cached) {
    const valid = await validateToken(cached);
    if (valid) return cached;
    console.log('Cached token is invalid or expired, re-authenticating...');
  }

  // 2. Run device flow
  const clientId = process.env['GITHUB_CLIENT_ID'];
  if (!clientId) {
    throw new Error(
      'GITHUB_CLIENT_ID is not set. Copy .env.example to .env and add your GitHub OAuth App client ID.\n' +
        'Create one at: https://github.com/settings/developers'
    );
  }

  const token = await runDeviceFlow(clientId);
  console.log('  Authenticated successfully!\n');
  return token;
}
