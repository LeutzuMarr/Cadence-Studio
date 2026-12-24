import { useState } from "react";
import type { Plan } from "./types";
import { timingLimits, timingStep, type Step, type TimingTool } from "./timing";

export function TimingPanel({
  p,
  index,
  apply,
}: {
  p: Plan;
  index: number;
  apply: (tool: TimingTool, delta: number) => void;
}) {
  const [tool, choose] = useState<TimingTool>("Slip");
  const [step, setStep] = useState<Step>("frame");
  const s = p.shots[index];
  const { min, max, reason } = timingLimits(p, index, tool);
  const before = timingStep(p, index, tool, step, -1),
    after = timingStep(p, index, tool, step, 1);
  const start = tool === "Slip" ? s.offset : s.start;
  const seconds = (n: number) => n.toFixed(3) + "s";
  return (
    <fieldset className="shotSection shotField timingPanel">
      <legend>Precision timing</legend>
      <div className="row segments">
        {(["Slip", "Slide"] as const).map((name) => (
          <button
            key={name}
            aria-pressed={tool === name}
            onClick={() => {
              choose(name);
              if (name === "Slip" && step === "beat") setStep("frame");
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <small>
        {tool === "Slip"
          ? "Change the source frames. Both cuts stay fixed."
          : "Move the shot with its frames. Trim the two neighbors to fit."}
      </small>
      <div className="timingReadout" role="status" aria-atomic="true">
        {tool === "Slip" ? "Source" : "Film"} · {seconds(start)} –{" "}
        {seconds(start + (s.end - s.start))}
      </div>
      <label className="row">
        <span className="shotFieldLabel">Timing step</span>
        <select value={step} onChange={(e) => setStep(e.target.value as Step)}>
          <option value="frame">1 frame · 24 fps</option>
          <option value="quarter">0.25 seconds</option>
          {tool === "Slide" && <option value="beat">Nearest beat</option>}
        </select>
      </label>
      <div className="shotButtons">
        {[before, after].map((delta, j) => (
          <button
            className="btn"
            key={j}
            disabled={delta === undefined}
            onClick={() => delta !== undefined && apply(tool, delta)}
          >
            {tool} {j ? "later" : "earlier"}
          </button>
        ))}
      </div>
      <small>
        {reason ||
          (before === undefined && after === undefined
            ? step === "beat"
              ? "No reachable beat for the start cut. Try a smaller step."
              : "Not enough room for this step."
            : "Available · " +
              seconds(-min) +
              " earlier / " +
              seconds(max) +
              " later")}
      </small>
    </fieldset>
  );
}
