import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Check,
  Trash2,
  ArrowUp,
  WandSparkles,
} from "lucide-react";
import type { Plan, Word } from "./types";
import { planEdits } from "./copilot";
export function Proposal({
  p,
  t,
  apply,
  quick,
}: {
  p: Plan;
  t: number;
  apply: (n: Plan, info: string) => void;
  quick: (s: string) => void;
}) {
  const [query, write] = useState(""),
    [pending, setPending] = useState<AbortController>(),
    [suggest, set] = useState<Awaited<ReturnType<typeof planEdits>>>(),
    [error, warn] = useState("");
  useEffect(() => () => pending?.abort(), [pending]);
  async function review() {
    if (pending || !query.trim()) return;
    if (
      /^(?:cut \d+ seconds|make the intro darker|make it faster on the chorus|replace shot \d+ with something sharper|add caption: .+)$/i.test(
        query.trim(),
      )
    ) {
      quick(query);
      write("");
      warn("");
      return;
    }
    const ctl = new AbortController();
    setPending(ctl);
    warn("");
    set(undefined);
    try {
      const changes = await planEdits(p, t, query, ctl.signal);
      if (!ctl.signal.aborted) set(changes);
    } catch (e) {
      if (!ctl.signal.aborted) warn((e as Error).message);
    } finally {
      setPending(undefined);
    }
  }
  return (
    <div className="proposal">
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
          placeholder="Give the shots room to breathe and soften the transitions…"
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
            Understanding locally…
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
      {error && <p role="alert">{error}</p>}
      {suggest && suggest.base === p && (
        <section className="review" aria-label="Proposed edit">
          <strong>
            <WandSparkles /> {suggest.semantic ? "MiniLM" : "Command"} · Review
          </strong>
          {suggest.edits.map((e, i) => (
            <p key={i}>{e}</p>
          ))}
          <div className="row">
            <button
              className="btn primary"
              onClick={() => {
                apply(suggest.next, suggest.edits.join(" · "));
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
  const i = Math.max(
      0,
      p.words.reduce((idx, w, j) => (w.start <= t ? j : idx), 0),
    ),
    word = p.words[i];
  return (
    <section className="cues">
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
          change(p.words.flatMap((old, j) => (j !== i ? [old] : w ? [w] : [])));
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
        if (valid) save({ text: text.trim(), start: +start, end: +end });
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
