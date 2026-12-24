import { useEffect, useState } from "react";
import { balance, neutral, looks, type Grade } from "./grade";
import { Slider } from "./ShotControls";
import type { Plan } from "./types";
export function GradePanel({
  p,
  canvas,
  commit,
  split,
  setSplit,
}: {
  p: Plan;
  split: number;
  setSplit: (value: number) => void;
  canvas: HTMLCanvasElement | null;
  commit: (p: Plan, msg?: string, group?: string) => void;
}) {
  const [still, pin] = useState("");
  const [wave, show] = useState<string[]>([]);
  const [rgb, parade] = useState(false);
  const grade = p.grade ?? neutral;
  useEffect(() => {
    if (!canvas) return;
    const source = document.createElement("canvas");
    source.width = 120;
    source.height = 66;
    const g = source.getContext("2d", { willReadFrequently: true })!;
    const sample = () => {
      g.drawImage(canvas, 0, 0, 120, 66);
      const d = g.getImageData(0, 0, 120, 66).data;
      const paths = Array.from({ length: rgb ? 3 : 1 }, (_, ch) => {
        const points = new Set<number>();
        for (let i = 0; i < d.length; i += 4) {
          const value = rgb
            ? d[i + ch]
            : 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          const y = 64 - Math.round((value * 64) / 255);
          const x = (i / 4) % 120;
          points.add(y * 120 + (rgb ? ch * 40 + Math.floor(x / 3) : x));
        }
        return [...points]
          .map((n) => "M" + (n % 120) + " " + Math.floor(n / 120) + "h1")
          .join("");
      });
      show(paths);
    };
    sample();
    const id = setInterval(sample, 250);
    return () => clearInterval(id);
  }, [canvas, rgb]);
  const update = (next: Grade, group?: string) =>
    commit({ ...p, grade: next }, group ? "" : "Updated film grade", group);
  return (
    <div className="grading">
      <div className="row">
        <select
          aria-label="Video scope"
          value={rgb ? "rgb" : "luma"}
          onChange={(e) => parade(e.target.value === "rgb")}
        >
          <option value="luma">Luma waveform</option>
          <option value="rgb">RGB parade</option>
        </select>
        <span className="spacer" />
        <button
          className="tiny"
          onClick={() =>
            pin(still ? "" : (canvas?.toDataURL("image/jpeg", 0.86) ?? ""))
          }
        >
          {still ? "Clear still" : "Grab still"}
        </button>
      </div>
      {still && <img src={still} alt="Pinned reference frame" />}
      <svg
        role="img"
        aria-label={
          rgb
            ? "Preview RGB parade"
            : "Preview luma waveform from black to white"
        }
        viewBox="0 0 142 72"
      >
        {[0, 32, 64].map((y) => (
          <g key={y}>
            <path
              d={"M0 " + (y + 4) + "h120"}
              stroke="#494944"
              strokeWidth=".5"
            />
            <text x="123" y={y + 6} fontSize="7" fill="#ddd">
              {100 - (y * 100) / 64}
            </text>
          </g>
        ))}
        {wave.map((d, i) => (
          <path
            key={i}
            d={d}
            stroke={rgb ? ["#ff9286", "#8ce5b5", "#8dbaff"][i] : "#8ce5b5"}
            opacity=".8"
            strokeWidth=".75"
            transform="translate(0 4)"
          />
        ))}
      </svg>
      <div className="row compareRow">
        <label>
          <input
            type="checkbox"
            checked={!!split}
            onChange={() => setSplit(split ? 0 : 50)}
          />
          Compare
        </label>
        {split > 0 ? (
          <input
            type="range"
            min={1}
            max={99}
            value={split}
            aria-label="Before and after divider"
            onChange={(e) => setSplit(+e.target.value)}
          />
        ) : (
          <small>Original left · Grade right</small>
        )}
      </div>
      <div className="shotButtons">
        {Object.entries(looks).map(([name, value]) => (
          <button
            key={name}
            className="btn"
            aria-pressed={JSON.stringify(value) === JSON.stringify(grade)}
            onClick={() => update(value)}
          >
            {name}
          </button>
        ))}
      </div>
      {(Object.keys(neutral) as (keyof Grade)[]).map((k) => (
        <Slider
          key={k}
          name={k[0].toUpperCase() + k.slice(1)}
          min={["fade", "vignette"].includes(k) ? 0 : -100}
          max={100}
          value={grade[k]}
          change={(v) => update({ ...grade, [k]: v }, "grade-" + k)}
        />
      ))}
      <button
        className="btn full"
        disabled={p.shots.every((s) => s.locked)}
        onClick={() =>
          commit(balance(p), "Rebalanced exposure on unlocked shots")
        }
      >
        Match exposure across shots
      </button>
      <small>
        Replaces exposure on unlocked shots using measured source luminance.
        Undo to compare.
      </small>
    </div>
  );
}
