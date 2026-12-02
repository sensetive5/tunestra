import type { ArtifactKind } from '../shared/constants/artifacts.ts';
import { POLICY_STRENGTH, PolicyMode } from '../shared/constants/policies.ts';
import type { Preset } from '../shared/types/preset.ts';
import type {
  ExcludedArtifact,
  Origin,
  Policy,
  ResolvedArtifact,
} from '../shared/types/resolution.ts';

type KeyedArtifact = {
  key: string;
};

/** Changes the inherited artifacts of a level before its own artifacts are added. */
export type PatchArtifacts<TArtifact> = (
  inherited: Map<string, ResolvedArtifact<TArtifact>>,
  level: Preset,
) => ReadonlyArray<string>;

export type Inheritance<TArtifact> = {
  /** From specific to general, in the order of the files inside each level. */
  artifacts: ReadonlyArray<ResolvedArtifact<TArtifact>>;
  /** In the order of the levels that excluded them. */
  excluded: ReadonlyArray<ExcludedArtifact<TArtifact>>;
  problems: ReadonlyArray<string>;
};

/** What `exclude` of one level removed, and the keys that it could not find. */
export type Exclusion<TArtifact> = {
  excluded: ReadonlyArray<ExcludedArtifact<TArtifact>>;
  problems: ReadonlyArray<string>;
};

/** The policies set so far, by the key of the artifact. */
type Protections = Map<string, Policy>;

/**
 * Walks the levels from general to specific. On each level: drop the excluded keys, patch
 * the inherited artifacts, add the level's own artifacts, then read its policies; the same
 * key replaces the inherited one. A policy of a general level stops the more specific
 * levels from excluding (`required`) or changing (`locked`) the artifact.
 */
export function inheritArtifacts<TArtifact extends KeyedArtifact>(
  levels: ReadonlyArray<Preset>,
  kind: ArtifactKind,
  selectArtifacts: (level: Preset) => ReadonlyArray<TArtifact>,
  patchArtifacts: PatchArtifacts<TArtifact> = skipPatches,
): Inheritance<TArtifact> {
  const inherited = new Map<string, ResolvedArtifact<TArtifact>>();
  const protections: Protections = new Map();
  const excluded: Array<ExcludedArtifact<TArtifact>> = [];
  const problems: Array<string> = [];

  for (const level of levels) {
    const exclusion = excludeArtifacts(inherited, protections, level, kind);
    const patchProblems = patchUnlocked(inherited, protections, level, kind, patchArtifacts);
    const ownArtifacts = selectArtifacts(level);
    const origin = createOrigin(level);

    excluded.push(...exclusion.excluded);
    problems.push(...exclusion.problems, ...patchProblems);

    for (const artifact of ownArtifacts) {
      const policy = protections.get(artifact.key);
      const isLocked = policy?.mode === PolicyMode.Locked;

      if (isLocked) {
        const reason = describeReason(policy);

        problems.push(
          `${level.name}: has its own ${kind} "${artifact.key}", but ${policy.declaredBy.name} locked it${reason}, so a more specific level cannot replace it`,
        );

        continue;
      }

      addArtifact(inherited, artifact, origin);
    }

    const policyProblems = declarePolicies(inherited, protections, level, kind);

    problems.push(...policyProblems);
  }

  const ordered = orderFromSpecific(levels, inherited, selectArtifacts);
  const artifacts = ordered.map((resolved) => {
    const policy = protections.get(resolved.artifact.key);

    return {
      ...resolved,
      policy,
    };
  });

  return {
    artifacts,
    excluded,
    problems,
  };
}

export function createOrigin(level: Preset): Origin {
  return {
    name: level.name,
    level: level.level,
    dir: level.dir,
    artifactsDir: level.artifactsDir,
    remote: level.remote,
  };
}

function skipPatches(): ReadonlyArray<string> {
  return [];
}

function excludeArtifacts<TArtifact>(
  inherited: Map<string, ResolvedArtifact<TArtifact>>,
  protections: Protections,
  level: Preset,
  kind: ArtifactKind,
): Exclusion<TArtifact> {
  const keys = level.exclude[kind] ?? [];
  const excludedBy = createOrigin(level);
  const excluded: Array<ExcludedArtifact<TArtifact>> = [];
  const problems: Array<string> = [];

  for (const key of keys) {
    const resolved = inherited.get(key);

    if (resolved === undefined) {
      problems.push(
        `${level.name}: exclude.${kind} lists "${key}", but no more general level has it`,
      );

      continue;
    }

    const policy = protections.get(key);

    if (typeof policy === 'object') {
      const reason = describeReason(policy);

      problems.push(
        `${level.name}: exclude.${kind} lists "${key}", but ${policy.declaredBy.name} made it ${policy.mode}${reason}, so a more specific level cannot remove it`,
      );

      continue;
    }

    inherited.delete(key);
    excluded.push({
      ...resolved,
      excludedBy,
    });
  }

  return {
    excluded,
    problems,
  };
}

