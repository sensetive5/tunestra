import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadChain } from '../../chain/load-chain.ts';
import { applyInheritance } from '../../inheritance/apply-inheritance.ts';
import { createTree } from '../../shared/tests/temp.ts';
import { renderAgentsIndex } from '../agents-index.ts';

describe('renderAgentsIndex', () => {
  it('lists rules with a policy first, with the reason', async () => {
    const root = await createTree({
      'base/tunestra.preset.yaml': [
        'name: base',
        'level: base',
        'policies:',
        '  rules:',
        '    security:',
        '      mode: locked',
        '      reason: Security review',
      ].join('\n'),
      'base/rules/security.md': 'Never log tokens.\n',
      'base/rules/naming.md': 'Name things well.\n',
      'project/tunestra.yaml': 'extends: [../base]\n',
    });
    const projectDir = join(root, 'project');
    const chain = await loadChain(projectDir);
    const resolution = applyInheritance(chain);

    const index = renderAgentsIndex(resolution);

    const mandatoryStart = index.indexOf('## Mandatory rules');
    const rulesStart = index.indexOf('## Rules');
    const rules = index.slice(rulesStart);
    expect(mandatoryStart).toBeGreaterThan(-1);
    expect(mandatoryStart).toBeLessThan(rulesStart);
    expect(index).toContain('| security | base, locked by base |  | Security review |');
    expect(rules).toContain('| naming |');
    expect(rules).not.toContain('| security |');
  });

  it('shows the description of a mandatory rule and leaves the reason empty without one', async () => {
    const root = await createTree({
      'base/tunestra.preset.yaml':
        'name: base\nlevel: base\npolicies:\n  rules:\n    security: required\n',
      'base/rules/security.md': '---\ndescription: Handling of secrets\n---\nNever log tokens.\n',
      'project/tunestra.yaml': 'extends: [../base]\n',
    });
    const projectDir = join(root, 'project');
    const chain = await loadChain(projectDir);
    const resolution = applyInheritance(chain);

    const index = renderAgentsIndex(resolution);

    expect(index).toContain('| security | base, required by base | Handling of secrets |  |');
  });

  it('has no section of mandatory rules without policies', async () => {
    const root = await createTree({
      'base/tunestra.preset.yaml': 'name: base\nlevel: base\n',
      'base/rules/naming.md': 'Name things well.\n',
      'project/tunestra.yaml': 'extends: [../base]\n',
    });
    const projectDir = join(root, 'project');
    const chain = await loadChain(projectDir);
    const resolution = applyInheritance(chain);

    const index = renderAgentsIndex(resolution);

    expect(index).not.toContain('## Mandatory rules');
  });
});
