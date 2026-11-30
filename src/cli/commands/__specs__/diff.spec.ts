import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runSetup } from '../../../setup/run-setup.ts';
import { createFakeDownload, type FakeDownload } from '../../../shared/tests/download.ts';
import { createTree } from '../../../shared/tests/temp.ts';
import { describeDiff } from '../diff.ts';

const REPOSITORY = 'github:org/presets#v1';

const MANIFEST = ['name: base', 'level: base', 'permissions:', '  allow: [Bash(ls *)]', ''].join(
  '\n',
);

const SKILL = '---\nname: review\ndescription: Review a change\n---\nCheck it.\n';

type DiffProject = {
  root: string;
  projectDir: string;
  fake: FakeDownload;
};

/** A project on v1 of a git preset, locked by a first setup. */
async function createDiffProject(): Promise<DiffProject> {
  const root = await createTree({
    'project/tunestra.yaml': 'extends: ["github:org/presets/base#v1"]\nagents: [codex]\n',
    'v1/base/tunestra.preset.yaml': MANIFEST,
    'v1/base/rules/style.md': '# Style\n',
    'v1/base/rules/legacy.md': '# Legacy\n',
    'v1/base/skills/review/SKILL.md': SKILL,
    'v2/base/tunestra.preset.yaml': MANIFEST,
    'v2/base/rules/style.md': '# Style\n\nShort names.\n',
    'v2/base/rules/testing.md': '# Testing\n',
    'v2/base/skills/review/SKILL.md': SKILL,
    'v2/base/skills/review/checklist.md': '- tests\n',
  });
  const fake = createFakeDownload({
    [REPOSITORY]: join(root, 'v1'),
  });
  const projectDir = join(root, 'project');

  await runSetup(projectDir, {
    dryRun: false,
    download: fake.download,
    resolveCommit: fake.resolveCommit,
  });

  return {
    root,
    projectDir,
    fake,
  };
}

describe('describeDiff', () => {
  it('shows every artifact that the update adds, changes or removes', async () => {
    const project = await createDiffProject();
    project.fake.publish(REPOSITORY, join(project.root, 'v2'));

    const report = await describeDiff(project.projectDir, {
      update: 'all',
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    expect(report.hasChanges).toBe(true);
    expect(report.text).toContain('Rules\n  ~ style    base\n  + testing  base\n  - legacy   base');
    expect(report.text).toContain('Skills\n  ~ review  base');
    expect(report.text).not.toContain('Permissions');
    expect(report.text).toContain('https://github.com/org/presets/compare/');
  });

  it('says that there are no changes when the ref did not move', async () => {
    const project = await createDiffProject();

    const report = await describeDiff(project.projectDir, {
      update: 'all',
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    expect(report.hasChanges).toBe(false);
    expect(report.text).toContain(`${REPOSITORY} is already at the latest commit`);
    expect(report.text).toContain('tunestra update brings no changes');
  });

  it('does not change the lock file', async () => {
    const project = await createDiffProject();
    const lockPath = join(project.projectDir, 'tunestra.lock.yaml');
    const lockBefore = await readFile(lockPath, 'utf8');
    project.fake.publish(REPOSITORY, join(project.root, 'v2'));

    await describeDiff(project.projectDir, {
      update: 'all',
      download: project.fake.download,
      resolveCommit: project.fake.resolveCommit,
    });

    const lockAfter = await readFile(lockPath, 'utf8');
    expect(lockAfter).toBe(lockBefore);
  });
});
