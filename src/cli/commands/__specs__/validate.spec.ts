import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runSetup } from '../../../setup/run-setup.ts';
import { createTree } from '../../../shared/tests/temp.ts';
import { describeValidate } from '../validate.ts';

async function createSetUpProject(): Promise<string> {
  const root = await createTree({
    'project/tunestra.yaml': 'extends: [../base]\n',
    'base/tunestra.preset.yaml': 'name: base\nlevel: base\n',
    'base/rules/security.md': 'Never log tokens.\n',
  });
  const projectDir = join(root, 'project');

  await runSetup(projectDir, {
    dryRun: false,
  });

  return projectDir;
}

describe('describeValidate', () => {
  it('says that the configuration is valid', async () => {
    const projectDir = await createSetUpProject();

    const text = await describeValidate(projectDir);

    expect(text).toContain('The configuration is valid');
  });

  it('lists every problem in one error', async () => {
    const projectDir = await createSetUpProject();
    const indexPath = join(projectDir, 'AGENTS.md');
    const claudePath = join(projectDir, 'CLAUDE.md');
    await writeFile(indexPath, '# Edited\n');
    await writeFile(claudePath, '# Edited\n');

    const act = describeValidate(projectDir);

    await expect(act).rejects.toThrow('Found 2 problems');
  });
});
