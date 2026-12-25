import type { ComponentChildren } from "preact";
import type { Tone } from "../../state/actions.ts";
import { type Role, ROLE_DEFINITIONS } from "../../types.ts";
import { t } from "../../i18n.ts";

/** 出来事の種類の色 */
const TONE_COLORS: Readonly<Record<Exclude<Tone, Role>, string>> = {
  LIE: "#e06a8b",
  VOTE: "#7fb2e5",
  NIGHT: "#a58bd6",
};

export function toneColor(tone: Tone): string {
  return tone in TONE_COLORS
    ? TONE_COLORS[tone as keyof typeof TONE_COLORS]
    : ROLE_DEFINITIONS[tone as Role].color;
}

/** その色を --tone として、中の CSS で使えるようにする */
export function toneStyle(tone: Tone): { readonly "--tone": string } {
  return { "--tone": toneColor(tone) };
}

type ChipProps = {
  readonly tone: Tone;
  readonly title?: string | undefined;
  readonly children: ComponentChildren;
};

export function Chip({ tone, title, children }: ChipProps) {
  return (
    <span className="chip" style={toneStyle(tone)} title={title}>
      {children}
    </span>
  );
}

/** 「エンジニアCO」のような札 */
export function ClaimChip(
  { role, short = false }: {
    readonly role: Role;
    readonly short?: boolean | undefined;
  },
) {
  const { name, shortName } = ROLE_DEFINITIONS[role];
  return (
    <Chip
      tone={role}
      title={t(
        `${name}だと名乗り出た (CO)`,
        `Claimed to be ${name}`,
        `Deklaris sin ${name}`,
      )}
    >
      {t(
        `${short ? shortName : name}CO`,
        `${short ? shortName : name}?`,
        `${short ? shortName : name}?`,
      )}
    </Chip>
  );
}
