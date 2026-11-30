import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadChain } from '../../../chain/load-chain.ts';
import { applyInheritance } from '../../../inheritance/apply-inheritance.ts';
import { BASIC_INPUT } from '../../../shared/tests/fixtures.ts';
import { createTree } from '../../../shared/tests/temp.ts';
import { describeResolution } from '../describe-resolution.ts';

describe('describeResolution', () => {
  it('shows the level, what is overridden and the file to edit', async () => {
    const projectDir = join(BASIC_INPUT, 'project');
    const chain = await loadChain(projectDir);
    const resolution = applyInheritance(chain);

    const description = describeResolution(resolution);

    expect(description).toContain(
      '  code-style            team, overrides base  ../presets/team/rules/code-style.md',
    );
    expect(description).toContain(
      'MCP servers\n  tracker  base, patched by team  ../presets/base/mcp/tracker.yaml',
    );
  });

  it('shows the policy of a protected artifact and the level that set it', async () => {
    const root = await createTree({
      'base/tunestra.preset.yaml':
        'name: base\nlevel: base\npolicies:\n  rules:\n    security: locked\n',
      'base/rules/security.md': 'Never log tokens.\n',
      'project/tunestra.yaml': 'extends: [../base]\n',
    });
    const projectDir = join(root, 'project');
    const chain = await loadChain(projectDir);
    const resolution = applyInheritance(chain);

    const description = describeResolution(resolution);

    expect(description).toContain(
      'Rules\n  security  base, locked by base  ../base/rules/security.md',
    );
  });

  it('keeps an excluded artifact in the list and names the level that excluded it', async () => {
    const projectDir = join(BASIC_INPUT, 'project');
    const chain = await loadChain(projectDir);
    const resolution = applyInheritance(chain);

    const description = describeResolution(resolution);

    expect(description).toContain(
      '  code-review   base, excluded by team  ../presets/base/skills/code-review',
    );
  });

  it('shows an excluded permission rule with its decision', async () => {
    const root = await createTree({
      'base/tunestra.preset.yaml': 'name: base\nlevel: base\npermissions:\n  allow: [Bash(ls *)]\n',
      'project/tunestra.yaml': 'extends: [../base]\nexclude:\n  permissions: [Bash(ls *)]\n',
    });
    const chain = await loadChain(join(root, 'project'));
    const resolution = applyInheritance(chain);

    const description = describeResolution(resolution);

    expect(description).toContain(
      'Permissions\n  allow Bash(ls *)  base, excluded by project  ../base/tunestra.preset.yaml',
    );
  });

  it('shows every permission rule with its decision', async () => {
    const root = await createTree({
      'tunestra.yaml': 'permissions:\n  allow: [Bash(npm test *)]\n  deny: [Read(./.env)]\n',
    });
    const chain = await loadChain(root);
    const resolution = applyInheritance(chain);

    const description = describeResolution(resolution);

    expect(description).toContain(
      'Permissions\n  allow Bash(npm test *)  project  tunestra.yaml\n  deny Read(./.env)       project  tunestra.yaml',
    );
  });
});
