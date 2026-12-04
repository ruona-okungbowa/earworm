import { useState } from "react";
import { formatTimecode } from "../logic/index.js";
import type { ExportOptions } from "../runtime/index.js";
import { Dialog } from "./Dialog.js";

type Format = ExportOptions["format"];

const FORMATS: ReadonlyArray<
  [Format, name: string, description: string, type: (layers: number) => string]
> = [
  [
    "video",
    "Video with Foley",
    "Your picture plus every layer, ready to upload",
    () => ".mp4 / .webm",
  ],
  ["mix", "Foley mix", "All layers mixed to one stereo file", () => ".wav"],
  [
    "stems",
    "Stems",
    "One file per layer, for a DAW or editor",
    (n) => `${n} × .wav`,
  ],
  ["cues", "Cue list", "Every hit with its layer and time", () => ".csv"],
];

export interface ExportDialogProps {
  /** The built-in scene has no audio of its own, so "Keep the video's own audio" is disabled. */
  builtInScene: boolean;
  /** Scene name for the summary and the default file name ("Corridor", or the video's file name). */
  sceneName: string;
  durationMs: number;
  layerCount: number;
  hitCount: number;
  /** Set while phase is "exporting": the dialog then shows the progress bar. */
  progress: { doneMs: number; totalMs: number } | null;
  onExport(opts: ExportOptions): void;
  /** Closes the dialog without exporting. */
  onClose(): void;
  /** Cancels the running export. */
  onCancelExport(): void;
}

/** `interview_cut.mp4` gives `interview_cut_foley`; the built-in scene gives `corridor_foley`. */
const defaultFileName = (sceneName: string, builtIn: boolean) =>
  `${(builtIn ? sceneName.toLowerCase() : sceneName).replace(/\.[^./\\]+$/, "")}_foley`;

/** The browser's recorder picks mp4 when it can, otherwise webm (runtime/export.ts). */
const videoExt = () =>
  typeof MediaRecorder !== "undefined" &&
  MediaRecorder.isTypeSupported("video/mp4")
    ? ".mp4"
    : ".webm";

export function ExportDialog(p: ExportDialogProps) {
  const [format, setFormat] = useState<Format>("video");
  const [finishedVoices, setFinishedVoices] = useState(true);
  const [keepVideoAudio, setKeepVideoAudio] = useState(false);
  const [fileName, setFileName] = useState(() =>
    defaultFileName(p.sceneName, p.builtInScene),
  );
  const name = fileName.trim();

  if (p.progress) {
    const { doneMs, totalMs } = p.progress;
    const target =
      format === "video"
        ? `${name}${videoExt()}`
        : format === "mix"
          ? `${name}.wav`
          : format === "stems"
            ? `${name} stems`
            : `${name}.csv`;
    const pct = Math.round(
      (Math.min(doneMs, totalMs) / Math.max(totalMs, 1)) * 100,
    );
    return (
      <Dialog label="Exporting" onEscape={p.onCancelExport} width={460}>
        <h2>Rendering {target}</h2>
        {/* Req 13.10: real-time rendering applies to the video format only. */}
        <p>
          {format === "video"
            ? "Picture and sound render in real time. Keep this tab open."
            : "Rendering on this device."}
        </p>
        <progress
          className="fb-render__bar"
          aria-label="Export progress"
          value={Math.min(doneMs, totalMs)}
          max={Math.max(totalMs, 1)}
        />
        <p className="fb-render__time" role="status">
          <span>
            {formatTimecode(doneMs)} / {formatTimecode(totalMs)}
          </span>
          <span>{pct}%</span>
        </p>
        <div className="fb-dialog__actions">
          <button type="button" autoFocus onClick={p.onCancelExport}>
            Cancel export
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog label="Export" onEscape={p.onClose} width={560}>
      <div className="fb-export__head">
        <h2>Export</h2>
        <p className="fb-export__summary">
          {p.sceneName} · {formatTimecode(p.durationMs)} · {p.layerCount}{" "}
          {p.layerCount === 1 ? "layer" : "layers"} · {p.hitCount}{" "}
          {p.hitCount === 1 ? "hit" : "hits"}
        </p>
      </div>
      <div className="fb-export__label" id="fb-format-label">
        Format
      </div>
      <div
        className="fb-formats"
        role="radiogroup"
        aria-labelledby="fb-format-label"
      >
        {FORMATS.map(([v, text, desc, type]) => (
          <label
            key={v}
            className={format === v ? "fb-format fb-format--on" : "fb-format"}
          >
            <input
              type="radio"
              name="fb-format"
              checked={format === v}
              autoFocus={v === "video"}
              aria-label={text}
              onChange={() => setFormat(v)}
            />
            <span className="fb-format__text">
              <span className="fb-format__name">{text}</span>
              <span className="fb-format__desc">{desc}</span>
            </span>
            <span className="fb-format__type">{type(p.layerCount)}</span>
          </label>
        ))}
      </div>
      <div className="fb-export__row">
        <span className="fb-export__label">Sound</span>
        <label>
          <input
            type="checkbox"
            checked={finishedVoices}
            onChange={(e) => setFinishedVoices(e.target.checked)}
          />
          Finished voices
        </label>
        <label>
          <input
            type="checkbox"
            checked={!p.builtInScene && keepVideoAudio}
            disabled={p.builtInScene}
            onChange={(e) => setKeepVideoAudio(e.target.checked)}
          />
          Keep the video's own audio
        </label>
      </div>
      <div className="fb-export__row">
        <span className="fb-export__label">Audio</span>
        <span>48 kHz · 24-bit</span>
      </div>
      <div className="fb-export__row">
        <label style={{ flex: 1 }}>
          <span className="fb-export__label" style={{ flex: "0 0 64px" }}>
            File name
          </span>
          <input
            type="text"
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
          />
        </label>
      </div>
      <div className="fb-export__foot">
        <span>Rendered on this device. Hits play at their recorded times.</span>
        <button type="button" onClick={p.onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="fb-primary"
          disabled={name === ""}
          onClick={() =>
            p.onExport({
              format,
              finishedVoices,
              keepVideoAudio: !p.builtInScene && keepVideoAudio,
              fileName: name,
            })
          }
        >
          Export
        </button>
      </div>
    </Dialog>
  );
}
