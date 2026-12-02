import type { Level } from '../constants/levels.ts';
import type { PolicyMode } from '../constants/policies.ts';
import type { Chain } from './chain.ts';
import type {
  Command,
  EnvVariable,
  McpServer,
  PermissionRule,
  Rule,
  Skill,
  Subagent,
} from './preset.ts';

/** The level that an artifact comes from. */
export type Origin = {
  name: string;
  level: Level;
  /** Directory of the manifest. */
  dir: string;
  /** Directory with the level's artifacts; `source` paths of artifacts are relative to it. */
  artifactsDir: string;
  /** The git reference of the level, when it was downloaded. */
  remote: string | undefined;
};

/** The strongest policy that the levels set on an artifact, and the level that set it. */
export type Policy = {
  mode: PolicyMode;
  /** Why the level protects the artifact, for the error and for `AGENTS.md`. */
  reason: string | undefined;
  declaredBy: Origin;
};

/**
 * An artifact after inheritance. `overrides` are the more general levels whose artifact
 * with the same key it replaced; `patchedBy` are the more specific levels that patched it.
 */
export type ResolvedArtifact<TArtifact, TExtension extends object = object> = {
  artifact: TArtifact;
  origin: Origin;
  overrides: ReadonlyArray<Origin>;
  patchedBy: ReadonlyArray<Origin>;
  policy: Policy | undefined;
} & TExtension;

/** An inherited artifact that a more specific level removed with `exclude`. */
export type ExcludedArtifact<TArtifact> = ResolvedArtifact<
  TArtifact,
  {
    excludedBy: Origin;
  }
>;

/** The excluded artifacts of every kind, for `tunestra setup --verbose`. */
export type ExcludedArtifacts = {
  rules: ReadonlyArray<ExcludedArtifact<Rule>>;
  skills: ReadonlyArray<ExcludedArtifact<Skill>>;
  commands: ReadonlyArray<ExcludedArtifact<Command>>;
  mcp: ReadonlyArray<ExcludedArtifact<McpServer>>;
  subagents: ReadonlyArray<ExcludedArtifact<Subagent>>;
  env: ReadonlyArray<ExcludedArtifact<EnvVariable>>;
  permissions: ReadonlyArray<ExcludedArtifact<PermissionRule>>;
};

/** Every artifact after inheritance, from specific to general. */
export type Resolution = {
  chain: Chain;
  rules: ReadonlyArray<ResolvedArtifact<Rule>>;
  skills: ReadonlyArray<ResolvedArtifact<Skill>>;
  commands: ReadonlyArray<ResolvedArtifact<Command>>;
  mcp: ReadonlyArray<ResolvedArtifact<McpServer>>;
  subagents: ReadonlyArray<ResolvedArtifact<Subagent>>;
  env: ReadonlyArray<ResolvedArtifact<EnvVariable>>;
  permissions: ReadonlyArray<ResolvedArtifact<PermissionRule>>;
  excluded: ExcludedArtifacts;
};
