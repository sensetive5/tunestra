import { describeOrigin } from '../../generate/describe-origin.ts';
import { describeArtifactSource } from '../../generate/describe-source.ts';
import type { PermissionRule } from '../../shared/types/preset.ts';
import type {
  ExcludedArtifact,
  Resolution,
  ResolvedArtifact,
} from '../../shared/types/resolution.ts';

type SourcedArtifact = {
  key: string;
  source: string;
};

/** One line of a section: the key, where it comes from and the file to edit. */
type Row = {
  key: string;
  origin: string;
  source: string;
};

/**
 * For --verbose: every artifact, the level it comes from and the file to edit. Excluded
 * artifacts stay in the list, so that nobody has to look for them in the configs.
 */
export function describeResolution(resolution: Resolution): string {
  const projectDir = resolution.chain.project.dir;
  const excluded = resolution.excluded;
  const sections = [
    describeSection('Rules', resolution.rules, excluded.rules, projectDir),
    describeSection('Skills', resolution.skills, excluded.skills, projectDir),
    describeSection('Commands', resolution.commands, excluded.commands, projectDir),
    describeSection('MCP servers', resolution.mcp, excluded.mcp, projectDir),
    describeSection('Subagents', resolution.subagents, excluded.subagents, projectDir),
    describeSection('Environment', resolution.env, excluded.env, projectDir),
    describeSection(
      'Permissions',
      resolution.permissions,
      excluded.permissions,
      projectDir,
      labelPermission,
    ),
  ];
  const filledSections = sections.filter((section) => section.length > 0);

  return filledSections.join('\n\n');
}

function readKey(artifact: SourcedArtifact): string {
  return artifact.key;
}

/** For example `deny Read(./.env)`: the same rule can be in two lists. */
function labelPermission(rule: PermissionRule): string {
  return `${rule.decision} ${rule.key}`;
}

function describeSection<TArtifact extends SourcedArtifact>(
  title: string,
  artifacts: ReadonlyArray<ResolvedArtifact<TArtifact>>,
  excluded: ReadonlyArray<ExcludedArtifact<TArtifact>>,
  projectDir: string,
  labelKey: (artifact: TArtifact) => string = readKey,
): string {
  const activeRows = artifacts.map((resolved) => {
    const origin = describeOrigin(resolved);

    return createRow(resolved, origin, projectDir, labelKey);
  });
  const excludedRows = excluded.map((resolved) => {
    const origin = `${resolved.origin.level}, excluded by ${resolved.excludedBy.name}`;

    return createRow(resolved, origin, projectDir, labelKey);
  });
  const rows = [...activeRows, ...excludedRows];

  if (rows.length === 0) {
    return '';
  }

  const keyWidth = measureColumn(rows, readRowKey);
  const originWidth = measureColumn(rows, readRowOrigin);
  const lines = rows.map((row) => {
    const keyCell = row.key.padEnd(keyWidth);
    const originCell = row.origin.padEnd(originWidth);

    return `  ${keyCell}  ${originCell}  ${row.source}`;
  });

  return [title, ...lines].join('\n');
}

function createRow<TArtifact extends SourcedArtifact>(
  resolved: ResolvedArtifact<TArtifact>,
  origin: string,
  projectDir: string,
  labelKey: (artifact: TArtifact) => string,
): Row {
  const key = labelKey(resolved.artifact);
  const source = describeArtifactSource(projectDir, resolved.origin, resolved.artifact.source);

  return {
    key,
    origin,
    source,
  };
}

function readRowKey(row: Row): string {
  return row.key;
}

function readRowOrigin(row: Row): string {
  return row.origin;
}

function measureColumn(rows: ReadonlyArray<Row>, readCell: (row: Row) => string): number {
  const widths = rows.map((row) => {
    const cell = readCell(row);

    return cell.length;
  });

  return Math.max(...widths);
}
