import { describe, expect, it } from 'vitest';
import { readGitToken } from '../read-git-token.ts';

describe('readGitToken', () => {
  it('reads the token', () => {
    const env = {
      TUNESTRA_GIT_TOKEN: 'secret',
    };

    const token = readGitToken(env);

    expect(token).toBe('secret');
  });

  it('treats an empty value as no token', () => {
    const env = {
      TUNESTRA_GIT_TOKEN: ' ',
    };

    const token = readGitToken(env);

    expect(token).toBeUndefined();
  });

  it('has no token without the variable', () => {
    const token = readGitToken({});

    expect(token).toBeUndefined();
  });
});
