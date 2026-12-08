import { GIT_TOKEN_VARIABLE } from '../shared/constants/sources.ts';

/**
 * The token for private repositories. CI passes an empty value when the secret is missing;
 * such a token is no token, so that public repositories still work.
 */
export function readGitToken(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const value = env[GIT_TOKEN_VARIABLE] ?? '';
  const token = value.trim();

  if (token === '') {
    return undefined;
  }

  return token;
}
