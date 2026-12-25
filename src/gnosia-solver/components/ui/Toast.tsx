import { useEffect } from "preact/hooks";
import { Undo2, X } from "lucide-preact";
import { t } from "../../i18n.ts";

export type ToastMessage = {
  readonly text: string;
  readonly canUndo: boolean;
};

/** 消えるまでの時間 (ミリ秒) */
const DURATION = 6000;

/** 操作の結果を短く伝え、その場で元に戻せるようにする */
export function Toast({ message, onUndo, onClose }: {
  readonly message: ToastMessage | undefined;
  readonly onUndo: () => void;
  readonly onClose: () => void;
}) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, DURATION);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div className="toast-area" role="status">
      {message && (
        <div className="toast">
          <span>{message.text}</span>
          {message.canUndo && (
            <button type="button" className="toast-undo" onClick={onUndo}>
              <Undo2 size={15} />
              {t("元に戻す", "Undo", "Malfari")}
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={t(
              "お知らせを閉じる",
              "Close this message",
              "Fermi la mesaĝon",
            )}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
