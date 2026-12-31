import { LayoutGrid, List } from "lucide-preact";
import { ORDERS, type ViewStore } from "../state/view.ts";
import { t } from "../i18n.ts";

const LAYOUTS = [
  { value: "card", label: t("カード", "Cards", "Kartoj"), Icon: LayoutGrid },
  { value: "list", label: t("一覧", "List", "Listo"), Icon: List },
] as const;

/**
 * 参加者の並べ方を選ぶところ。広い画面ではヘッダー、狭い画面では参加者のすぐ上に出す
 * (両方に置き、使わないほうを CSS で消す)
 */
export function ViewTools({ view, changeView }: ViewStore) {
  return (
    <div className="view-tools">
      <label>
        <span className="visually-hidden">
          {t("並べ方", "Order", "Ordo")}
        </span>
        <select
          value={view.order}
          onChange={(e) => {
            const { value } = e.currentTarget;
            const order = ORDERS.find((order) => order === value);
            if (order) changeView({ order });
          }}
        >
          <option value="seat">
            {t("参加者の順", "Default order", "Kutima ordo")}
          </option>
          <option value="enemy">
            {t("怪しい順", "Most suspicious", "Plej suspektindaj")}
          </option>
        </select>
      </label>
      <div
        className="segmented"
        role="group"
        aria-label={t("見せ方", "Layout", "Aranĝo")}
      >
        {LAYOUTS.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={view.layout === value}
            onClick={() => changeView({ layout: value })}
            title={label}
          >
            <Icon size={15} />
            <span className="btn-label">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
