import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadChain } from '../chain/load-chain.ts';
import { applyInheritance } from '../inheritance/apply-inheritance.ts';
import { type LockPlan, planLock } from '../lock/plan-lock.ts';
import { readLock } from '../lock/read-lock.ts';
import { selectUpdated, type UpdateTarget } from '../lock/select-updated.ts';
import type { DownloadRepository, ResolveCommit } from '../shared/types/source.ts';
import { createSourceResolver } from '../sources/create-source-resolver.ts';
import { compareResolutions, type ResolutionDiff } from './compare-resolutions.ts';

const CACHE_PREFIX = 'tunestra-diff-';

export type DiffOptions = {
  /** Git sources to compare with the latest commit of their refs. */
  update: UpdateTarget;
  /** Replaces the download of git sources, for tests. */
  download?: DownloadRepository;
  /** Replaces the API of the providers, for tests. */
  resolveCommit?: ResolveCommit;
};

export type DiffReport = {
  /** The changes that `tunestra update` would make in `tunestra.lock.yaml`. */
  lock: LockPlan;
  changes: ResolutionDiff;
};

/**
 * Compares the shared configuration at the commits of `tunestra.lock.yaml` with the one that
 * `tunestra update` would bring. Both versions go to a temporary directory: the project does
 * not change. The personal level is not compared, because the lock file does not cover it.
 */
export async function runDiff(projectDir: string, options: DiffOptions): Promise<DiffReport> {
  const root = resolve(projectDir);
  const previousLock = await readLock(root);
  const selection = selectUpdated(previousLock, options.update);
  const prefix = join(tmpdir(), CACHE_PREFIX);
  const cacheDir = await mkdtemp(prefix);

  try {
    const beforeDir = join(cacheDir, 'before');
    const afterDir = join(cacheDir, 'after');
    const beforeResolver = createSourceResolver(beforeDir, {
      download: options.download,
      resolveCommit: options.resolveCommit,
      locked: previousLock,
      locksNewSources: true,
    });
    const afterResolver = createSourceResolver(afterDir, {
      download: options.download,
      resolveCommit: options.resolveCommit,
      locked: selection.kept,
      locksNewSources: true,
    });
    const beforeLoading = loadChain(root, {
      resolver: beforeResolver,
    });
    const afterLoading = loadChain(root, {
      resolver: afterResolver,
    });
    const chains = await Promise.all([beforeLoading, afterLoading]);
    const before = applyInheritance(chains[0]);
    const after = applyInheritance(chains[1]);
    const changes = await compareResolutions(before, after);
    const locked = afterResolver.listLocked();
    const lock = planLock(previousLock, locked, selection.updated);

    return {
      lock,
      changes,
    };
  } finally {
    await rm(cacheDir, {
      recursive: true,
      force: true,
    });
  }
}
