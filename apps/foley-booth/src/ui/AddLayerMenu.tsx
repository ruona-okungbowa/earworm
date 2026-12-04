import { useState } from "react";
import { MAX_LAYERS } from "../logic/index.js";
import { VoiceMenu } from "./VoiceMenu.js";

/** Add layer button and its dialog. `onAdd` appends and arms the new layer. The "n of 8" count is in the ruler and the dialog header. */
export function AddLayerMenu(p: {
  layerCount: number;
  /** Voices a layer already has; marked "in use". */
  inUse?: ReadonlySet<string>;
  onAdd: (voice: string) => void;
  onPreview: (voice: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const full = p.layerCount >= MAX_LAYERS;
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open && !full}
        disabled={full}
        onClick={() => setOpen(!open)}
      >
        Add layer
      </button>
      {open && !full && (
        <div className="fb-vm__anchor fb-vm__anchor--above">
          <VoiceMenu
            variant="add"
            label="Add layer"
            layerCount={p.layerCount}
            inUse={p.inUse}
            onPreview={p.onPreview}
            onClose={() => setOpen(false)}
            onChoose={(v) => {
              setOpen(false);
              p.onAdd(v);
            }}
          />
        </div>
      )}
    </span>
  );
}
