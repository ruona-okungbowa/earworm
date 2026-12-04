/// <reference path="./css.d.ts" />

import { useEffect, useRef } from "react";
import { MAX_LAYERS } from "../logic/index.js";
import { VOICE_MENU_LABEL } from "../story/captions.js";
import { PALETTE } from "../story/palette.js";
import "./voice-menu.css";

const PlayIcon = () => (
  <svg width="9" height="10" viewBox="0 0 12 14" aria-hidden="true">
    <path d="M1 1l10 6-10 6z" fill="currentColor" />
  </svg>
);

/**
 * The 4 PALETTE groups with a preview control per voice. Up/Down move between voices,
 * Enter chooses, Esc closes.
 * - "add": a dialog with a header, the preview on the left (Left reaches it, Right returns) and an "in use" mark.
 * - "change": a listbox with the preview on the right (Right reaches it, Left returns) and a check on the current voice.
 */
export function VoiceMenu(p: {
  label: string;
  variant: "add" | "change";
  /** Marks the current voice (change variant). */
  current?: string;
  /** Voices a layer already has (add variant). */
  inUse?: ReadonlySet<string> | undefined;
  /** Layer count for the add header. */
  layerCount?: number;
  onChoose: (voice: string) => void;
  /** Plays once through a Synth and adds no Hit. */
  onPreview: (voice: string) => void;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>("[data-choose]")?.focus();
  }, []);
  const add = p.variant === "add";

  const onKeyDown = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (e.key === "Escape") {
      e.stopPropagation();
      p.onClose();
      return;
    }
    const rows = [
      ...(root.current?.querySelectorAll<HTMLElement>("[data-choose]") ?? []),
    ];
    const row = t.closest<HTMLElement>("[data-row]");
    const i = row
      ? rows.indexOf(row.querySelector<HTMLElement>("[data-choose]")!)
      : -1;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = rows.length;
      rows[i < 0 ? 0 : (i + (e.key === "ArrowDown" ? 1 : n - 1)) % n]?.focus();
    } else if (e.key === (add ? "ArrowLeft" : "ArrowRight")) {
      row?.querySelector<HTMLElement>("[data-preview]")?.focus();
    } else if (e.key === (add ? "ArrowRight" : "ArrowLeft")) {
      row?.querySelector<HTMLElement>("[data-choose]")?.focus();
    }
  };

  return (
    <div
      ref={root}
      role={add ? "dialog" : "listbox"}
      aria-label={p.label}
      onKeyDown={onKeyDown}
      className={`fb-vm fb-vm--${p.variant}`}
    >
      {add && (
        <div className="fb-vm__head">
          <span>Add layer</span>
          <span className="fb-vm__count">
            {p.layerCount ?? 0} of {MAX_LAYERS}
          </span>
        </div>
      )}
      {PALETTE.map((g) => (
        <div key={g.group} role="group" aria-label={g.group}>
          <div className="fb-vm__group" aria-hidden="true">
            {g.group.toUpperCase()}
          </div>
          {g.voices.map((v) => {
            const label = VOICE_MENU_LABEL[v] ?? v;
            const current = !add && v === p.current;
            const preview = (
              <button
                type="button"
                data-preview
                className="fb-vm__preview"
                aria-label={add ? "Preview" : `Preview ${label}`}
                onClick={() => p.onPreview(v)}
              >
                <PlayIcon />
              </button>
            );
            return (
              <div
                key={v}
                data-row
                className={`fb-vm__row${current ? " fb-vm__row--on" : ""}`}
              >
                {add && preview}
                {add ? (
                  <button
                    type="button"
                    data-choose
                    className="fb-vm__choose"
                    onClick={() => p.onChoose(v)}
                  >
                    <span>{label}</span>
                    <span className="fb-vm__muted">
                      {p.inUse?.has(v) ? "in use" : ""}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="option"
                    data-choose
                    aria-selected={current}
                    className="fb-vm__choose"
                    onClick={() => p.onChoose(v)}
                  >
                    <span className="fb-vm__check" aria-hidden="true">
                      {current ? "✓" : ""}
                    </span>
                    <span>{label}</span>
                  </button>
                )}
                {!add && preview}
              </div>
            );
          })}
        </div>
      ))}
      <div className="fb-vm__foot">
        {add
          ? "Every voice is synthesised on this device."
          : "Changing the voice keeps every hit where it is."}
      </div>
    </div>
  );
}
