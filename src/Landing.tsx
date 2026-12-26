import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Maximize2,
  Pause,
  Play,
  Plus,
  Volume2,
  VolumeX,
} from "lucide-react";
import "./landing.css";

// Keep old plans addressable without mistaking a coast clip for a balloon take.
export const classic =
  new URLSearchParams(location.search).get("demo") === "classic";
export const samplePrefix = classic ? "" : "coast-";
const poster = classic ? "/demo/poster.jpg" : "/demo/coast.jpg";
const src = classic ? "/demo/preview.mp4" : "/demo/coast.webm";
const clock = (s: number) => "00:" + String(Math.floor(s)).padStart(2, "0");

function canAutoplay() {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean } })
    .connection;
  return (
    !net?.saveData && !matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

type Props = {
  suspended: boolean;
  create: () => void;
  demo: () => void;
  preview: () => void;
};

export function Landing({ suspended, create, demo, preview }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [wanted, setWanted] = useState(canAutoplay);
  const [muted, setMuted] = useState(true);
  const [hidden, setHidden] = useState(document.hidden);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [peek, setPeek] = useState<number>();
  const pending = useRef<number | null>(null);
  const marker = useRef<HTMLElement>(null);

  // The six cuts in the web preview are four seconds apart. Keep the
  // surfer in view when a portrait viewport crops the edges of the film.
  useEffect(() => {
    const player = video.current!;
    const position = (seconds: number) => {
      if (!classic)
        player.style.setProperty(
          "--subject",
          ["64%", "82%", "58%", "29%", "69%", "47%"][
            Math.min(5, Math.floor(seconds / 4))
          ],
        );
      if (marker.current)
        marker.current.style.left = Math.min(100, (seconds / 24) * 100) + "%";
    };
    let frame = 0;
    const sync = () => {
      position(player.currentTime);
      if (!player.paused) frame = requestAnimationFrame(sync);
    };
    const update = () => {
      cancelAnimationFrame(frame);
      sync();
    };
    player.addEventListener("playing", update);
    player.addEventListener("seeked", update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      player.removeEventListener("playing", update);
      player.removeEventListener("seeked", update);
    };
  }, [failed]);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      if (motion.matches) setWanted(false);
    };
    const visibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    motion.addEventListener("change", change);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", change);
    };
  }, []);
  useEffect(() => {
    const player = video.current!;
    if (suspended || hidden || !wanted || failed) {
      player.pause();
      return;
    }
    let ignore = false;
    player.play().catch(() => {
      if (!ignore) setWanted(false);
    });
    return () => {
      ignore = true;
      player.pause();
    };
  }, [wanted, suspended, hidden, failed]);
  const playLabel = playing ? "Pause preview" : "Play preview";
  const soundLabel = muted ? "Unmute preview" : "Mute preview";
  return (
    <main className="stage">
      <video
        ref={video}
        className="footage"
        src={src}
        poster={poster}
        loop
        playsInline
        muted={muted}
        aria-hidden="true"
        tabIndex={-1}
        preload="none"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          if (pending.current !== null) {
            e.currentTarget.currentTime = pending.current;
            pending.current = null;
          }
        }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onError={() => setFailed(true)}
      />
      <section className="pitch">
        <h2>
          <span>
            <b>Cut to</b>
          </span>{" "}
          <span>
            <b>
              the <em>beat.</em>
            </b>
          </span>
        </h2>
        <p>Drop in clips and a song. AI cuts to the rhythm.</p>
        <div className="launch">
          <button className="btn primary" onClick={create}>
            <Plus />
            New project
          </button>
          <button className="btn try" onClick={demo}>
            Try the demo
            <ArrowUpRight />
          </button>
        </div>
      </section>
      <section aria-label="Demo film" className="deck">
        {failed ? (
          <p role="status">Preview unavailable. Try the editable demo.</p>
        ) : (
          <>
            <div className="reelTools">
              <button
                type="button"
                className="reelPlay"
                title={playLabel}
                aria-label={playLabel}
                onClick={() => setWanted(!playing)}
              >
                {playing ? (
                  <Pause fill="currentColor" />
                ) : (
                  <Play fill="currentColor" />
                )}
              </button>
              <button
                className="reelTitle"
                onClick={preview}
                aria-label="Watch Chasing Light"
              >
                Chasing Light
              </button>
              <span className="reelTime">
                {clock(time)} <span>/ 00:24</span>
              </span>
              <span className="spacer" />
              <button
                title={soundLabel}
                aria-label={soundLabel}
                onClick={() => {
                  setMuted(!muted);
                  if (muted) setWanted(true);
                }}
              >
                {muted ? <VolumeX /> : <Volume2 />}
              </button>
              <button
                title="Expand preview"
                aria-label="Expand preview"
                onClick={preview}
              >
                <Maximize2 />
              </button>
            </div>
            <div
              className="stripPreview"
              onPointerMove={(event) => {
                if (event.pointerType !== "mouse") return;
                const rect = event.currentTarget.getBoundingClientRect();
                setPeek(
                  Math.max(
                    0,
                    Math.min(
                      24,
                      (24 * (event.clientX - rect.left)) / rect.width,
                    ),
                  ),
                );
              }}
              onPointerLeave={() => setPeek(undefined)}
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n}>
                  <img src={"/demo/" + samplePrefix + n + ".jpg"} alt="" />
                </div>
              ))}
              <i aria-hidden="true" ref={marker} />
              {peek !== undefined && (
                <span
                  className="peek"
                  aria-hidden="true"
                  style={{ left: (peek / 24) * 100 + "%" }}
                >
                  {clock(peek)}
                </span>
              )}
              <input
                type="range"
                min="0"
                max="24"
                step="0.1"
                value={time}
                disabled={suspended}
                aria-label="Seek preview"
                aria-valuetext={clock(time) + " of 00:24"}
                onChange={(e) => {
                  const at = Number(e.currentTarget.value);
                  const player = video.current!;
                  if (player.readyState === 0) {
                    pending.current = at;
                    player.preload = "auto";
                  } else player.currentTime = at;
                  setTime(at);
                }}
              />
            </div>
          </>
        )}
      </section>
    </main>
  );
}
