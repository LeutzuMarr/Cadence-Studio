import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ZoomIn,
  ZoomOut,
  ArrowLeftRight,
} from "lucide-react";
import { curveName, curves, progressAt, poseAt, defaultFraming } from "./shot";
import { camera, moves, reverseMotion, type Motion } from "./motion";
import type { Shot, Framing } from "./types";

const icons = {
  push: ZoomIn,
  reveal: ZoomOut,
  panLeft: ArrowLeft,
  panRight: ArrowRight,
  tiltUp: ArrowUp,
  tiltDown: ArrowDown,
};
export function MotionPanel({
  shot,
  t,
  adjust,
  select,
}: {
  shot: Shot;
  t: number;
  adjust: (f: Framing, msg: string) => void;
  select: (at: number) => void;
}) {
  const f = shot.framing ?? defaultFraming,
    name = curveName(f.curve);
  const length = shot.end - shot.start;
  const time = Math.max(0, Math.min(1, (t - shot.start) / length));
  const y = (v: number) => 56 - 48 * progressAt(f.curve, v);
  const at = poseAt(shot, t);
  return (
    <div className="motionPanel">
      <div className="moveGrid">
        {(Object.keys(moves) as Motion[]).map((key) => {
          const Icon = icons[key];
          return (
            <button
              key={key}
              title={"Replace framing · " + moves[key]}
              onClick={() => {
                adjust(camera(f, key), moves[key] + " · smooth motion");
                select(shot.start + length / 2);
              }}
            >
              <Icon />
              {moves[key]}
            </button>
          );
        })}
      </div>
      {f.end && (
        <>
          <div className="row">
            <select
              aria-label="Motion curve"
              value={name}
              onChange={(e) =>
                adjust(
                  { ...f, curve: curves[e.target.value] },
                  "Changed motion curve",
                )
              }
            >
              {name === "Custom" && <option disabled>Custom</option>}
              {Object.keys(curves).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <span className="spacer" />
            <button
              className="tiny"
              onClick={() => adjust(reverseMotion(f), "Reversed camera motion")}
            >
              <ArrowLeftRight /> Reverse
            </button>
          </div>
          <div className="motionGraph">
            <svg
              viewBox="0 0 240 64"
              aria-hidden="true"
              preserveAspectRatio="none"
            >
              <path
                d="M6 8H234M6 32H234M6 56H234M63 8V56M120 8V56M177 8V56"
                stroke="#42413b"
                strokeDasharray="2 3"
              />
              <path
                d={Array.from(
                  { length: 41 },
                  (_, i) =>
                    (i ? "L" : "M") + (6 + (228 * i) / 40) + " " + y(i / 40),
                ).join(" ")}
                stroke="#f0bd4a"
                strokeWidth="2"
                fill="none"
              />
              <path d={"M" + (6 + 228 * time) + " 0v64"} stroke="#fff9" />
              <circle cx={6 + 228 * time} cy={y(time)} r={3.5} fill="#fff" />
            </svg>
            <input
              aria-label="Scrub camera motion"
              type="range"
              min={0}
              max={1000}
              value={Math.round(time * 1000)}
              aria-valuetext={(time * length).toFixed(2) + " seconds"}
              onChange={(e) =>
                select(
                  shot.start +
                    Math.min(
                      length - 0.00001,
                      (length * +e.target.value) / 1000,
                    ),
                )
              }
            />
          </div>
          <div className="row motionReadout">
            <span>{(time * length).toFixed(2)}s</span>
            <span className="spacer" />
            <span>{at.zoom.toFixed(2)}×</span>
            {f.mode === "manual" && (
              <span>
                X {Math.round(at.x * 100)} · Y {Math.round(at.y * 100)}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
