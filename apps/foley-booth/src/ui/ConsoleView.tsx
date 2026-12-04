import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
} from "react";
import {
  commitPass,
  countInStep,
  formatTimecode,
  liveCues,
  pictureDurationMs,
  type MonitorMode,
  type PictureSource,
} from "../logic/index.js";
import {
  loadVideoSource,
  releasePictureSource,
  type Booth as BoothRuntime,
} from "../runtime/index.js";
import {
  ConfirmDialog,
  clearAllText,
  clearAllTitle,
  sceneChangeMessage,
} from "./Dialog.js";
import { ExportDialog } from "./ExportDialog.js";
import { Inspector } from "./Inspector.js";
import { Banner, bannerInfo } from "./Banner.js";
import { StatusBar } from "./StatusBar.js";
import { useNarrow } from "./narrow.js";
import { Toolbar } from "./Toolbar.js";
import { TrackRows, layerColor } from "./TrackRows.js";
import { Viewer } from "./Viewer.js";

const DIGITS = /^[1-8]$/;
const CONTROL =
  "button, a, input, select, textarea, [role=menuitem], [role=radio]";

/** R, Space and digits are plain text while a text field has focus. */
function inTextField(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") return false;
  if (el.isContentEditable) return true;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  if (el.tagName !== "INPUT") return false;
  return !["checkbox", "radio", "button", "file"].includes(
    (el as HTMLInputElement).type,
  );
}

