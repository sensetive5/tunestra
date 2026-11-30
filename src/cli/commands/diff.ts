import pc from 'picocolors';
import {
  type ArtifactChange,
  ArtifactChangeKind,
  type ResolutionDiff,
} from '../../diff/compare-resolutions.ts';
import { type DiffOptions, runDiff } from '../../diff/run-diff.ts';
import { type LockChange, LockChangeKind } from '../../lock/plan-lock.ts';
import { describeLockChange } from './describe-lock-change.ts';

const NO_CHANGES = 'tunestra update brings no changes to the configuration of the agents.';

const CHANGE_MARKS = {
  [ArtifactChangeKind.Added]: '+',
  [ArtifactChangeKind.Changed]: '~',
  [ArtifactChangeKind.Removed]: '-',
} as const;

export type DiffCommandReport = {
  text: string;
  /** Some artifact would change: for `--exit-code`. */
  hasChanges: boolean;
};

/** What `tunestra update` would change, artifact by artifact, without writing anything. */
export async function describeDiff(
  projectDir: string,
  options: DiffOptions,
): Promise<DiffCommandReport> {
  const report = await runDiff(projectDir, options);
  const noteIcon = pc.cyan('ℹ');
  const lockChanges = report.lock.changes.filter(isCommitNews);
  const notes = lockChanges.map((change) => {
    const note = describeLockChange(change);

    return `${noteIcon} ${note}`;
  });
  const sections = describeSections(report.changes);
  const hasChanges = sections.length > 0;
  const body = hasChanges ? sections.join('\n\n') : NO_CHANGES;
  const text = [...notes, body].join('\n\n');

  return {
    text,
    hasChanges,
  };
}

/** Added and removed sources show up as artifacts; the notes are about the commits. */
function isCommitNews(change: LockChange): boolean {
  const isMoved = change.kind === LockChangeKind.Moved;
  const isCurrent = change.kind === LockChangeKind.Current;

  return isMoved || isCurrent;
}

function describeSections(changes: ResolutionDiff): ReadonlyArray<string> {
  const sections = [
    describeSection('Rules', changes.rules),
    describeSection('Skills', changes.skills),
    describeSection('Commands', changes.commands),
    describeSection('MCP servers', changes.mcp),
    describeSection('Subagents', changes.subagents),
    describeSection('Environment', changes.env),
    describeSection('Permissions', changes.permissions),
  ];

  return sections.filter((section) => section.length > 0);
}

function describeSection(title: string, changes: ReadonlyArray<ArtifactChange>): string {
  if (changes.length === 0) {
    return '';
  }

  const keyLengths = changes.map((change) => change.key.length);
  const keyWidth = Math.max(...keyLengths);
  const lines = changes.map((change) => {
    const mark = CHANGE_MARKS[change.kind];
    const keyCell = change.key.padEnd(keyWidth);

    return `  ${mark} ${keyCell}  ${change.origin.level}`;
  });

  return [title, ...lines].join('\n');
}
