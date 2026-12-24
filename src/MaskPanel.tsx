import { useEffect, useState } from "react";
import { Scan, Trash2 } from "lucide-react";
import {
  effects,
  maskEdit,
  updateMask,
  type Detector,
  type SubjectMask,
} from "./mask";
import { Slider } from "./ShotControls";
import type { Plan } from "./types";
export function MaskPanel({
  p,
  index,
  detect,
  commit,
}: {
  p: Plan;
  index: number;
  detect: Detector;
  commit: (p: Plan, msg?: string, group?: string) => void;
}) {
  const s = p.shots[index],
    m = s.mask;
  const [pending, setPending] = useState<AbortController>();
  const [status, progress] = useState("");
  const [error, warn] = useState("");
  useEffect(() => () => pending?.abort(), [pending, p]);
  async function create() {
    const ctl = new AbortController();
    setPending(ctl);
    warn("");
    try {
      const [next, label] = await maskEdit(
        p,
        s,
        { effect: "blur", subject: false },
        detect,
        ctl.signal,
        progress,
      );
      if (!ctl.signal.aborted) commit(next, label);
    } catch (e) {
      if (!ctl.signal.aborted) warn((e as Error).message);
    } finally {
      setPending(undefined);
      progress("");
    }
  }
  const set = (change: Partial<SubjectMask>, key?: string) =>
    m &&
    commit(
      updateMask(p, s, { ...m, ...change }),
      key ? "" : "Adjusted subject mask",
      key ? s.id + "-mask-" + key : undefined,
    );
  return (
    <fieldset className="shotSection shotField maskPanel" disabled={s.locked}>
      <legend>Subject mask</legend>
      {pending ? (
        <div role="status" className="row">
          {status}
          <button className="tiny" onClick={() => pending.abort()}>
            Cancel
          </button>
        </div>
      ) : !m ? (
        <button className="btn full" onClick={create}>
          <Scan /> Mask subject
        </button>
      ) : (
        <>
          <div className="row">
            <label>
              <input
                type="checkbox"
                checked={m.enabled}
                onChange={() => set({ enabled: !m.enabled })}
              />
              Enable mask
            </label>
            <span className="spacer" />
            <button
              className="icon"
              aria-label="Remove mask"
              onClick={() => commit(updateMask(p, s), "Removed mask")}
            >
              <Trash2 />
            </button>
          </div>
          <div className="segments row">
            {["Subject", "Background"].map((label, i) => (
              <button
                key={label}
                aria-pressed={m.subject === (i === 0)}
                onClick={() => set({ subject: i === 0 })}
              >
                {label}
              </button>
            ))}
          </div>
          <label>
            Mask effect
            <select
              value={m.effect}
              onChange={(e) =>
                set({ effect: e.target.value as SubjectMask["effect"] })
              }
            >
              {Object.entries(effects).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {m.effect !== "matte" && (
            <Slider
              name="Amount"
              min={0}
              max={100}
              value={m.amount}
              suffix="%"
              change={(amount) => set({ amount }, "amount")}
            />
          )}
          <Slider
            name="Feather"
            min={0}
            max={32}
            suffix=" px"
            value={m.feather}
            change={(feather) => set({ feather }, "feather")}
          />
          <Slider
            name="Threshold"
            min={5}
            max={95}
            value={m.threshold}
            suffix="%"
            change={(threshold) => set({ threshold }, "threshold")}
          />
          <small>
            {m.frames.length} local AI samples ·{" "}
            {m.effect === "matte"
              ? "Matte only exports the black and white selection."
              : "Check the edges in motion before export."}
          </small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <small>
        {m
          ? "Approximate mask. Unsuitable for reliable anonymization."
          : "Find the main foreground locally and soften the background."}
      </small>
    </fieldset>
  );
}
