import { join } from 'node:path';
import type { PermissionRule, Skill } from '../shared/types/preset.ts';
import type { Origin, Resolution, ResolvedArtifact } from '../shared/types/resolution.ts';
import { hashDirectory } from '../sources/hash-directory.ts';

export const ArtifactChangeKind = {
  Added: 'added',
  Changed: 'changed',
  Removed: 'removed',
} as const;

export type ArtifactChangeKind = (typeof ArtifactChangeKind)[keyof typeof ArtifactChangeKind];

/** `origin` is the level after the change, or the level before a removal. */
export type ArtifactChange = {
  kind: ArtifactChangeKind;
  key: string;
  origin: Origin;
};

/** Changes of the effective configuration, by kind of artifact. */
export type ResolutionDiff = {
  rules: ReadonlyArray<ArtifactChange>;
  skills: ReadonlyArray<ArtifactChange>;
  commands: ReadonlyArray<ArtifactChange>;
  mcp: ReadonlyArray<ArtifactChange>;
  subagents: ReadonlyArray<ArtifactChange>;
  env: ReadonlyArray<ArtifactChange>;
  permissions: ReadonlyArray<ArtifactChange>;
};

type KeyedArtifact = {
  key: string;
};

type Fingerprint<TArtifact> = (resolved: ResolvedArtifact<TArtifact>) => Promise<string>;

/**
 * Compares two resolutions of the same project. Skills are compared by their files, so the
 * directories of both resolutions must still exist.
 */
export async function compareResolutions(
  before: Resolution,
  after: Resolution,
): Promise<ResolutionDiff> {
  const rules = compareArtifacts(before.rules, after.rules, fingerprintArtifact);
  const skills = compareArtifacts(before.skills, after.skills, fingerprintSkill);
  const commands = compareArtifacts(before.commands, after.commands, fingerprintArtifact);
  const mcp = compareArtifacts(before.mcp, after.mcp, fingerprintArtifact);
  const subagents = compareArtifacts(before.subagents, after.subagents, fingerprintArtifact);
  const env = compareArtifacts(before.env, after.env, fingerprintArtifact);
  const permissions = compareArtifacts(
    before.permissions,
    after.permissions,
    fingerprintArtifact,
    identifyPermission,
  );
  const results = await Promise.all([rules, skills, commands, mcp, subagents, env, permissions]);

  return {
    rules: results[0],
    skills: results[1],
    commands: results[2],
    mcp: results[3],
    subagents: results[4],
    env: results[5],
    permissions: results[6],
  };
}

/** Added and changed artifacts in the order of the new resolution, then removed ones. */
async function compareArtifacts<TArtifact extends KeyedArtifact>(
  before: ReadonlyArray<ResolvedArtifact<TArtifact>>,
  after: ReadonlyArray<ResolvedArtifact<TArtifact>>,
  fingerprint: Fingerprint<TArtifact>,
  identify: (artifact: TArtifact) => string = readKey,
): Promise<ReadonlyArray<ArtifactChange>> {
  const beforeById = new Map<string, ResolvedArtifact<TArtifact>>();
  const afterIds = new Set<string>();

  for (const resolved of before) {
    const id = identify(resolved.artifact);

    beforeById.set(id, resolved);
  }

  const checks = after.map(async (resolved): Promise<ArtifactChange | undefined> => {
    const id = identify(resolved.artifact);
    const previous = beforeById.get(id);

    afterIds.add(id);

    if (previous === undefined) {
      return {
        kind: ArtifactChangeKind.Added,
        key: id,
        origin: resolved.origin,
      };
    }

    const previousPrint = fingerprint(previous);
    const nextPrint = fingerprint(resolved);
    const prints = await Promise.all([previousPrint, nextPrint]);
    const isSame = prints[0] === prints[1];

    if (isSame) {
      return undefined;
    }

    return {
      kind: ArtifactChangeKind.Changed,
      key: id,
      origin: resolved.origin,
    };
  });
  const checked = await Promise.all(checks);
  const changed = checked.filter(isArtifactChange);
  const removed: Array<ArtifactChange> = [];

  for (const entry of beforeById) {
    const id = entry[0];
    const resolved = entry[1];
    const isKept = afterIds.has(id);

    if (isKept) {
      continue;
    }

    removed.push({
      kind: ArtifactChangeKind.Removed,
      key: id,
      origin: resolved.origin,
    });
  }

  return [...changed, ...removed];
}

function isArtifactChange(change: ArtifactChange | undefined): change is ArtifactChange {
  return change !== undefined;
}

function readKey(artifact: KeyedArtifact): string {
  return artifact.key;
}

/** The same rule can be in two lists, for example in `allow` and in `deny`. */
function identifyPermission(rule: PermissionRule): string {
  return `${rule.decision} ${rule.key}`;
}

/** An artifact that a level moves to another level is a change too. */
async function fingerprintArtifact<TArtifact>(
  resolved: ResolvedArtifact<TArtifact>,
): Promise<string> {
  const content = JSON.stringify(resolved.artifact);

  return `${resolved.origin.name}\n${content}`;
}

/** A skill keeps only the names of its files in memory, so its files are read again. */
async function fingerprintSkill(resolved: ResolvedArtifact<Skill>): Promise<string> {
  const dir = join(resolved.origin.artifactsDir, resolved.artifact.source);
  const files = await hashDirectory(dir);

  return `${resolved.origin.name}\n${resolved.artifact.description}\n${files}`;
}
