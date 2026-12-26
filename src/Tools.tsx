import { wordAt } from "./subtitles";
import { cutWindow } from "./transition";
import { Proof } from "./Proof";
import { rangeLabel } from "./direction";
import type { Assets } from "./media";
import type { Detector } from "./mask";
import { useEffect, useMemo, useState, useRef } from "react";
import {
  Play,
  Square,
  ChevronLeft,
  ChevronRight,
  Check,
  Trash2,
  ArrowUp,
  WandSparkles,
  ChevronDown,
} from "lucide-react";
import type { Plan, Word } from "./types";
import { planEdits } from "./copilot";
import { cutBounds, nextCut, rollCut } from "./actions";
import { reviewPlan } from "./review";

export function CutTiming({
  p,
  index,
  snap,
  running,
  reviewing,
  preview,
  apply,
}: {
  p: Plan;
  index: number;
  snap: boolean;
  running: boolean;
  reviewing: boolean;
  preview: (i: number) => void;
  apply: (next: Plan, at: number) => void;
}) {
  const [side, choose] = useState<"in" | "out">("out");
  const effective =
    index === 0 ? "out" : index === p.shots.length - 1 ? "in" : side;
  const i = effective === "out" ? index : index - 1;
  const bounds = cutBounds(p, i);
  const earlier = nextCut(p, i, -1, snap),
    later = nextCut(p, i, 1, snap);
  if (p.shots.length < 2) return null;
  const at = p.shots[i].end;
  const span = cutWindow(p, i)!;
  return (
    <details className="trim cutTiming">
      <summary>
        Cut timing <small>{at.toFixed(2)}s</small>
      </summary>
      <label>
        Boundary
        <select
          disabled={running}
          aria-label="Cut boundary"
          value={effective}
          onChange={(e) => choose(e.target.value as "in" | "out")}
        >
          {index > 0 && <option value="in">Before selected shot</option>}
          {index < p.shots.length - 1 && (
            <option value="out">After selected shot</option>
          )}
        </select>
      </label>
      <div className="row cutNudge">
        <button
          className="btn"
          disabled={running || earlier === undefined}
          onClick={() =>
            earlier !== undefined && apply(rollCut(p, i, earlier), earlier)
          }
        >
          <ChevronLeft /> Earlier
        </button>
        <strong>{at.toFixed(2)}s</strong>
        <button
          className="btn"
          disabled={running || later === undefined}
          onClick={() =>
            later !== undefined && apply(rollCut(p, i, later), later)
          }
        >
          Later <ChevronRight />
        </button>
      </div>
      <button
        className="btn full"
        onClick={() => preview(i)}
        disabled={running && !reviewing}
        aria-describedby="cut-span"
      >
        {reviewing ? (
          <>
            <Square /> Stop preview
          </>
        ) : (
          <>
            <Play /> Preview cut
          </>
        )}
      </button>
      <small id="cut-span">
        {span.start.toFixed(2)}–{span.end.toFixed(2)}s ·{" "}
        {reviewing ? "Esc to return" : "Plays once with sound, then returns."}
      </small>
      <small>
        {!bounds
          ? "Unlock both neighboring shots and leave source footage available."
          : `${snap ? "Nearest legal beat" : "0.1s steps"} · ${bounds.min.toFixed(2)}–${bounds.max.toFixed(2)}s available. Total film length and captions stay fixed.`}
      </small>
    </details>
  );
}

