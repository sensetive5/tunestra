import { downloadTemplate } from 'giget';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GitSource } from '../../shared/types/source.ts';
import { downloadRepository } from '../download-repository.ts';

vi.mock('giget', () => ({
  downloadTemplate: vi.fn(),
}));

const SOURCE: GitSource = {
  provider: 'github',
  owner: 'org',
  repo: 'presets',
  path: 'team',
  ref: 'v1',
};

const downloadMock = vi.mocked(downloadTemplate);

describe('downloadRepository', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    downloadMock.mockReset();
  });

  it('downloads the repository with the token', async () => {
    vi.stubEnv('TUNESTRA_GIT_TOKEN', 'secret');

    await downloadRepository(SOURCE, '/cache/presets');

    expect(downloadMock).toHaveBeenCalledWith('github:org/presets#v1', {
      dir: '/cache/presets',
      force: true,
      forceClean: true,
      silent: true,
      auth: 'secret',
    });
  });

  it('downloads without auth when the token is empty, as CI sets a missing secret', async () => {
    vi.stubEnv('TUNESTRA_GIT_TOKEN', '');

    await downloadRepository(SOURCE, '/cache/presets');

    const options = downloadMock.mock.lastCall?.[1];
    expect(options).not.toHaveProperty('auth');
  });

  it('names the repository and gives advice when the download fails', async () => {
    downloadMock.mockRejectedValue(new Error('404 Not Found'));

    const act = downloadRepository(SOURCE, '/cache/presets');

    await expect(act).rejects.toThrow(
      'Could not download github:org/presets#v1: 404 Not Found. Check the name and the ref',
    );
  });
});
