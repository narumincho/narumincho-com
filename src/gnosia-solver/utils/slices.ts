import { type Role, ROLE_ORDER } from "../types.ts";

export type Slice = { readonly role: Role; readonly probability: number };

/** 役職の確率を、グラフに並べる順にそろえる。ありえない役職は除く */
export function roleSlices(
  probabilities: Readonly<Record<Role, number>> | undefined,
): ReadonlyArray<Slice> {
  if (!probabilities) return [];
  return ROLE_ORDER.flatMap((role) =>
    probabilities[role] > 1e-9
      ? [{ role, probability: probabilities[role] }]
      : []
  );
}
