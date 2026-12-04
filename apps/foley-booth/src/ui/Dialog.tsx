/// <reference path="./css.d.ts" />

import type { ReactNode } from "react";
import "./dialog.css";

/** Modal shell shared by the start, export and confirm dialogs: a scrim over the console and a centred panel. Esc calls `onEscape` when given. */
export function Dialog(p: {
  label: string;
  onEscape?: () => void;
  children: ReactNode;
  /** Panel width in px; the panel is never wider than the window. */
  width?: number;
  role?: "dialog" | "alertdialog";
  /** The lighter panel used by the confirmations. */
  raised?: boolean;
}) {
  return (
    <div className="fb-scrim">
      <div
        role={p.role ?? "dialog"}
        aria-modal="true"
        aria-label={p.label}
        className={p.raised ? "fb-dialog fb-dialog--raised" : "fb-dialog"}
        style={p.width ? { width: p.width } : undefined}
        onKeyDown={(e) => {
          if (e.key === "Escape" && p.onEscape) {
            e.stopPropagation();
            p.onEscape();
          }
        }}
      >
        {p.children}
      </div>
    </div>
  );
}

/** One confirm dialog for Clear all and for a Scene change that would remove Hits. */
export function ConfirmDialog(p: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm(): void;
  onCancel(): void;
}) {
  return (
    <Dialog
      label={p.title}
      onEscape={p.onCancel}
      role="alertdialog"
      raised
      width={360}
    >
      <h2>{p.title}</h2>
      <p>{p.message}</p>
      <div className="fb-dialog__actions">
        {/* Cancel is focused first: the safe choice for a destructive action. */}
        <button type="button" autoFocus onClick={p.onCancel}>
          Cancel
        </button>
        <button type="button" className="fb-danger" onClick={p.onConfirm}>
          {p.confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

export const sceneChangeMessage =
  "Changing the scene removes all hits from every layer. The layers and their voices stay.";

/** Clear all dialog title and text (Req 14.8 asks for the layer count). */
export const clearAllTitle = (layerCount: number) =>
  `Clear all ${layerCount} ${layerCount === 1 ? "layer" : "layers"}?`;
export const clearAllText =
  "Removes every hit on every layer. Layers and voices stay. This can’t be undone.";
