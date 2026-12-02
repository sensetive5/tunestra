import { GENERATED_NOTICE } from '../shared/constants/output.ts';
import type { Rule } from '../shared/types/preset.ts';
import type { Resolution, ResolvedArtifact } from '../shared/types/resolution.ts';
import {
  CHANGING_SECTION,
  renderCommands,
  renderEnv,
  renderHierarchy,
  renderMandatoryRules,
  renderMcpServers,
  renderRules,
  renderSkills,
  renderSubagents,
} from './index-sections.ts';

/**
 * AGENTS.md: an index of the setup, not the rules themselves. It lists the levels, every
 * rule, skill, command, MCP server and subagent, where each comes from and where its file is.
 * Rules with a policy come first, so that agents see what they cannot skip.
 */
export function renderAgentsIndex(resolution: Resolution): string {
  const title = `# AI agent context: ${resolution.chain.project.name}`;
  const hierarchy = renderHierarchy(resolution.chain);
  const sections = [GENERATED_NOTICE, title, hierarchy];

  const mandatoryRules = resolution.rules.filter(hasPolicy);
  const otherRules = resolution.rules.filter((rule) => hasPolicy(rule) === false);
  const hasMandatoryRules = mandatoryRules.length > 0;
  const hasRules = otherRules.length > 0;
  const hasSkills = resolution.skills.length > 0;
  const hasCommands = resolution.commands.length > 0;
  const hasMcpServers = resolution.mcp.length > 0;
  const hasSubagents = resolution.subagents.length > 0;
  const hasEnv = resolution.env.length > 0;

  if (hasMandatoryRules) {
    const rules = renderMandatoryRules(mandatoryRules);

    sections.push(rules);
  }

  if (hasRules) {
    const rules = renderRules(otherRules);

    sections.push(rules);
  }

  if (hasSkills) {
    const skills = renderSkills(resolution.skills);

    sections.push(skills);
  }

  if (hasCommands) {
    const commands = renderCommands(resolution.commands, resolution.chain.project.agents);

    sections.push(commands);
  }

  if (hasMcpServers) {
    const servers = renderMcpServers(resolution.mcp);

    sections.push(servers);
  }

  if (hasSubagents) {
    const subagents = renderSubagents(resolution.subagents);

    sections.push(subagents);
  }

  if (hasEnv) {
    const env = renderEnv(resolution.env);

    sections.push(env);
  }

  sections.push(CHANGING_SECTION);

  return `${sections.join('\n\n')}\n`;
}

function hasPolicy(rule: ResolvedArtifact<Rule>): boolean {
  return typeof rule.policy === 'object';
}
