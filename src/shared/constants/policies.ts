/**
 * How a level protects an artifact from the more specific levels. `required`: they cannot
 * exclude it, but can replace or patch it. `locked`: they cannot change it at all.
 */
export const PolicyMode = {
  Required: 'required',
  Locked: 'locked',
} as const;

export type PolicyMode = (typeof PolicyMode)[keyof typeof PolicyMode];

/** A more specific level can make a policy stricter, but not weaker. */
export const POLICY_STRENGTH = {
  [PolicyMode.Required]: 1,
  [PolicyMode.Locked]: 2,
} as const satisfies Record<PolicyMode, number>;
