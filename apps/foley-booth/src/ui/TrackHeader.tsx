import { useState } from "react";
import type { Layer } from "../logic/index.js";
import { VOICE_MENU_LABEL } from "../story/captions.js";
import { VoiceMenu } from "./VoiceMenu.js";

/** Colour strip, arm control, name, voice, hit count and an options menu (Change voice, Delete layer). */
export function TrackHeader(p: {
  layer: Layer;
  color: string;
  armed: boolean;
  /** Delete layer is disabled at one layer. */
  canDelete: boolean;
  /** A pass or count-in is running: the armed button fills red. */
  running?: boolean;
  /** Count-in or pass, and this is not the armed layer. */
  dim?: boolean;
  onArm: () => void;
  onChangeVoice: (voice: string) => void;
  onPreview: (voice: string) => void;
  onDelete: () => void;
  /** Phone layout: colour strip, name and hit count only, 104px by 36px. */
  compact?: boolean;
}) {
  const [menu, setMenu] = useState<"closed" | "options" | "voices">("closed");
  const { name, voice, hits } = p.layer;
  const close = () => setMenu("closed");
  if (p.compact)
    return (
      <div
        style={{
          boxSizing: "border-box",
          flex: "0 0 104px",
          width: 104,
          height: 36,
          display: "flex",
          alignItems: "center",
          gap: 6,
          background: p.armed ? "var(--fb-selected)" : "var(--fb-panel)",
          borderRight: "1px solid var(--fb-edge)",
          opacity: p.dim ? 0.45 : 1,
        }}
      >
        <span
          aria-hidden="true"
          style={{ width: 3, alignSelf: "stretch", background: p.color }}
        />
        <span
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 11,
            fontWeight: 600,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {name}
        </span>
        <span
          style={{
            paddingRight: 6,
            fontFamily: "ui-monospace, Menlo, Consolas, monospace",
            fontSize: 10,
            color: "var(--fb-muted)",
          }}
        >
          {hits.length === 0 ? "—" : hits.length}
        </span>
      </div>
    );
  return (
    <div
      onKeyDown={(e) => {
        if (e.key === "Escape" && menu !== "closed") {
          e.stopPropagation();
          close();
        }
      }}
      style={{
        position: "relative",
        boxSizing: "border-box",
        flex: "0 0 240px",
        width: 240,
        display: "flex",
        alignItems: "center",
        gap: 8,
        paddingRight: 6,
        height: 44,
        background: p.armed ? "var(--fb-selected)" : "transparent",
        borderRight: "1px solid var(--fb-edge)",
        opacity: p.dim ? 0.45 : 1,
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 4, alignSelf: "stretch", background: p.color }}
      />
      <button
        type="button"
        role="radio"
        aria-checked={p.armed}
        aria-label={`Arm ${name}`}
        onClick={p.onArm}
        style={{
          width: 22,
          height: 20,
          padding: 0,
          font: "600 11px system-ui, sans-serif",
          color:
            p.armed && p.running
              ? "var(--fb-page)"
              : p.armed
                ? "var(--fb-record)"
                : "var(--fb-muted)",
          background: p.armed && p.running ? "var(--fb-record)" : "transparent",
          borderColor: p.armed ? "var(--fb-record)" : "var(--fb-line-strong)",
        }}
      >
        R
      </button>
      <span
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          gap: 1,
        }}
      >
        <span
          style={{
            fontWeight: 600,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {name}
        </span>
        <span
          style={{
            fontSize: 11,
            color: "var(--fb-muted)",
            whiteSpace: "nowrap",
          }}
        >
          {VOICE_MENU_LABEL[voice] ?? voice}
        </span>
      </span>
      <span
        style={{
          fontFamily: "ui-monospace, Menlo, Consolas, monospace",
          fontSize: 11,
          color: "var(--fb-muted)",
        }}
      >
        {hits.length === 0 ? "—" : hits.length}
      </span>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={menu !== "closed"}
        aria-label={`Options for ${name}`}
        onClick={() => setMenu(menu === "closed" ? "options" : "closed")}
        style={{
          width: 22,
          height: 22,
          padding: 0,
          border: 0,
          color: "var(--fb-muted)",
          font: "700 14px system-ui, sans-serif",
        }}
      >
        ⋯
      </button>
      {menu === "options" && (
        <div
          role="menu"
          aria-label={`${name} options`}
          style={{
            position: "absolute",
            right: 0,
            top: "100%",
            zIndex: 2,
            background: "var(--fb-raised)",
            border: "1px solid var(--fb-line-strong)",
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => setMenu("voices")}
          >
            Change voice
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!p.canDelete}
            onClick={() => {
              close();
              p.onDelete();
            }}
          >
            Delete layer
          </button>
        </div>
      )}
      {menu === "voices" && (
        <div className="fb-vm__anchor fb-vm__anchor--below">
          <VoiceMenu
            variant="change"
            label="Voice"
            current={voice}
            onPreview={p.onPreview}
            onClose={close}
            onChoose={(v) => {
              close();
              p.onChangeVoice(v);
            }}
          />
        </div>
      )}
    </div>
  );
}
