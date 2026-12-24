import { MotionPanel } from "./MotionPanel";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  ClipboardPaste,
  Trash2,
  RotateCcw,
  FlipHorizontal,
  ChevronRight,
} from "lucide-react";
import type { Plan, Shot, FramePose, Framing, ShotTone } from "./types";
import {
  canMove,
  defaultFraming,
  defaultTone,
  duplicateReason,
  rippleReason,
} from "./shot";

export type ShotAttributes = Pick<Shot, "framing" | "tone">;
export function Slider({
  name,
  value,
  min,
  max,
  step = 1,
  change,
  suffix = "",
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  change: (x: number) => void;
  suffix?: string;
}) {
  return (
    <label className="line adjustLine">
      <span>
        {name}
        <b aria-hidden="true">
          {+value.toFixed(2)}
          {suffix}
        </b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(+e.target.value)}
      />
    </label>
  );
}
export function ShotControls({
  timingPanel,
  maskPanel,
  t,
  batch,
  p,
  index,
  thumb,
  select,
  adjust,
  move,
  remove,
  duplicate,
  copied,
  copy,
  paste,
}: {
  timingPanel: React.ReactNode;
  maskPanel: React.ReactNode;
  t: number;
  batch: React.ReactNode;
  p: Plan;
  index: number;
  thumb: string;
  select: (at: number) => void;
  adjust: (value: ShotAttributes, label: string, group?: string) => void;
  move: (from: number, to: number) => void;
  remove: () => void;
  duplicate: () => void;
  copied?: ShotAttributes;
  copy: () => void;
  paste: () => void;
}) {
  const shot = p.shots[index],
    clip = p.clips.find((c) => c.id === shot.clipId)!;
  const f = shot.framing ?? defaultFraming,
    tone = shot.tone ?? defaultTone;
  const [pose, choosePose] = useState<"start" | "end">("start");
  const phase = f.end && pose === "end" ? "end" : "start";
  const values = f[phase] ?? f.start;
  const editFraming = (next: Framing, label: string, group?: string) =>
    adjust({ framing: next }, label, group);
  const position = (field: keyof FramePose, value: number) => {
    editFraming(
      { ...f, [phase]: { ...values, [field]: value } },
      "Adjusted " + phase + " framing",
      `frame-${phase}-${field}`,
    );
  };
  const setTone = (next: Partial<ShotTone>, group: string) =>
    adjust({ tone: { ...tone, ...next } }, "Adjusted shot color", group);
  const goPose = (which: "start" | "end") => {
    choosePose(which);
    select(which === "start" ? shot.start + 0.001 : shot.end - 0.001);
  };
  const removeWhy = rippleReason(p, index),
    duplicateWhy = duplicateReason(p, index);
  return (
    <div className="shotControls">
      <div className="row shotHeading">
        <h2>Shot {String(index + 1).padStart(2, "0")}</h2>
        <span className="spacer" />
        <small>
          {shot.locked ? "Locked" : `${(shot.end - shot.start).toFixed(2)}s`}
        </small>
      </div>
      <div className="shotIdentity">
        <img src={thumb} alt="" />
        <div>
          <strong>{clip.name}</strong>
          <small>
            {clip.width} × {clip.height} · {shot.role}
          </small>
        </div>
      </div>
      {batch}
      {maskPanel}
      <div className="shotSection">
        <div className="row">
          <h3>Sequence</h3>
          <span className="spacer" />
        </div>
        <div className="shotButtons">
          <button
            className="btn"
            disabled={!canMove(p, index, index - 1)}
            onClick={() => move(index, index - 1)}
          >
            <ArrowLeft /> Earlier
          </button>
          <button
            className="btn"
            disabled={!canMove(p, index, index + 1)}
            onClick={() => move(index, index + 1)}
          >
            Later <ArrowRight />
          </button>
          <button
            className="btn"
            disabled={!!duplicateWhy}
            title={duplicateWhy ?? "Insert a copy after this shot"}
            onClick={duplicate}
          >
            <Copy /> Duplicate
          </button>
          <button
            className="btn shotDelete"
            disabled={!!removeWhy}
            title={removeWhy ?? "Remove shot, close gap and shorten film"}
            onClick={remove}
          >
            <Trash2 /> Ripple delete
          </button>
        </div>
        <small className="shotHint">
          {(shot.locked
            ? "Unlock the shot to edit."
            : duplicateWhy || removeWhy) ?? "Drag shots on desktop to reorder."}
        </small>
        <small>
          Drag to reorder on desktop. Ripple delete closes the gap and trims the
          film end; music and words stay on their original clock.
        </small>
      </div>
      {timingPanel}
      <fieldset className="shotSection shotField" disabled={shot.locked}>
        <legend>Framing</legend>
        <div className="row">
          <span className="shotFieldLabel">Reframe mode</span>
          <select
            aria-label="Reframe mode"
            value={f.mode}
            onChange={(e) =>
              editFraming(
                { ...f, mode: e.target.value as Framing["mode"] },
                "Changed frame tracking mode",
              )
            }
          >
            <option value="auto">AI subject</option>
            <option value="manual">Manual crop</option>
          </select>
        </div>
        <MotionPanel
          shot={shot}
          t={t}
          adjust={(f, msg) => {
            choosePose("start");
            editFraming(f, msg);
          }}
          select={select}
        />
        <label className="checkRow">
          <input
            type="checkbox"
            checked={!!f.end}
            onChange={(e) => {
              editFraming(
                {
                  ...f,
                  end: e.target.checked ? { ...f.start } : undefined,
                  curve: undefined,
                },
                e.target.checked
                  ? "Enabled pose animation"
                  : "Removed pose animation",
              );
              if (!e.target.checked) choosePose("start");
            }}
          />{" "}
          Animate framing
        </label>
        {f.end && (
          <div className="poseRail" aria-label="Framing keyframes">
            <button
              className={phase === "start" ? "active" : ""}
              aria-pressed={phase === "start"}
              onClick={() => goPose("start")}
            >
              <i /> Start pose
            </button>
            <div className="poseTrack">
              <ChevronRight />
            </div>
            <button
              className={phase === "end" ? "active" : ""}
              aria-pressed={phase === "end"}
              onClick={() => goPose("end")}
            >
              <i /> End pose
            </button>
          </div>
        )}
        <Slider
          name={phase === "end" ? "End zoom" : "Zoom"}
          value={values.zoom}
          min={1}
          max={3}
          step={0.05}
          suffix="×"
          change={(x) => position("zoom", x)}
        />
        {f.mode === "manual" ? (
          <>
            <Slider
              name="Horizontal position"
              value={Math.round(values.x * 100)}
              min={0}
              max={100}
              suffix="%"
              change={(x) => position("x", x / 100)}
            />
            <Slider
              name="Vertical position"
              value={Math.round(values.y * 100)}
              min={0}
              max={100}
              suffix="%"
              change={(x) => position("y", x / 100)}
            />
          </>
        ) : (
          <small>
            AI subject tracking estimates an anchor. Switch to Manual crop to
            position it yourself.
          </small>
        )}
        <div className="row frameBottom">
          <button
            className={"btn" + (f.flip ? " active" : "")}
            aria-pressed={f.flip}
            onClick={() =>
              editFraming({ ...f, flip: !f.flip }, "Flipped shot horizontally")
            }
          >
            <FlipHorizontal /> Mirror
          </button>
          <button
            className="btn"
            disabled={!shot.framing}
            onClick={() => {
              adjust({ framing: undefined }, "Reset shot framing");
              choosePose("start");
            }}
          >
            <RotateCcw /> Reset frame
          </button>
        </div>
      </fieldset>
      <fieldset className="shotSection shotField" disabled={shot.locked}>
        <legend>Shot color</legend>
        <Slider
          name="Exposure"
          value={tone.exposure}
          min={-1}
          max={1}
          step={0.05}
          suffix=" EV"
          change={(x) => setTone({ exposure: x }, "exposure")}
        />
        <Slider
          name="Saturation"
          value={tone.saturation}
          min={0}
          max={200}
          suffix="%"
          change={(x) => setTone({ saturation: x }, "saturation")}
        />
        <Slider
          name="Shot temperature"
          value={tone.temperature ?? 0}
          min={-100}
          max={100}
          change={(temperature) => setTone({ temperature }, "temperature")}
        />
        <Slider
          name="Shot tint"
          value={tone.tint ?? 0}
          min={-100}
          max={100}
          change={(tint) => setTone({ tint }, "tint")}
        />
        <div className="row frameBottom">
          <button
            className="btn"
            disabled={!shot.tone}
            onClick={() => adjust({ tone: undefined }, "Reset shot color")}
          >
            <RotateCcw /> Reset color
          </button>
        </div>
        <small>
          Exposure and saturation precede the film look. Temperature and tint
          adjust its white balance for this shot.
        </small>
      </fieldset>
      <div className="shotSection">
        <h3>Shot attributes</h3>
        <div className="shotButtons">
          <button className="btn" onClick={copy}>
            <Copy /> Copy
          </button>
          <button
            className="btn"
            disabled={!copied || shot.locked}
            onClick={paste}
          >
            <ClipboardPaste /> Paste
          </button>
        </div>
        <small>
          Copy framing, motion and color, then select another shot to paste.
          Source and cut timing are unchanged.
        </small>
      </div>
    </div>
  );
}
