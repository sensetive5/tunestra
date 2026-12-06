import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadChain } from '../chain/load-chain.ts';
import { planSetup } from '../generate/plan-setup.ts';
import { applyInheritance } from '../inheritance/apply-inheritance.ts';
import { type LockChange, LockChangeKind, planLock } from '../lock/plan-lock.ts';
import { readLock } from '../lock/read-lock.ts';
import { LOCK_FILE } from '../shared/constants/files.ts';
import type { Output, SetupPlan } from '../shared/types/output.ts';
import type { DownloadRepository, ResolveCommit } from '../shared/types/source.ts';
import type { OutputRecord } from '../shared/types/state.ts';
import { PathType } from '../shared/utils/fs.ts';
import { isString } from '../shared/utils/guards.ts';
import { hashContent } from '../shared/utils/hash.ts';
import { createSourceResolver } from '../sources/create-source-resolver.ts';
import { createRecord } from '../sync/create-record.ts';
import { inspectPath, matchesRecord } from '../sync/inspect-path.ts';

const CACHE_PREFIX = 'tunestra-validate-';

export type ValidateOptions = {
  /** Replaces the download of git sources, for tests. */
  download?: DownloadRepository;
  /** Replaces the API of the providers, for tests. */
  resolveCommit?: ResolveCommit;
};

export type ValidateReport = {
  /**
   * Sources that the lock file misses or keeps without need, and committed files that setup
   * would change.
   */
  problems: ReadonlyArray<string>;
};

/**
 * Checks what a pull request brings, for CI: the chain loads, no level breaks a policy, the
 * lock file covers every git source, and the committed files are what setup would write.
 * Sources go to a temporary directory: the project does not change. The personal level is
 * not checked, because it is not committed.
 */
export async function runValidate(
  projectDir: string,
  options: ValidateOptions = {},
): Promise<ValidateReport> {
  const root = resolve(projectDir);
  const previousLock = await readLock(root);
  const prefix = join(tmpdir(), CACHE_PREFIX);
  const cacheDir = await mkdtemp(prefix);

  try {
    const resolver = createSourceResolver(cacheDir, {
      download: options.download,
      resolveCommit: options.resolveCommit,
      locked: previousLock,
      locksNewSources: true,
    });
    const chain = await loadChain(root, {
      resolver,
    });
    const resolution = applyInheritance(chain);
    const plan = planSetup(resolution, undefined);
    const locked = resolver.listLocked();
    const noUpdates = new Set<string>();
    const lock = planLock(previousLock, locked, noUpdates);
    const lockProblems = lock.changes.map(describeLockProblem);
    const outputProblems = await checkCommittedOutputs(root, plan);

    return {
      problems: [...lockProblems, ...outputProblems],
    };
  } finally {
    await rm(cacheDir, {
      recursive: true,
      force: true,
    });
  }
}

/**
 * Without `tunestra update`, the commits come from the lock file, so it can only miss a
 * source or keep one that no preset uses now.
 */
function describeLockProblem(change: LockChange): string {
  if (change.kind === LockChangeKind.Added) {
    return `${LOCK_FILE} has no commit for ${change.source}. Run tunestra setup and commit ${LOCK_FILE}`;
  }

  return `${LOCK_FILE} keeps ${change.source}, which no preset uses now. Run tunestra setup and commit ${LOCK_FILE}`;
}

/** The committed files, like `AGENTS.md`, must be what setup would write now. */
async function checkCommittedOutputs(
  projectDir: string,
  plan: SetupPlan,
): Promise<ReadonlyArray<string>> {
  const committed = plan.outputs.filter((output) => plan.protectedPaths.includes(output.path));
  const checks = committed.map((output) => checkCommittedFile(projectDir, output));
  const problems = await Promise.all(checks);

  return problems.filter(isString);
}

async function checkCommittedFile(projectDir: string, output: Output): Promise<string | undefined> {
  const path = join(projectDir, output.path);
  const record = await createRecord(output);
  const disk = await inspectPath(path);

  if (disk.type === PathType.Missing) {
    return `${output.path} is missing. Run tunestra setup and commit ${output.path}`;
  }

  const isCurrent = matchesRecord(disk, record);

  if (isCurrent) {
    return undefined;
  }

  const isCurrentText = await matchesWithLineFeeds(path, disk.type, record);

  if (isCurrentText) {
    return undefined;
  }

  return `${output.path} differs from what tunestra setup writes. Do not edit it by hand: change ${output.source}, run tunestra setup and commit ${output.path}`;
}

/** Git on Windows can check out text files with `\r\n`; setup writes `\n`. */
async function matchesWithLineFeeds(
  path: string,
  type: PathType,
  record: OutputRecord,
): Promise<boolean> {
  const isFileRecord = type === PathType.File && 'hash' in record;

  if (isFileRecord === false) {
    return false;
  }

  const content = await readFile(path, 'utf8');
  const lineFeedContent = content.replaceAll('\r\n', '\n');
  const hash = hashContent(lineFeedContent);

  return hash === record.hash;
}