export function ConsoleView(p: {
  booth: BoothRuntime;
  svgRef: Ref<SVGSVGElement>;
  /** Phone layout tap target: holds the picture and "Tap here to hit", never Stop. */
  tapZoneRef?: Ref<HTMLDivElement>;
  previewer: { preview(voice: string): void };
  /** Open the file chooser on mount (the Start dialog's "Your video"). */
  chooseVideoOnMount?: boolean;
}) {
  const { booth } = p;
  const s = useSyncExternalStore(booth.subscribe, booth.getSnapshot);
  const [monitor, setMonitor] = useState<MonitorMode>("finished");
  const [notice, setNotice] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingPicture, setPendingPicture] = useState<PictureSource | null>(
    null,
  );
  const [inputNotice, setInputNotice] = useState<string | null>(null);
  // UI-only: the Start dialog chose "Your video" and no file has loaded yet.
  const [awaitingVideo, setAwaitingVideo] = useState(!!p.chooseVideoOnMount);
  const awaiting = awaitingVideo && s.picture.kind !== "video";
  const useBuiltIn = () => {
    setAwaitingVideo(false);
    if (s.picture.kind !== "scene") requestPicture({ kind: "scene" });
  };
  const idle = s.phase === "idle";
  // Compact recording screen below 600px while the count-in or a pass runs (23.10).
  const narrow = useNarrow();
  const phone = narrow && (s.phase === "countIn" || s.phase === "pass");
  const exporting = s.phase === "exporting";
  const showExport = exportOpen || exporting;
  const modal = showExport || confirmClear || pendingPicture !== null;

  // Keep the latest values for the window listener below.
  const live = useRef({ s, monitor, modal });
  // No playing or recording while waiting for a video.
  live.current = { s, monitor, modal: modal || awaiting };

  const chooseVideo = () =>
    document
      .querySelector<HTMLInputElement>('[data-testid="video-input"]')
      ?.click();

  useEffect(() => {
    if (p.chooseVideoOnMount) chooseVideo();
  }, [p.chooseVideoOnMount]);

  // Controls are disabled during a pass or replay and drop focus: return it to Record at idle.
  const prev = useRef<string | null>(null);
  useEffect(() => {
    prev.current = s.phase;
    if (!idle) setInputNotice(null);
    if (idle && !modal)
      document.querySelector<HTMLElement>("[data-record]")?.focus();
  }, [s.phase, idle, modal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { s: cur, monitor: mon, modal: m } = live.current;
      // Esc is handled by the stop handlers and by each menu and dialog.
      // Not e.defaultPrevented: the Space guard prevents the first Space after a Pass.
      if (cur.phase !== "idle" || m) return;
      if (e.ctrlKey || e.metaKey || e.altKey || inTextField(e.target)) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("[role=menu]")) return;
      if (e.code === "Space") {
        if (t?.closest?.(CONTROL)) return; // Space presses the focused control
        e.preventDefault();
        setNotice(null);
        booth.play(mon);
      } else if (e.key === "r" || e.key === "R") {
        if (e.repeat) return;
        setNotice(null);
        booth.record();
      } else if (DIGITS.test(e.key)) {
        const layer = cur.store[Number(e.key) - 1];
        if (layer) booth.armLayer(layer.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [booth]);

  const requestPicture = (next: PictureSource) => {
    if (!booth.setPicture(next)) setPendingPicture(next);
  };
  const onVideoFile = (file: File) => {
    setNotice(null);
    loadVideoSource(file).then(requestPicture, (e: unknown) =>
      setNotice(
        e instanceof Error ? e.message : "That video could not be loaded.",
      ),
    );
  };

  const shown =
    s.phase === "countIn" || s.phase === "pass"
      ? commitPass(s.store, s.armedLayerId, s.passHits)
      : s.store;
  const step =
    s.phase === "countIn"
      ? countInStep(s.passStartMs + s.clipNowMs, s.countInStartMs)
      : null;
  const cues =
    s.phase === "pass" || s.phase === "replay"
      ? liveCues(shown, s.clipNowMs)
      : [];
  const armed = s.store.find((l) => l.id === s.armedLayerId) ?? s.store[0]!;
  const durationMs = pictureDurationMs(s.picture);
  const liveLine =
    step !== null
      ? `Get ready: ${step}`
      : s.phase === "pass"
        ? "Recording: tap now"
        : idle
          ? inputNotice
          : null;
  const banner = idle
    ? bannerInfo(s.outcome, s.store, notice ?? s.message)
    : null;
  const followUp = () => {
    const f = banner?.followUp;
    if (f === "Play again") play();
    else if (f === "Redo take") {
      setNotice(null);
      booth.record(
        s.outcome?.kind === "passCancelled" ? s.outcome.layerId : undefined,
      );
    } else if (f === "Export again") setExportOpen(true);
  };
  const play = () => {
    setNotice(null);
    booth.play(monitor);
  };
  const record = () => {
    setNotice(null);
    booth.record();
  };

  return (
    <main className={phone ? "console console--phone" : "console"}>
      {phone ? (
        <header className="fb-phone__bar">
          <span className="fb-phone__brand">FOLEY BOOTH</span>
          <span className="fb-phone__time">{formatTimecode(s.clipNowMs)}</span>
        </header>
      ) : (
        <Toolbar
          phase={s.phase}
          picture={s.picture}
          clipNowMs={s.clipNowMs}
          monitor={monitor}
          inputMode={s.inputMode}
          awaitingVideo={awaiting}
          onUseBuiltIn={useBuiltIn}
          onChooseVideo={chooseVideo}
          onReturnToZero={booth.stopAll}
          onStop={booth.stopAll}
          onPlay={play}
          onRecord={record}
          onMonitor={setMonitor}
          onInput={(mode) => {
            booth.setInputMode(mode);
            setInputNotice(mode === "tap" ? "Input: Tap" : "Input: Mic");
          }}
          onExport={() => setExportOpen(true)}
          exportOpen={exportOpen}
        />
      )}
      {/* display: contents, so it only scopes pointer events: picture and Tap button inside, Stop outside. */}
      <div ref={p.tapZoneRef} className="console__tapzone">
        <div className="console__top">
          <Viewer
            clipNowMs={s.clipNowMs}
            svgRef={p.svgRef}
            cues={cues}
            picture={s.picture}
            running={s.phase === "pass" || s.phase === "replay"}
            countInStep={step}
            idle={idle}
            onVideoFile={onVideoFile}
            awaitingVideo={awaiting}
            layerName={armed.name}
            colorOf={(id) =>
              layerColor(
                Math.max(
                  0,
                  s.store.findIndex((l) => l.id === id),
                ),
              )
            }
            onUseBuiltIn={useBuiltIn}
          />
          {!phone && (
            <Inspector
              layer={armed}
              color={layerColor(
                Math.max(
                  0,
                  s.store.findIndex((l) => l.id === armed.id),
                ),
              )}
            />
          )}
        </div>
        {phone && (
          <button type="button" className="fb-phone__tap">
            Tap here to hit
          </button>
        )}
      </div>
      {banner && <Banner info={banner} onFollowUp={followUp} />}
      <div className="console__timeline">
        <TrackRows
          store={shown}
          armedId={s.armedLayerId}
          durationMs={durationMs}
          playheadMs={s.clipNowMs}
          phase={s.phase}
          cues={cues}
          onArm={booth.armLayer}
          onChangeVoice={booth.changeVoice}
          onDelete={booth.deleteLayer}
          onAddLayer={booth.addLayer}
          onPreview={p.previewer.preview}
          onClearAll={() => setConfirmClear(true)}
          compact={phone}
        />
      </div>
      {phone ? (
        <>
          <footer aria-label="Status bar" className="fb-phone__status">
            <span>
              Recording {armed.name} · Stop cancels, previous take kept
            </span>
            {liveLine && (
              <span role="status" className="fb-sr">
                {liveLine}
              </span>
            )}
          </footer>
          <button
            type="button"
            className="fb-phone__stop"
            onClick={booth.stopAll}
          >
            Stop
          </button>
        </>
      ) : (
        <StatusBar
          phase={s.phase}
          inputMode={s.inputMode}
          layerName={armed.name}
          monitor={s.mode}
          message={liveLine}
        />
      )}
      {showExport && (
        <ExportDialog
          builtInScene={s.picture.kind === "scene"}
          sceneName={
            s.picture.kind === "scene"
              ? "Corridor"
              : "name" in s.picture && typeof s.picture.name === "string"
                ? s.picture.name
                : "video"
          }
          durationMs={durationMs}
          layerCount={s.store.length}
          hitCount={s.store.reduce((n, l) => n + l.hits.length, 0)}
          progress={s.exportProgress}
          onExport={(opts) => {
            setExportOpen(false);
            booth.startExport(opts);
          }}
          onClose={() => setExportOpen(false)}
          onCancelExport={booth.cancelExport}
        />
      )}
      {confirmClear && (
        <ConfirmDialog
          title={clearAllTitle(s.store.length)}
          message={clearAllText}
          confirmLabel="Clear hits"
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => {
            setConfirmClear(false);
            booth.clearAll();
          }}
        />
      )}
      {pendingPicture && (
        <ConfirmDialog
          title="Change scene"
          message={sceneChangeMessage}
          confirmLabel="Change scene"
          onCancel={() => {
            releasePictureSource(pendingPicture);
            setPendingPicture(null);
          }}
          onConfirm={() => {
            booth.setPicture(pendingPicture, true);
            setPendingPicture(null);
          }}
        />
      )}
    </main>
  );
}
