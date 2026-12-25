import type { ComponentChildren } from "preact";
import {
  type GameEvent,
  getAttackerId,
  getGuarderId,
  type ReportJudgement,
  type Role,
  ROLE_DEFINITIONS,
} from "../../types.ts";
import { judgementLabel } from "../../utils/labels.ts";
import { Chip } from "../ui/Chip.tsx";
import { t } from "../../i18n.ts";

type EventDescriptionProps = {
  readonly event: GameEvent;
  readonly players: ReadonlyArray<
    { readonly id: string; readonly name: string }
  >;
};

function RoleName({ role }: { readonly role: Role }) {
  return <Chip tone={role}>{ROLE_DEFINITIONS[role].name}</Chip>;
}

function Judgement({ result }: { readonly result: ReportJudgement }) {
  return result === "GNOSIA"
    ? <Chip tone="GNOSIA">{judgementLabel(result)}</Chip>
    : <Chip tone="CREW">{judgementLabel(result)}</Chip>;
}

/** 記録の 1 件を文にする */
export function EventDescription({ event, players }: EventDescriptionProps) {
  const name = (id: string): ComponentChildren => (
    <b>{players.find((p) => p.id === id)?.name ?? id}</b>
  );

  const guarding = (id: string | undefined) =>
    id && t(
      <>（{name(id)}を守っていた）</>,
      <>({name(id)} was protected)</>,
      <>({name(id)} estis protektata)</>,
    );
  const quietNight = t(
    "だれも消えない、平和な夜だった",
    "A quiet night: no one disappeared",
    "Trankvila nokto: neniu malaperis",
  );

  switch (event.type) {
    case "CO": {
      const role = <RoleName role={event.claimedRole} />;
      const player = name(event.playerId);
      const partner = event.partnerPlayerId && name(event.partnerPlayerId);
      return t(
        <span>{player}{partner && <>と{partner}</>}が{role}と名乗り出た</span>,
        <span>{player}{partner && <>and {partner}</>} claimed {role}</span>,
        <span>{player}{partner && <>kaj {partner}</>} deklaris sin {role}
        </span>,
      );
    }
    case "INVESTIGATION": {
      const reporter = name(event.investigatorId);
      const target = name(event.targetId);
      const result = <Judgement result={event.result} />;
      return t(
        <span>{reporter}の調査で、{target}は{result}</span>,
        <span>{reporter} investigated {target}: {result}</span>,
        <span>Esploro de {reporter}: {target} estas {result}</span>,
      );
    }
    case "DOCTOR_REPORT": {
      const reporter = name(event.reporterId);
      const target = name(event.targetId);
      const result = <Judgement result={event.result} />;
      return t(
        <span>{reporter}の診察で、{target}は{result}</span>,
        <span>{reporter} examined {target}: {result}</span>,
        <span>Ekzameno de {reporter}: {target} estas {result}</span>,
      );
    }
    case "DEFINITE_LIE": {
      const isSelf = !event.witnessId || event.witnessId === "player";
      const liar = name(event.targetId);
      const witness = name(event.witnessId);
      return isSelf
        ? t(
          <span>自分が{liar}の嘘に気づいた</span>,
          <span>You noticed a lie by {liar}</span>,
          <span>Vi rimarkis mensogon de {liar}</span>,
        )
        : t(
          <span>{witness}が、{liar}は嘘つきだと教えてくれた</span>,
          <span>{witness} told you that {liar} is lying</span>,
          <span>{witness} rakontis, ke {liar} mensogas</span>,
        );
    }
    case "VOTE": {
      const frozen = name(event.frozenPlayerId);
      return t(
        <span>投票で{frozen}がコールドスリープ</span>,
        <span>{frozen} was voted into cold sleep</span>,
        <span>{frozen} estis frostigita per voĉdono</span>,
      );
    }
    case "DISAPPEARANCE": {
      const [firstId, secondId] = event.disappearedPlayerIds;
      const first = firstId !== undefined && name(firstId);
      const second = secondId !== undefined && name(secondId);
      return (
        <span>
          {first
            ? t(
              <>夜に{first}{second && <>と{second}</>}が消滅</>,
              <>{first}{second && <>and {second}</>} disappeared in the night
              </>,
              <>{first}{second && <>kaj {second}</>} malaperis nokte</>,
            )
            : quietNight}
          {guarding(event.guardedPlayerId)}
        </span>
      );
    }
    case "GNOSIA_ATTACK": {
      const attacker = name(getAttackerId(event));
      const target = name(event.targetId);
      return (
        <span
          title={t(
            "襲った相手はグノーシアしか知らないので、本人と仲間の目で見るときだけ推理に使います",
            "Only the Gnosia know whom they attacked, so this is used only through the eyes of the attacker and fellow Gnosia",
            "Nur Gnosia scias, kiun ili atakis, do tio estas uzata nur per la okuloj de la atakinto kaj de kunuloj",
          )}
        >
          {t(
            <>夜に{attacker}が{target}を襲撃</>,
            <>{attacker} attacked {target} in the night</>,
            <>Nokta atako de {attacker} kontraŭ {target}</>,
          )}
          <small>
            {t("グノーシアの目だけ", "Gnosia’s eyes only", "nur por Gnosia")}
          </small>
        </span>
      );
    }
    case "GUARDIAN_GUARD": {
      const guarder = name(getGuarderId(event));
      const target = name(event.targetId);
      return (
        <span
          title={t(
            "守った相手は本人しか知らないので、この人の目で見るときだけ推理に使います",
            "Only this person knows whom they protected, so this is used only through their eyes",
            "Nur ĉi tiu persono scias, kiu estis protektita, do tio estas uzata nur per ties okuloj",
          )}
        >
          {t(
            <>夜に{guarder}が{target}を護衛</>,
            <>{guarder} protected {target} in the night</>,
            <>Nokta protekto de {guarder} por {target}</>,
          )}
          <small>{t("本人の目だけ", "their eyes only", "nur por tiu")}</small>
        </span>
      );
    }
    case "ATTACK": {
      const attacked = name(event.attackedPlayerId);
      return t(
        <span>夜に{attacked}が消滅</span>,
        <span>{attacked} disappeared in the night</span>,
        <span>{attacked} malaperis nokte</span>,
      );
    }
    case "NO_ATTACK":
      return (
        <span>
          {quietNight}
          {guarding(event.guardedPlayerId)}
          {event.note && <small>{event.note}</small>}
        </span>
      );
    case "DAY_CHANGE":
      return (
        <span>
          {t(
            "次の日へ進んだ",
            "Moved on to the next day",
            "Pasis al la sekva tago",
          )}
          {event.note && <small>{event.note}</small>}
        </span>
      );
  }
}
