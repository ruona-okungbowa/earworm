/// <reference path="./css.d.ts" />

import { useRef, useState, type Ref } from "react";
import type { Cue, PictureSource } from "../logic/index.js";
import { CaptionStrip } from "./CaptionStrip.js";
import { Stage } from "./Stage.js";
import "./viewer.css";

export interface ViewerProps {
  clipNowMs: number;
  svgRef: Ref<SVGSVGElement>;
  cues: readonly Cue[];
  picture: PictureSource;
  /** True during a pass or replay. */
  running: boolean;
  /** 3, 2, 1 during the count-in, otherwise null. */
  countInStep: 3 | 2 | 1 | null;
  /** The drop zone and its buttons are inert unless idle. */
  idle: boolean;
  /** A file chosen or dropped; the caller validates type and duration. */
  onVideoFile(file: File): void;
  /** "Your video" was chosen and no file is loaded yet: show the drop panel. */
  awaitingVideo?: boolean;
  /** Armed layer name, shown under the count-in step. */
  layerName?: string;
  /** Layer colour for a caption bar. */
  colorOf?: (layer: string) => string;
  onUseBuiltIn?: () => void;
}

export function Viewer(p: ViewerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = (f: File | undefined) => {
    if (f && p.idle) p.onVideoFile(f);
  };
  return (
    <section
      aria-label="Viewer"
      className="fb-viewer"
      // Drag and drop works on the whole viewer at idle (Req 12.1).
      data-testid="drop-zone"
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files[0]);
      }}
    >
      <div className={over ? "fb-picture fb-picture--over" : "fb-picture"}>
        {p.awaitingVideo ? (
          <div className="fb-drop">
            <svg
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4" />
            </svg>
            <span className="fb-drop__title">
              Drop a video to perform sound onto
            </span>
            <span className="fb-drop__hint">
              MP4, WebM or MOV · up to 2 minutes · the file stays on this device
            </span>
            <span className="fb-drop__actions">
              <button
                type="button"
                disabled={!p.idle}
                onClick={() => input.current?.click()}
              >
                Choose file…
              </button>
              <button
                type="button"
                className="fb-drop__link"
                disabled={!p.idle}
                onClick={p.onUseBuiltIn}
              >
                Use built-in scene
              </button>
            </span>
          </div>
        ) : (
          <Stage
            clipNowMs={p.clipNowMs}
            svgRef={p.svgRef}
            cues={p.cues}
            picture={p.picture}
            running={p.running}
          />
        )}
        {p.countInStep !== null && (
          // The step is also announced by the status line; this is the visual count.
          <div data-testid="count-in" aria-hidden="true" className="fb-countin">
            <span className="fb-countin__step">{p.countInStep}</span>
            {p.layerName && (
              <span className="fb-countin__label">
                PRE-ROLL · {p.layerName.toUpperCase()}
              </span>
            )}
          </div>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        hidden
        aria-label="Video file"
        data-testid="video-input"
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <CaptionStrip cues={p.cues} colorOf={p.colorOf} />
    </section>
  );
}
