import fs from 'fs';
import os from 'os';
import path from 'path';
import { Octokit } from '@octokit/rest';

const TOKEN_CACHE_DIR = path.join(os.homedir(), '.config', 'prr');
const TOKEN_CACHE_PATH = path.join(TOKEN_CACHE_DIR, 'token.json');
const DEVICE_CODE_URL = 'https://github.com/login/device/code';
const ACCESS_TOKEN_URL = 'https://github.com/login/oauth/access_token';

interface TokenCache {
  access_token: string;
  token_type: string;
  scope: string;
}

interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

interface AccessTokenResponse {
  access_token?: string;
  token_type?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

export function loadCachedToken(): string | null {
  try {
    if (!fs.existsSync(TOKEN_CACHE_PATH)) return null;
    const data = JSON.parse(fs.readFileSync(TOKEN_CACHE_PATH, 'utf-8')) as TokenCache;
    return data.access_token ?? null;
  } catch {
    return null;
  }
}

export function saveToken(token: string, scope: string): void {
  fs.mkdirSync(TOKEN_CACHE_DIR, { recursive: true });
  const cache: TokenCache = { access_token: token, token_type: 'bearer', scope };
  fs.writeFileSync(TOKEN_CACHE_PATH, JSON.stringify(cache, null, 2), { mode: 0o600 });
}

export function clearToken(): void {
  try {
    fs.unlinkSync(TOKEN_CACHE_PATH);
  } catch {
    // already gone
  }
}

export async function validateToken(token: string): Promise<boolean> {
  try {
    const octokit = new Octokit({ auth: token });
    await octokit.users.getAuthenticated();
    return true;
  } catch {
    return false;
  }
}

async function postForm(url: string, params: Record<string, string>): Promise<string> {
  const body = new URLSearchParams(params).toString();
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body,
  });
  return res.text();
}

export async function runDeviceFlow(clientId: string): Promise<string> {
  // Step 1: request device code
  const deviceRaw = await postForm(DEVICE_CODE_URL, {
    client_id: clientId,
    scope: 'repo read:org',
  });

  let deviceData: DeviceCodeResponse;
  try {
    deviceData = JSON.parse(deviceRaw) as DeviceCodeResponse;
  } catch {
    throw new Error(`Unexpected response from GitHub device code endpoint: ${deviceRaw}`);
  }

  const { device_code, user_code, verification_uri, interval } = deviceData;

  // Step 2: display the code to the user
  console.log('\n  GitHub Authorization Required');
  console.log('  ─────────────────────────────');
  console.log(`  1. Open:  ${verification_uri}`);
  console.log(`  2. Enter: ${user_code}`);
  console.log('  Waiting for authorization...\n');

  // Try to open the browser
  try {
    const { default: open } = await import('open');
    await open(verification_uri);
  } catch {
    // ignore — user can open manually
  }

  // Step 3: poll for token
  const pollIntervalMs = (interval + 1) * 1000; // +1s buffer per GitHub docs
  const deadline = Date.now() + deviceData.expires_in * 1000;

  while (Date.now() < deadline) {
    await sleep(pollIntervalMs);

    const tokenRaw = await postForm(ACCESS_TOKEN_URL, {
      client_id: clientId,
      device_code,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });

    let tokenData: AccessTokenResponse;
    try {
      tokenData = JSON.parse(tokenRaw) as AccessTokenResponse;
    } catch {
      continue;
    }

    if (tokenData.access_token) {
      saveToken(tokenData.access_token, tokenData.scope ?? '');
      return tokenData.access_token;
    }

    if (tokenData.error === 'authorization_pending') continue;
    if (tokenData.error === 'slow_down') {
      await sleep(5000);
      continue;
    }

    throw new Error(`Authorization failed: ${tokenData.error_description ?? tokenData.error}`);
  }

  throw new Error('Device flow timed out. Please try again.');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
