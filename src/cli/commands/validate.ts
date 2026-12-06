import pc from 'picocolors';
import { createProblemsError } from '../../shared/errors/create-problems-error.ts';
import { runValidate, type ValidateOptions } from '../../validate/run-validate.ts';

const VALID =
  'The configuration is valid: no policy is broken, and the committed files are up to date.';

/** For CI: an error with every problem, or a short line when there are none. */
export async function describeValidate(
  projectDir: string,
  options: ValidateOptions = {},
): Promise<string> {
  const report = await runValidate(projectDir, options);
  const hasProblems = report.problems.length > 0;

  if (hasProblems) {
    throw createProblemsError(report.problems);
  }

  const icon = pc.green('✔');

  return `${icon} ${VALID}`;
}
