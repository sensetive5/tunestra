import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadChain } from '../../chain/load-chain.ts';
import { createTree } from '../../shared/tests/temp.ts';
import { applyInheritance } from '../apply-inheritance.ts';

const BASE_FILES = {
  'base/rules/security.md': 'Never log tokens.\n',
  'base/mcp/tracker.yaml': 'command: base-tracker\n',
};

/** A base level that sets `policies`, and a project that extends it. */
async function loadWithPolicies(policies: ReadonlyArray<string>, project: ReadonlyArray<string>) {
  const root = await createTree({
    ...BASE_FILES,
    'base/tunestra.preset.yaml': ['name: base', 'level: base', 'policies:', ...policies].join('\n'),
    'project/tunestra.yaml': ['extends: [../base]', ...project].join('\n'),
  });
  const projectDir = join(root, 'project');

  return loadChain(projectDir);
}

describe('policies', () => {
  it('marks a protected artifact with its mode and the level that set it', async () => {
    const chain = await loadWithPolicies(['  rules:', '    security: locked'], []);

    const resolution = applyInheritance(chain);

    const [security] = resolution.rules;
    expect(security?.policy?.mode).toBe('locked');
    expect(security?.policy?.declaredBy.name).toBe('base');
  });

  it('does not let a more specific level exclude a required artifact', async () => {
    const chain = await loadWithPolicies(
      ['  rules:', '    security: required'],
      ['exclude:', '  rules: [security]'],
    );

    const act = () => applyInheritance(chain);

    expect(act).toThrow('exclude.rules lists "security", but base made it required');
  });

  it('lets a more specific level patch a required MCP server', async () => {
    const chain = await loadWithPolicies(
      ['  mcp:', '    tracker: required'],
      ['overrides:', '  mcp:', '    tracker:', '      command: project-tracker'],
    );

    const resolution = applyInheritance(chain);

    const [tracker] = resolution.mcp;
    expect(tracker?.artifact.config.command).toBe('project-tracker');
  });

  it('does not let a more specific level patch a locked MCP server', async () => {
    const chain = await loadWithPolicies(
      ['  mcp:', '    tracker: locked'],
      ['overrides:', '  mcp:', '    tracker:', '      command: project-tracker'],
    );

    const act = () => applyInheritance(chain);

    expect(act).toThrow('overrides.mcp patches "tracker", but base locked it');
  });

  it('does not let a more specific level replace a locked rule', async () => {
    const root = await createTree({
      ...BASE_FILES,
      'base/tunestra.preset.yaml':
        'name: base\nlevel: base\npolicies:\n  rules:\n    security: locked\n',
      'project/tunestra.yaml': 'extends: [../base]\n',
      'project/.tunestra/rules/security.md': 'Log what you want.\n',
    });
    const projectDir = join(root, 'project');
    const chain = await loadChain(projectDir);

    const act = () => applyInheritance(chain);

    expect(act).toThrow('has its own rules "security", but base locked it');
  });

  it('does not let a more specific level weaken a policy', async () => {
    const chain = await loadWithPolicies(
      ['  rules:', '    security: locked'],
      ['policies:', '  rules:', '    security: required'],
    );

    const act = () => applyInheritance(chain);

    expect(act).toThrow('makes "security" required, but base made it locked');
  });

  it('lets a more specific level make a policy stricter', async () => {
    const chain = await loadWithPolicies(
      ['  rules:', '    security: required'],
      ['policies:', '  rules:', '    security: locked'],
    );

    const resolution = applyInheritance(chain);

    const [security] = resolution.rules;
    expect(security?.policy?.mode).toBe('locked');
    expect(security?.policy?.declaredBy.level).toBe('project');
  });

  it('reports a policy for an artifact that no level has', async () => {
    const chain = await loadWithPolicies(['  env:', '    HTTPS_PROXY: locked'], []);

    const act = () => applyInheritance(chain);

    expect(act).toThrow('policies.env lists "HTTPS_PROXY", but neither this level');
  });

  it('names the reason of the policy in the error', async () => {
    const chain = await loadWithPolicies(
      ['  rules:', '    security:', '      mode: required', '      reason: Security review'],
      ['exclude:', '  rules: [security]'],
    );

    const act = () => applyInheritance(chain);

    expect(act).toThrow('base made it required (Security review), so a more specific level');
  });

  it('keeps the policy of the general level when a specific level repeats the mode', async () => {
    const chain = await loadWithPolicies(
      ['  rules:', '    security:', '      mode: locked', '      reason: Security review'],
      ['policies:', '  rules:', '    security:', '      mode: locked', '      reason: Ours'],
    );

    const resolution = applyInheritance(chain);

    const [security] = resolution.rules;
    expect(security?.policy?.reason).toBe('Security review');
    expect(security?.policy?.declaredBy.name).toBe('base');
  });
});
