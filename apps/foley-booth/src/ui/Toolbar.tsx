import { useState, type ReactNode } from "react";
import {
  formatTimecode,
  pictureDurationMs,
  type MonitorMode,
  type PictureSource,
} from "../logic/index.js";
import type { BoothPhase, InputMode } from "../runtime/index.js";

export interface ToolbarProps {
  phase: BoothPhase;
  picture: PictureSource;
  clipNowMs: number;
  monitor: MonitorMode;
  inputMode: InputMode;
  /** True while the export dialog is open. */
  exportOpen?: boolean;
  /** Waiting for a video: "None · drop a video", no total, Play and Record disabled. */
  awaitingVideo?: boolean;
  onUseBuiltIn(): void;
  onChooseVideo(): void;
  /** Sets the playhead and the picture to clip 0. */
  onReturnToZero(): void;
  onStop(): void;
  onPlay(): void;
  onRecord(): void;
  onMonitor(mode: MonitorMode): void;
  onInput(mode: InputMode): void;
  onExport(): void;
}

const MONITORS: ReadonlyArray<[MonitorMode, string]> = [
  ["silent", "Silent"],
  ["taps", "Taps"],
  ["finished", "Finished"],
];
const INPUTS: ReadonlyArray<[InputMode, string]> = [
  ["mic", "Mic"],
  ["tap", "Tap"],
];

function Radios<T extends string>(p: {
  label: string;
  options: ReadonlyArray<[T, string]>;
  value: T;
  disabled: boolean;
  onChange(v: T): void;
}) {
  return (
    <>
      <span className="fb-tb__label" aria-hidden="true">
        {p.label}
      </span>
      <div role="radiogroup" aria-label={p.label} className="fb-tb__seg">
        {p.options.map(([v, text]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={p.value === v}
            disabled={p.disabled}
            onClick={() => p.onChange(v)}
          >
            {text}
          </button>
        ))}
      </div>
    </>
  );
}

/** Icon button: the name stays as visually hidden text, so the accessible name and textContent are unchanged. */
function Icon(p: {
  name: string;
  icon: ReactNode;
  disabled: boolean;
  onClick(): void;
  className?: string | undefined;
  record?: boolean;
}) {
  return (
    <button
      type="button"
      className={p.className}
      data-record={p.record ? "" : undefined}
      disabled={p.disabled}
      onClick={p.onClick}
    >
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        {p.icon}
      </svg>
      <span className="fb-sr">{p.name}</span>
    </button>
  );
}

function sceneMeta(picture: PictureSource): string {
  if (picture.kind === "scene")
    return `Corridor · ${(pictureDurationMs(picture) / 1000).toFixed(3)} s`;
  const secs = `${(picture.durationMs / 1000).toFixed(3)} s`;
  const fps = picture.fps ? ` · ${picture.fps} fps` : "";
  return `${picture.name ?? "Video"} · ${secs}${fps}`;
}

export function Toolbar(p: ToolbarProps) {
  const [menu, setMenu] = useState(false);
  const idle = p.phase === "idle";
  const recording = p.phase === "countIn" || p.phase === "pass";
  const busy = recording || p.phase === "replay";
  const exporting = p.exportOpen || p.phase === "exporting";
  const pick = (fn: () => void) => () => {
    setMenu(false);
    fn();
  };
  return (
    <div
      role="toolbar"
      aria-label="Console toolbar"
      className="fb-tb"
      onKeyDown={(e) => {
        if (e.key === "Escape" && menu) {
          e.stopPropagation();
          setMenu(false);
        }
      }}
    >
      <span className="fb-tb__brand">FOLEY BOOTH</span>
      <span className="fb-tb__divider" aria-hidden="true" />
      <span className="fb-tb__scene">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={menu}
          disabled={!idle}
          onClick={() => setMenu(!menu)}
        >
          Scene {p.awaitingVideo ? "None · drop a video" : sceneMeta(p.picture)}{" "}
          <span aria-hidden="true">▾</span>
        </button>
        {menu && idle && (
          <div role="menu" aria-label="Scene" className="fb-tb__menu">
            <button
              type="button"
              role="menuitem"
              autoFocus
              onClick={pick(p.onUseBuiltIn)}
            >
              Use built-in scene
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={pick(p.onChooseVideo)}
            >
              Choose video
            </button>
          </div>
        )}
      </span>
      <span className="fb-tb__spacer" />
      <div role="group" aria-label="Transport" className="fb-tb__transport">
        <Icon
          name="Return to zero"
          disabled={!idle}
          onClick={p.onReturnToZero}
          icon={<path d="M3 2h2v12H3zM14 2v12L6 8z" fill="currentColor" />}
        />
        <Icon
          name="Stop"
          disabled={!busy && p.phase !== "exporting"}
          onClick={p.onStop}
          icon={<rect x="3" y="3" width="10" height="10" fill="currentColor" />}
        />
        <Icon
          name="Play"
          className={p.phase === "replay" ? "fb-tb--on-primary" : undefined}
          disabled={!idle || p.awaitingVideo === true}
          onClick={p.onPlay}
          icon={<path d="M4 2l10 6-10 6z" fill="currentColor" />}
        />
        <Icon
          name="Record armed layer"
          record
          className={recording ? "fb-tb--on-record" : "fb-tb--record"}
          disabled={!idle || p.awaitingVideo === true}
          onClick={p.onRecord}
          icon={<circle cx="8" cy="8" r="5" fill="currentColor" />}
        />
      </div>
      <span
        role="timer"
        aria-label="Timecode"
        className={recording ? "fb-tb__time fb-tb__time--rec" : "fb-tb__time"}
      >
        <span className="fb-tb__now">{formatTimecode(p.clipNowMs)}</span> /{" "}
        <span className="fb-tb__total">
          {p.awaitingVideo
            ? "--:--.---"
            : formatTimecode(pictureDurationMs(p.picture))}
        </span>
      </span>
      <span className="fb-tb__spacer" />
      <Radios
        label="Monitor"
        options={MONITORS}
        value={p.monitor}
        disabled={false}
        onChange={p.onMonitor}
      />
      <Radios
        label="Input"
        options={INPUTS}
        value={p.inputMode}
        disabled={!idle}
        onChange={p.onInput}
      />
      <button
        type="button"
        aria-label="Export"
        className={exporting ? "fb-tb--on-primary" : undefined}
        disabled={!idle}
        onClick={p.onExport}
      >
        Export…
      </button>
    </div>
  );
}
