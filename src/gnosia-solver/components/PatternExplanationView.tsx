import { type GameSettings, ROLE_DEFINITIONS } from "../types.ts";
import type { PatternCase, PatternExplanation } from "../solver/patterns.ts";
import { t } from "../i18n.ts";

type PatternExplanationViewProps = {
  readonly explanation: PatternExplanation;
  readonly settings: GameSettings;
};

function sameReasons(cases: ReadonlyArray<PatternCase>): boolean {
  const first = cases[0];
  if (!first) return true;
  const key = first.reasons.join("\n");
  return cases.every((c) => c.reasons.join("\n") === key);
}

/**
 * 確定結論を「CO者の誰が本物か」で場合分けし、
 * それぞれの場合で結論が成り立つ理由を表示する
 */
export function PatternExplanationView(
  { explanation, settings }: PatternExplanationViewProps,
) {
  const nameOf = (id: string) =>
    settings.players.find((p) => p.id === id)?.name ?? id;
  const { cases } = explanation;

  // すべての場合で本物のCO者は共通事項としてまとめる
  const alwaysReal: ReadonlySet<string> = new Set(
    (cases[0]?.coPlayers ?? []).filter((co) =>
      cases.every((c) =>
        c.coPlayers.some((x) => x.playerId === co.playerId && x.isReal)
      )
    ).map((co) => co.playerId),
  );
  const alwaysRealList = (cases[0]?.coPlayers ?? []).filter((co) =>
    alwaysReal.has(co.playerId)
  );

  if (sameReasons(cases)) {
    return (
      <div className="pattern-explanation">
        <p className="form-lead">
          {t(
            `名乗り出た人のだれが本物でも (${cases.length} パターン)、次の理由で成り立ちます。`,
            `This holds no matter whose claim is real (${cases.length} cases), for these reasons:`,
            `Tio validas sendepende de tio, kies deklaro estas vera (${cases.length} kazoj), pro ĉi tiuj kialoj:`,
          )}
        </p>
        <ul className="pattern-reasons">
          {(cases[0]?.reasons ?? []).map((r) => <li key={r}>{r}</li>)}
        </ul>
      </div>
    );
  }

  return (
    <div className="pattern-explanation">
      <p className="form-lead">
        {t(
          `名乗り出た人のだれが本物かで ${cases.length} パターンに分けると、どのパターンでも同じ結論になります。`,
          `Split into ${cases.length} cases by whose claims are real, every case leads to the same conclusion.`,
          `Se oni dividas en ${cases.length} kazojn laŭ tio, kies deklaroj estas veraj, ĉiu kazo donas la saman konkludon.`,
        )}
        {alwaysRealList.length > 0 && (
          <>
            <br />
            {t(
              "どのパターンでも本物",
              "Real in every case",
              "Vera en ĉiu kazo",
            )}:{" "}
            {alwaysRealList.map((co) =>
              `${nameOf(co.playerId)} (${
                ROLE_DEFINITIONS[co.claimedRole].name
              })`
            ).join(t("、", ", ", ", "))}
          </>
        )}
      </p>
      <ol className="pattern-cases">
        {cases.map((c, i) => (
          <li key={i} className="pattern-case">
            <div className="pattern-case-header">
              <span className="pattern-case-label">
                {t("パターン", "Case ", "Kazo ")}
                {i + 1}
              </span>
              <span className="pattern-case-worlds">
                {t(
                  `${c.worlds} 通り`,
                  `${c.worlds} worlds`,
                  `${c.worlds} mondoj`,
                )}
              </span>
            </div>
            <div className="pattern-case-roles">
              {c.coPlayers.filter((co) => !alwaysReal.has(co.playerId)).map((
                co,
              ) => (
                <span
                  key={co.playerId}
                  className={`pattern-chip ${
                    co.isReal ? "is-real" : "is-fake"
                  }`}
                >
                  {nameOf(co.playerId)}: {co.isReal
                    ? t(
                      `本物の${ROLE_DEFINITIONS[co.claimedRole].name}`,
                      `real ${ROLE_DEFINITIONS[co.claimedRole].name}`,
                      `vera ${ROLE_DEFINITIONS[co.claimedRole].name}`,
                    )
                    : `${
                      t(
                        `偽${ROLE_DEFINITIONS[co.claimedRole].name}`,
                        `fake ${ROLE_DEFINITIONS[co.claimedRole].name}`,
                        `falsa ${ROLE_DEFINITIONS[co.claimedRole].name}`,
                      )
                    } (${
                      co.roles.map((r) => ROLE_DEFINITIONS[r].name).join("/")
                    })`}
                </span>
              ))}
              {c.definite.map((d) => (
                <span key={d.playerId} className="pattern-chip">
                  {nameOf(d.playerId)}: {ROLE_DEFINITIONS[d.role].name}
                </span>
              ))}
            </div>
            <ul className="pattern-reasons">
              {c.reasons.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