/** Runs the patches of a level and takes back the ones that change a locked artifact. */
function patchUnlocked<TArtifact>(
  inherited: Map<string, ResolvedArtifact<TArtifact>>,
  protections: Protections,
  level: Preset,
  kind: ArtifactKind,
  patchArtifacts: PatchArtifacts<TArtifact>,
): ReadonlyArray<string> {
  const before = new Map(inherited);
  const problems = [...patchArtifacts(inherited, level)];

  for (const entry of protections) {
    const key = entry[0];
    const policy = entry[1];
    const previous = before.get(key);
    const isLocked = policy.mode === PolicyMode.Locked;
    const isPatched = inherited.get(key) !== previous;

    if (previous === undefined || isLocked === false || isPatched === false) {
      continue;
    }

    inherited.set(key, previous);
    const reason = describeReason(policy);

    problems.push(
      `${level.name}: overrides.${kind} patches "${key}", but ${policy.declaredBy.name} locked it${reason}, so a more specific level cannot change it`,
    );
  }

  return problems;
}

/** Reads `policies` of a level; a policy can only get stricter down the chain. */
function declarePolicies<TArtifact>(
  inherited: ReadonlyMap<string, ResolvedArtifact<TArtifact>>,
  protections: Protections,
  level: Preset,
  kind: ArtifactKind,
): ReadonlyArray<string> {
  const declarations = level.policies[kind] ?? {};
  const declarationEntries = Object.entries(declarations);
  const declaredBy = createOrigin(level);
  const problems: Array<string> = [];

  for (const entry of declarationEntries) {
    const key = entry[0];
    const declaration = entry[1];
    const mode = declaration.mode;
    const policy = {
      ...declaration,
      declaredBy,
    };
    const hasArtifact = inherited.has(key);

    if (hasArtifact === false) {
      problems.push(
        `${level.name}: policies.${kind} lists "${key}", but neither this level nor a more general one has it`,
      );

      continue;
    }

    const previous = protections.get(key);

    if (previous === undefined) {
      protections.set(key, policy);

      continue;
    }

    const isWeaker = POLICY_STRENGTH[mode] < POLICY_STRENGTH[previous.mode];
    const isStronger = POLICY_STRENGTH[mode] > POLICY_STRENGTH[previous.mode];

    if (isWeaker) {
      const reason = describeReason(previous);

      problems.push(
        `${level.name}: policies.${kind} makes "${key}" ${mode}, but ${previous.declaredBy.name} made it ${previous.mode}${reason}, and a more specific level cannot weaken it`,
      );
    }

    if (isStronger) {
      protections.set(key, policy);
    }
  }

  return problems;
}

/** The reason of a policy for an error, like ` (Security review)`. */
function describeReason(policy: Policy): string {
  if (policy.reason === undefined) {
    return '';
  }

  return ` (${policy.reason})`;
}

function addArtifact<TArtifact extends KeyedArtifact>(
  inherited: Map<string, ResolvedArtifact<TArtifact>>,
  artifact: TArtifact,
  origin: Origin,
): void {
  const previous = inherited.get(artifact.key);
  const overrides = collectOverrides(previous);

  inherited.set(artifact.key, {
    artifact,
    origin,
    overrides,
    patchedBy: [],
    policy: undefined,
  });
}

function collectOverrides<TArtifact>(
  previous: ResolvedArtifact<TArtifact> | undefined,
): ReadonlyArray<Origin> {
  if (previous === undefined) {
    return [];
  }

  return [...previous.overrides, previous.origin];
}

/** Specific levels first, so that agents read the rules that win first. */
function orderFromSpecific<TArtifact extends KeyedArtifact>(
  levels: ReadonlyArray<Preset>,
  inherited: ReadonlyMap<string, ResolvedArtifact<TArtifact>>,
  selectArtifacts: (level: Preset) => ReadonlyArray<TArtifact>,
): ReadonlyArray<ResolvedArtifact<TArtifact>> {
  const ordered: Array<ResolvedArtifact<TArtifact>> = [];
  const specificFirst = levels.toReversed();

  for (const level of specificFirst) {
    const ownArtifacts = selectArtifacts(level);

    for (const artifact of ownArtifacts) {
      const resolved = inherited.get(artifact.key);
      const isFromThisLevel = resolved?.origin.name === level.name;

      if (isFromThisLevel) {
        ordered.push(resolved);
      }
    }
  }

  return ordered;
}
