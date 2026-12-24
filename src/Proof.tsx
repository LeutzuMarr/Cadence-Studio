import { useState, useRef, useEffect } from "react";
import { video, paint, seek, type Assets } from "./media";
import type { Plan } from "./types";
import { ChevronLeft, ChevronRight } from "lucide-react";

// The proof owns its decoder. Seeking a proposal must never move the main
// playhead, interfere with export or change the project's saved state.
export function Proof({
  base,
  next,
  preview,
  assets,
}: {
  base: Plan;
  next: Plan;
  preview: number[];
  assets: Assets;
}) {
  const [at, select] = useState(0),
    [after, show] = useState(true),
    [phase, choose] = useState(65);
  const [message, setMessage] = useState("Reading frame…");
  const index = preview[at];
  const final = next.shots[index];
  const plan = after ? next : base;
  const shot = plan.shots.find((x) => x.id === final.id) ?? plan.shots[index];
  const url = assets[shot.clipId].url;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [source, load] = useState<{ url: string; v: HTMLVideoElement }>();
  const time = shot.start + ((shot.end - shot.start) * phase) / 100;
  useEffect(() => {
    const ctl = new AbortController();
    let media: HTMLVideoElement | undefined;
    setMessage("Reading frame…");
    video(url, ctl.signal)
      .then((v) => {
        if (ctl.signal.aborted) {
          v.removeAttribute("src");
          v.load();
          return;
        }
        media = v;
        load({ url, v });
      })
      .catch(() => {
        if (!ctl.signal.aborted) setMessage("Frame unavailable");
      });
    return () => {
      ctl.abort();
      if (media) {
        media.removeAttribute("src");
        media.load();
      }
    };
  }, [url]);
  useEffect(() => {
    if (!source || source.url !== url) return;
    const ctl = new AbortController();
    const id = requestAnimationFrame(() => {
      seek(source.v, shot.offset + time - shot.start, ctl.signal)
        .then(() => {
          if (ctl.signal.aborted || !canvas.current) return;
          paint(canvas.current, plan, source.v, time, shot);
          setMessage("");
        })
        .catch(() => {
          if (!ctl.signal.aborted) setMessage("Frame unavailable");
        });
    });
    return () => {
      cancelAnimationFrame(id);
      ctl.abort();
    };
  }, [source, plan, shot, url, time]);
  return (
    <section className="proof" aria-label="Review frames">
      <div className="row">
        <button
          className="tiny"
          aria-label="Previous preview shot"
          disabled={!at}
          onClick={() => select(at - 1)}
        >
          <ChevronLeft />
        </button>
        <span>Shot {String(index + 1).padStart(2, "0")}</span>
        <button
          className="tiny"
          aria-label="Next preview shot"
          disabled={at === preview.length - 1}
          onClick={() => select(at + 1)}
        >
          <ChevronRight />
        </button>
        <span className="spacer" />
        <button
          className="tiny"
          aria-pressed={!after}
          onClick={() => show(false)}
        >
          Before
        </button>
        <button
          className="tiny"
          aria-pressed={after}
          onClick={() => show(true)}
        >
          After
        </button>
      </div>
      <div className="proofImage">
        <canvas
          ref={canvas}
          aria-label="Proposed shot frame"
          hidden={!!message}
        />
        {message && <small role="status">{message}</small>}
      </div>
      <div className="row">
        <input
          aria-label="Scrub proposed shot"
          type="range"
          min={0}
          max={99}
          value={phase}
          onChange={(e) => choose(+e.target.value)}
        />
        <output>{time.toFixed(2)}s</output>
      </div>
    </section>
  );
}
