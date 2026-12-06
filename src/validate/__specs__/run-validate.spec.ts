import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runSetup } from '../../setup/run-setup.ts';
import { createFakeDownload, type FakeDownload } from '../../shared/tests/download.ts';
import { createTree } from '../../shared/tests/temp.ts';
import { runValidate } from '../run-validate.ts';

const REPOSITORY = 'github:org/presets#v1';

const CONFIG = 'extends: ["github:org/presets/base#v1"]\nagents: [claude]\n';

type ValidateProject = {
  root: string;
  projectDir: string;
  configPath: string;
  lockPath: string;
  fake: FakeDownload;
};

/** A project on a git preset after its first setup. */
async function createValidateProject(): Promise<ValidateProject> {
  const root = await createTree({
    'project/tunestra.yaml': CONFIG,
    'repo/base/tunestra.preset.yaml': 'name: base\nlevel: base\nenv:\n  MCP_TIMEOUT: 1000\n',
    'repo/base/rules/security.md': 'Never log tokens.\n',
    'other/tunestra.preset.yaml': 'name: other\nlevel: base\n',
  });
  const repositoryDir = join(root, 'repo');
  const fake = createFakeDownload({
    [REPOSITORY]: repositoryDir,
  });
  const projectDir = join(root, 'project');
  const configPath = join(projectDir, 'tunestra.yaml');
  const lockPath = join(projectDir, 'tunestra.lock.yaml');

  await runSetup(projectDir, {
    dryRun: false,
    download: fake.download,
    resolveCommit: fake.resolveCommit,
  });

  return {
    root,
    projectDir,
    configPath,
    lockPath,
    fake,
  };
}

describe('runValidate', () => {
  it('finds no problems right after setup', async () => {
    const project = await createValidateProject();

    const report = await runValidate(project.projectDir, {
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    expect(report.problems).toEqual([]);
  });

  it('reports a committed file that was edited by hand', async () => {
    const project = await createValidateProject();
    const indexPath = join(project.projectDir, 'AGENTS.md');
    await writeFile(indexPath, '# Edited\n');

    const report = await runValidate(project.projectDir, {
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    expect(report.problems).toEqual([
      'AGENTS.md differs from what tunestra setup writes. Do not edit it by hand: change tunestra.yaml and its presets, run tunestra setup and commit AGENTS.md',
    ]);
  });

  it('reports a git source that the lock file misses', async () => {
    const project = await createValidateProject();
    await rm(project.lockPath);

    const report = await runValidate(project.projectDir, {
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    expect(report.problems).toEqual([
      `tunestra.lock.yaml has no commit for ${REPOSITORY}. Run tunestra setup and commit tunestra.lock.yaml`,
    ]);
  });

  it('reports a source that the lock file keeps but no preset uses', async () => {
    const project = await createValidateProject();
    await writeFile(project.configPath, 'extends: [../other]\n');

    const report = await runValidate(project.projectDir, {
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    expect(report.problems).toContain(
      'tunestra.lock.yaml keeps github:org/presets#v1, which no preset uses now. Run tunestra setup and commit tunestra.lock.yaml',
    );
  });

  it('stops when a level breaks a policy', async () => {
    const project = await createValidateProject();
    const manifest = 'name: base\nlevel: base\npolicies:\n  rules:\n    security: locked\n';
    const manifestPath = join(project.root, 'repo/base/tunestra.preset.yaml');
    const repositoryDir = join(project.root, 'repo');
    const config = `${CONFIG}exclude:\n  rules: [security]\n`;
    await writeFile(manifestPath, manifest);
    project.fake.publish(REPOSITORY, repositoryDir);
    await rm(project.lockPath);
    await writeFile(project.configPath, config);

    const act = runValidate(project.projectDir, {
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    await expect(act).rejects.toThrow('but base made it locked');
  });

  it('accepts a committed file that git checked out with \\r\\n', async () => {
    const project = await createValidateProject();
    const indexPath = join(project.projectDir, 'AGENTS.md');
    const index = await readFile(indexPath, 'utf8');
    const windowsIndex = index.replaceAll('\n', '\r\n');
    await writeFile(indexPath, windowsIndex);

    const report = await runValidate(project.projectDir, {
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    expect(report.problems).toEqual([]);
  });

  it('reports a committed file that is missing', async () => {
    const project = await createValidateProject();
    const indexPath = join(project.projectDir, 'AGENTS.md');
    await rm(indexPath);

    const report = await runValidate(project.projectDir, {
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    expect(report.problems).toEqual([
      'AGENTS.md is missing. Run tunestra setup and commit AGENTS.md',
    ]);
  });

  it('reports a committed directory in place of a file', async () => {
    const project = await createValidateProject();
    const indexPath = join(project.projectDir, 'AGENTS.md');
    await rm(indexPath);
    await mkdir(indexPath);

    const report = await runValidate(project.projectDir, {
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    expect(report.problems).toHaveLength(1);
  });

  it('stops when the files of a source differ from the lock file', async () => {
    const project = await createValidateProject();
    const rulePath = join(project.root, 'repo/base/rules/security.md');
    await writeFile(rulePath, 'Log what you want.\n');

    const act = runValidate(project.projectDir, {
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    await expect(act).rejects.toThrow('differ from tunestra.lock.yaml');
  });
});
