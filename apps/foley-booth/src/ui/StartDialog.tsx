/// <reference path="./css.d.ts" />  
/// <reference path="./css.d.ts" />

import { useState } from "react";
import type { InputMode } from "../runtime/index.js";
import { Dialog } from "./Dialog.js";
import { InputSetup, type InputSetupProps } from "./InputSetup.js";
import "./start-dialog.css";

export type StartPicture = "scene" | "video";

export interface StartDialogProps {
  onFirstPress: InputSetupProps["onFirstPress"];
  /** The Picture choice comes with the Input choice; "video" means the caller opens the file chooser. */
  onDone(mode: InputMode, picture: StartPicture, message?: string): void;
}

const PICTURES = [
  ["scene", "Built-in scene", "Corridor · 8 s · silent"],
  ["video", "Your video", "MP4, WebM, MOV · up to 2 min"],
] as const;

/** First-load dialog (Req 14.11): Picture choice, then the Input choice from InputSetup. */
export function StartDialog({ onFirstPress, onDone }: StartDialogProps) {
  const [picture, setPicture] = useState<StartPicture>("scene");
  const lead = (
    <>
      <div className="fb-start__label">Foley Booth</div>
      <h2>Perform sound to picture.</h2>
      <p>
        Hit along with the scene, one layer at a time. Every hit plays back
        exactly when you made it.
      </p>
      <div className="fb-start__label" id="fb-picture">
        Picture
      </div>
      <div
        className="fb-start__cards"
        role="group"
        aria-labelledby="fb-picture"
      >
        {PICTURES.map(([v, text, desc]) => (
          <div
            key={v}
            className={`fb-card${v === "video" ? " fb-card--dashed" : ""}`}
          >
            <button
              type="button"
              aria-pressed={picture === v}
              aria-describedby={`fb-pic-${v}`}
              onClick={() => setPicture(v)}
            >
              {text}
            </button>
            <span id={`fb-pic-${v}`}>{desc}</span>
          </div>
        ))}
      </div>
    </>
  );
  const foot = (
    <div className="fb-start__foot">
      <span>Video and input stay on this device. Nothing is uploaded.</span>
      <span>3 layers to start</span>
    </div>
  );
  return (
    <Dialog label="Start" width={520}>
      <InputSetup
        lead={lead}
        foot={foot}
        onFirstPress={onFirstPress}
        onDone={(mode, message) => onDone(mode, picture, message)}
      />
    </Dialog>
  );
}