export function EditReview({
  p,
  jump,
}: {
  p: Plan;
  jump: (at: number) => void;
}) {
  const r = useMemo(() => reviewPlan(p), [p]);
  const pct =
    r.cuts && r.beatAvailable
      ? Math.round((r.onBeat / r.cuts) * 100) + "%"
      : "—";
  return (
    <details className="trim editReview">
      <summary>
        Edit review{" "}
        <small>
          {r.findings.length
            ? `${r.findings.length} to inspect`
            : "No flagged cuts"}
        </small>
      </summary>
      <div className="reviewMetrics">
        <div>
          <strong>{pct}</strong>
          <small>On beat</small>
        </div>
        <div>
          <strong>
            {r.used}/{r.sources}
          </strong>
          <small>Sources used</small>
        </div>
        <div>
          <strong>{r.quality ?? "—"}</strong>
          <small>Sample quality</small>
        </div>
      </div>
      <small>
        Cut timing ±80 ms from the estimated beat grid. Quality is a sampled
        estimate, not a creative score.
      </small>
      {r.findings.length ? (
        <div className="reviewFindings">
          {r.findings.map((f, i) => (
            <button
              key={i}
              className="prompt"
              onClick={() => jump(p.shots[f.index].start + 0.001)}
            >
              <span>
                <b>Shot {String(f.index + 1).padStart(2, "0")}</b>
                <br />
                {f.text}
              </span>
              <ChevronDown />
            </button>
          ))}
        </div>
      ) : (
        <p>
          No unusually short, repeated-source or low-score shots in these
          sampled checks.
        </p>
      )}
    </details>
  );
}
export function Proposal({
  detect,
  assets,
  selection,
  p,
  t,
  apply,
}: {
  p: Plan;
  t: number;
  apply: (n: Plan, info: string, focus?: number) => void;
  detect: Detector;
  assets: Assets;
  selection: number[];
}) {
  const [status, progress] = useState("");
  const [query, write] = useState(""),
    [pending, setPending] = useState<AbortController>(),
    [suggest, set] = useState<Awaited<ReturnType<typeof planEdits>>>(),
    [error, warn] = useState("");
  const card = useRef<HTMLElement>(null);
  const target = p.shots.find((x) => t < x.end) ?? p.shots.at(-1)!;
  const selected = selection.length
    ? "range-" + selection.join(",")
    : target.id;
  useEffect(() => {
    if (!suggest) return;
    card.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView({ block: "nearest" });
  }, [suggest]);
  useEffect(() => () => pending?.abort(), [pending, p, selected]);
  useEffect(() => {
    set(undefined);
    warn("");
  }, [p, selected]);
  async function review() {
    if (pending || !query.trim()) return;
    const ctl = new AbortController();
    setPending(ctl);
    progress("Understanding locally…");
    warn("");
    set(undefined);
    try {
      const changes = await planEdits(
        p,
        t,
        query,
        ctl.signal,
        detect,
        progress,
        selection,
      );
      if (!ctl.signal.aborted) set(changes);
    } catch (e) {
      if (!ctl.signal.aborted) warn((e as Error).message);
    } finally {
      setPending(undefined);
    }
  }
  return (
    <div className="proposal">
      <div className="scopeLabel">
        <span>
          {suggest?.preview.length
            ? rangeLabel(suggest.preview)
            : selection.length
              ? rangeLabel(selection)
              : "Shot " + (p.shots.indexOf(target) + 1)}
        </span>{" "}
        · Picture target
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void review();
        }}
      >
        <textarea
          aria-label="Edit command"
          rows={3}
          disabled={!!pending}
          value={query}
          maxLength={320}
          placeholder="Pan right on shots 2–4 and set exposure to +0.3 EV…"
          onChange={(e) => {
            write(e.target.value);
            set(undefined);
            warn("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void review();
            }
          }}
        />
        {pending ? (
          <div role="status" className="row">
            {status}
            <button
              type="button"
              className="tiny"
              onClick={() => pending.abort()}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn primary" disabled={!query.trim()}>
            Apply <ArrowUp />
          </button>
        )}
      </form>
      {!pending && !suggest && (
        <div className="creativeExamples">
          {[
            "Pan right",
            "Exposure +0.25 EV",
            "Polish the film",
            "Blur background",
            "Slow zoom in",
            "Match exposure",
            "Vertical reel",
          ].map((q) => (
            <button
              key={q}
              className="tiny"
              onClick={() => {
                write(q);
                warn("");
              }}
            >
              {q}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {suggest && suggest.base === p && (
        <section
          ref={card}
          tabIndex={-1}
          className="review"
          aria-label="Proposed edit"
        >
          <strong role="status">
            <WandSparkles /> {suggest.semantic ? "MiniLM" : "Command"} · Review
          </strong>
          {!!suggest.preview.length && (
            <Proof
              base={suggest.base}
              next={suggest.next}
              preview={suggest.preview}
              assets={assets}
            />
          )}
          {suggest.edits.map((e, i) => (
            <p key={i}>{e}</p>
          ))}
          <div className="row">
            <button
              className="btn primary"
              onClick={() => {
                apply(suggest.next, suggest.edits.join(" · "), suggest.focus);
                set(undefined);
                write("");
              }}
            >
              Confirm edit
            </button>
            <button className="tiny" onClick={() => set(undefined)}>
              Discard
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
export function CueEditor({
  p,
  t,
  change,
  jump,
}: {
  p: Plan;
  t: number;
  change: (words: Word[]) => void;
  jump: (t: number) => void;
}) {
  const i = Math.max(0, wordAt(p.words, t)),
    word = p.words[i];
  return (
    <section className="cues" aria-label="Word editor">
      <div className="row">
        <button
          className="icon"
          aria-label="Previous word"
          disabled={!i}
          onClick={() => jump(p.words[i - 1].start)}
        >
          <ChevronLeft />
        </button>
        <strong>
          Word {i + 1} / {p.words.length}
        </strong>
        <button
          className="icon"
          aria-label="Next word"
          disabled={!p.words[i + 1]}
          onClick={() => jump(p.words[i + 1].start)}
        >
          <ChevronRight />
        </button>
      </div>
      <CueForm
        key={i + JSON.stringify(word)}
        word={word}
        low={p.words[i - 1]?.end ?? 0}
        high={p.words[i + 1]?.start ?? p.duration}
        save={(w) => {
          const words = p.words.slice();
          if (w) words[i] = w;
          else {
            words.splice(i, 1);
            if (word.cueStart && words[i])
              words[i] = { ...words[i], cueStart: true };
          }
          change(words);
          if (w) jump(w.start);
        }}
      />
      <div className="transcript">
        {p.words.map((w, j) => (
          <button key={j} aria-pressed={i === j} onClick={() => jump(w.start)}>
            {w.text}
          </button>
        ))}
      </div>
    </section>
  );
}
function CueForm({
  word,
  low,
  high,
  save,
}: {
  word: Word;
  low: number;
  high: number;
  save: (w?: Word) => void;
}) {
  const [text, edit] = useState(word.text),
    [start, a] = useState(String(word.start)),
    [end, b] = useState(String(word.end));
  const valid =
    text.trim() &&
    start &&
    end &&
    +start >= low - 0.000001 &&
    +end <= high + 0.000001 &&
    +end > +start;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid)
          save({ ...word, text: text.trim(), start: +start, end: +end });
      }}
    >
      <input
        aria-label="Caption word"
        value={text}
        onChange={(e) => edit(e.target.value)}
        maxLength={80}
      />
      <div className="row">
        <label>
          Start (s)
          <input
            type="number"
            step="any"
            value={start}
            onChange={(e) => a(e.target.value)}
          />
        </label>
        <label>
          End (s)
          <input
            type="number"
            step="any"
            value={end}
            onChange={(e) => b(e.target.value)}
          />
        </label>
      </div>
      {!valid && (
        <small role="alert">
          Enter a word between {low.toFixed(3)} and {high.toFixed(3)} seconds.
        </small>
      )}
      <div className="row">
        <button
          type="button"
          aria-label="Delete word"
          className="icon"
          onClick={() => save()}
        >
          <Trash2 />
        </button>
        <button className="btn" disabled={!valid}>
          <Check />
          Save word
        </button>
      </div>
    </form>
  );
}
export function backupKey(p: Plan) {
  const sig = JSON.stringify([
    p.music.name,
    p.ordered ?? false,
    p.clips.map((c) => [c.name, c.width, c.height, c.duration]).sort(),
  ]);
  let h = 0;
  for (let i = 0; i < sig.length; i++)
    h = (Math.imul(31, h) + sig.charCodeAt(i)) | 0;
  return "cadence.draft." + (h >>> 0);
}
export function readBackup(p: Plan) {
  try {
    return localStorage.getItem(backupKey(p));
  } catch {
    return null;
  }
}
