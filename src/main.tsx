import { readSubtitles, shiftTrack } from "./subtitles";
import { TimingPanel } from "./TimingPanel";
import { cutWindow, shotEntry } from "./transition";
import { retime } from "./timing";
import { rangeLabel } from "./direction";
import { GradePanel } from "./GradePanel";
import { MaskPanel } from "./MaskPanel";
import { detector } from "./detect";
import { collectMedia, maxClips, mediaKind } from "./importQueue";
import { ImportList } from "./ImportList";
import { splitPoint, splitShot } from "./actions";
import { Scissors, Crop, Keyboard, Repeat } from "lucide-react";
import { ShotControls, type ShotAttributes } from "./ShotControls";
import {
  canMove,
  moveShot,
  rippleDelete,
  rippleReason,
  duplicateShot,
  duplicateReason,
  editShot,
} from "./shot";
import {
  Proposal,
  CueEditor,
  backupKey,
  readBackup,
  CutTiming,
  EditReview,
} from "./Tools";
import { zipSync } from "fflate";
import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpRight,
  ArrowRight,
  Play,
  Pause,
  Plus,
  ChevronDown,
  ShieldCheck,
  HardDrive,
  Upload,
  LockKeyhole,
  LockKeyholeOpen,
  Undo2,
  Redo2,
  Download,
  Clapperboard,
  Music2,
  Film,
  SkipBack,
  SkipForward,
  Maximize2,
  WandSparkles,
  SlidersHorizontal,
  AudioLines,
  Captions,
  X,
  Check,
  ScanLine,
  Repeat2,
  Link2,
  Copy,
  LoaderCircle,
  Clock3,
  PanelTop,
  Volume2,
  Video,
  ChevronRight,
  Trash2,
} from "lucide-react";
import type { Plan, Style, Clip } from "./types";
import {
  direct,
  preset,
  analyzeClip,
  analyzeMusic,
  analyzeReference,
} from "./engine";
import {
  audio,
  transitionFrame,
  play,
  video,
  seek,
  thumb,
  paint,
  current,
  release,
  type Assets,
} from "./media";
import { assemble, command, recut, styles, swap } from "./actions";
import {
  mix,
  wav,
  timedWords,
  transcribe,
  replaceShotWords,
  translate,
  snapWords,
} from "./sound";
import { social, report, editorPackage } from "./link";
import "./base.css";
import "./studio.css";
const formats = ["16:9", "9:16", "1:1"] as const;

const maxAudioBytes = 100 * 1024 * 1024;
const panels = [
  "Director",
  "Shot",
  "Style",
  "Sound",
  "Captions",
  "Copilot",
] as const;
const icons = [
  Clapperboard,
  Crop,
  SlidersHorizontal,
  AudioLines,
  Captions,
  WandSparkles,
];
const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");
const time = (t: number) => pad(t / 60) + ":" + pad(t % 60);
const stamp = (t: number) => time(t) + "." + pad((t * 100) % 100);
const blob = (data: unknown) =>
  new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
function save(b: Blob, name: string) {
  const url = URL.createObjectURL(b),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 90000);
}
function Brand() {
  return (
    <h1>
      <svg viewBox="0 0 42 36" width="38" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 2h8L8 34H0zm11 0h8L19 34h-8zm11 0h8L30 34h-8z"
        />
      </svg>
      Cadence <span>Studio</span>
    </h1>
  );
}
function Icon({
  name,
  go,
  children,
  disabled = false,
}: {
  name: string;
  go: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      className="icon"
      aria-label={name}
      title={name}
      disabled={disabled}
      onClick={go}
    >
      {children}
    </button>
  );
}
function Line({
  name,
  value,
  min,
  max,
  step = 1,
  change,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  change: (n: number) => void;
}) {
  return (
    <label className="line">
      <span>
        {name}
        <b aria-hidden="true">{Number(value.toFixed(2))}</b>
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
function FileButton({
  label,
  accept,
  multiple = false,
  choose,
  icon = <Upload />,
}: {
  label: string;
  accept: string;
  multiple?: boolean;
  choose: (files: File[]) => void;
  icon?: ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className="btn file" onClick={() => ref.current?.click()}>
        {icon}
        {label}
      </button>
      <input
        hidden
        ref={ref}
        aria-label={label}
        type="file"
        multiple={multiple}
        accept={accept}
        onChange={(e) => {
          if (e.target.files?.length) choose([...e.target.files]);
          e.target.value = "";
        }}
      />
    </>
  );
}
function TrackSync({
  p,
  apply,
}: {
  p: Plan;
  apply: (words: Plan["words"]) => void;
}) {
  const [step, setStep] = useState(0.1);
  const first = p.words[0].start,
    last = p.words.at(-1)!.end;
  return (
    <>
      <div role="status" aria-atomic="true" className="timingReadout">
        {p.words.length} words · {first.toFixed(3)}s – {last.toFixed(3)}s
      </div>
      <label>
        Shift all captions
        <select value={step} onChange={(e) => setStep(Number(e.target.value))}>
          <option value={1 / 24}>1 frame · 24 fps</option>
          <option value={0.1}>0.1 seconds</option>
          <option value={0.5}>0.5 seconds</option>
        </select>
      </label>
      <div className="shotButtons">
        {[-step, step].map((delta) => (
          <button
            key={Math.sign(delta)}
            className="btn"
            aria-label={
              delta < 0 ? "Shift captions earlier" : "Shift captions later"
            }
            disabled={first + delta < -1e-8 || last + delta > p.duration + 1e-8}
            onClick={() => {
              const words = shiftTrack(p.words, p.duration, delta);
              if (words) apply(words);
            }}
          >
            {delta < 0 ? "Earlier" : "Later"}
          </button>
        ))}
      </div>
    </>
  );
}

function Timeline({
  p,
  t,
  assets,
  go,
  move,
  editable,
  range,
  pick,
}: {
  range: number[];
  pick: (i?: number, extend?: boolean) => void;
  p: Plan;
  t: number;
  assets: Assets;
  go: (x: number) => void;
  move: (from: number, to: number) => void;
  editable: boolean;
}) {
  const [zoom, setZoom] = useState(1);
  const [dragShot, setDragShot] = useState<number>();
  const [dropShot, setDropShot] = useState<number>();
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const x = (t / p.duration) * el.scrollWidth;
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 8)
      el.scrollLeft = Math.max(0, x - el.clientWidth / 2);
  }, [zoom, t, p.duration]);
  const pos = (n: number) => (n / p.duration) * 100 + "%";
  const wordline = useMemo(
    () =>
      p.words.length > 0 && (
        <div className="wordline">
          {p.words.map((w, i) => (
            <span
              key={i}
              style={{ left: pos(w.start), width: pos(w.end - w.start) }}
            >
              {w.text}
            </span>
          ))}
        </div>
      ),
    [p.words, p.duration],
  );
  const selected = current(p, t);
  const marked = useMemo(() => new Set(range), [range]);
  const waveform = useMemo(
    () =>
      Array.from({ length: 360 }, (_, i) => {
        const a =
          p.music.energy[
            Math.floor(
              (((i / 360) * p.duration) / p.music.duration) *
                p.music.energy.length,
            )
          ] || 0;
        const h = 2 + 26 * a;
        return "M" + 2 * i + " " + (30 - h) + "v" + 2 * h;
      }).join(" "),
    [p.music, p.duration],
  );
  return (
    <section className="timeline" aria-label="Timeline">
      <div className="row tlhead">
        <h2>
          <PanelTop />
          Timeline
        </h2>
        <small className="shotTotal">{p.shots.length} shots</small>
        <button
          className="tiny rangePick"
          disabled={!editable}
          title={
            range.length
              ? "Clear selection (Esc)"
              : "Select a range from the current shot, or Shift-click another shot"
          }
          aria-pressed={!!range.length}
          onClick={() => pick()}
        >
          {range.length ? (
            <>
              {range.length === 1 ? "Pick end" : rangeLabel(range)} <X />
            </>
          ) : (
            <>Select range</>
          )}
        </button>
        <span className="spacer" />
        <select
          className="timelineZoom"
          aria-label="Timeline zoom"
          value={zoom}
          onChange={(e) => setZoom(+e.target.value)}
        >
          <option value={1}>Fit</option>
          <option value={2}>2×</option>
          <option value={4}>4×</option>
        </select>
        <span className="beat">
          <AudioLines />
          {p.music.bpm} BPM
        </span>
        <small>{time(p.duration)}</small>
      </div>
      <div className="tracks">
        <aside>
          <Clock3 />
          <Video />
          <Music2 />
          {p.words.length > 0 && <Captions />}
        </aside>
        <div className="railScroll" ref={scroll}>
          <div
            className="rails"
            style={{ width: `${zoom * 100}%` }}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              go(((e.clientX - r.left) / r.width) * p.duration);
            }}
          >
            <div className="ruler">
              {Array.from(
                {
                  length: Math.ceil(
                    p.duration / Math.max(1, Math.ceil(p.duration / 10)),
                  ),
                },
                (_, i) => i * Math.max(1, Math.ceil(p.duration / 10)),
              ).map((x) => (
                <span key={x} style={{ left: pos(x) }}>
                  {time(x)}
                </span>
              ))}
            </div>
            <div className="strip">
              {p.shots.map((s, i) => (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (editable) pick(i, e.shiftKey);
                    go(shotEntry(p, s));
                  }}
                  aria-label={"Shot " + pad(i + 1)}
                  aria-pressed={marked.has(i)}
                  aria-current={selected === s ? "true" : undefined}
                  onKeyDown={(e) => {
                    if (
                      editable &&
                      e.shiftKey &&
                      (e.key === "Enter" || e.key === " ")
                    ) {
                      e.preventDefault();
                      e.stopPropagation();
                      pick(i, true);
                      go(shotEntry(p, s));
                    }
                  }}
                  title={s.role + " · " + s.reason}
                  key={s.id}
                  draggable={editable && !s.locked}
                  onDragStart={(e) => {
                    if (!editable || s.locked) {
                      e.preventDefault();
                      return;
                    }
                    e.stopPropagation();
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData(
                      "application/x-cadence-shot",
                      String(i),
                    );
                    setDragShot(i);
                  }}
                  onDragOver={(e) => {
                    if (dragShot === undefined) return;
                    e.stopPropagation();
                    e.preventDefault();
                    const allowed = canMove(p, dragShot, i);
                    e.dataTransfer.dropEffect = allowed ? "move" : "none";
                    setDropShot(allowed ? i : undefined);
                  }}
                  onDragLeave={() => setDropShot(undefined)}
                  onDragEnd={() => {
                    setDragShot(undefined);
                    setDropShot(undefined);
                  }}
                  onDrop={(e) => {
                    if (dragShot === undefined) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (canMove(p, dragShot, i)) move(dragShot, i);
                    setDragShot(undefined);
                    setDropShot(undefined);
                  }}
                  style={{
                    width: pos(s.end - s.start),
                    backgroundImage: "url(" + assets[s.clipId].thumb + ")",
                  }}
                  className={
                    (selected === s ? "chosen" : "") +
                    (dragShot === i ? " dragSource" : "") +
                    (dropShot === i ? " dropTarget" : "")
                  }
                >
                  <b>{s.locked ? <LockKeyhole /> : pad(i + 1)}</b>
                  {s.framing?.end && (
                    <span
                      className="motionTag"
                      title="Camera motion"
                      aria-hidden="true"
                    />
                  )}
                  {s.mask?.enabled && (
                    <span
                      className="maskTag"
                      title="Subject mask active"
                      aria-hidden="true"
                    >
                      <ScanLine />
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="wave">
              <svg preserveAspectRatio="none" viewBox="0 0 720 60">
                <path d={waveform} />
              </svg>
              {p.music.sections
                .filter((z) => z.start < p.duration)
                .map((z, i, list) => (
                  <span
                    key={z.start}
                    style={{
                      left: pos(z.start),
                      width: pos((list[i + 1]?.start ?? p.duration) - z.start),
                    }}
                  >
                    {z.name}
                  </span>
                ))}
            </div>
            {wordline}
            {p.music.beats
              .filter((b) => b < p.duration)
              .map((b) => (
                <i
                  key={b}
                  style={{ left: pos(b) }}
                  className={p.music.downbeats.includes(b) ? "down" : ""}
                />
              ))}
            <div className="head" style={{ left: pos(t) }} />
          </div>
        </div>
      </div>
      <input
        aria-label="Seek film"
        className="scrubber"
        type="range"
        min={0}
        step={0.02}
        max={p.duration}
        value={t}
        onChange={(e) => go(+e.target.value)}
      />
    </section>
  );
}
function App() {
  const [p, set] = useState<Plan>(),
    [past, history] = useState<Plan[]>([]),
    [future, redo] = useState<Plan[]>([]);
  const [panel, tab] = useState<(typeof panels)[number]>("Director"),
    [t, tick] = useState(0),
    [raw, before] = useState(false),
    [busy, wait] = useState(""),
    [msg, note] = useState(""),
    [running, run] = useState(false),
    [modal, open] = useState(""),
    [feedback, answer] = useState(""),
    [files, add] = useState<File[]>([]),
    [song, track] = useState<File>(),
    [ref, reference] = useState<File>(),
    [style, choose] = useState("Cinematic"),
    [length, limit] = useState(30),
    [from, source] = useState("en"),
    [to, target] = useState("it"),
    [recording, record] = useState<AudioBuffer>(),
    [recName, rname] = useState(""),
    [cover, select] = useState(0),
    [rendering, render] = useState(false),
    [drag, dragging] = useState(false),
    [detail, inspect] = useState<Clip>(),
    [download, ready] = useState<{ file: Blob; name: string }>();
  const [compare, setCompare] = useState(0);
  const [gradeMode, grading] = useState(false);
  const [copied, setCopied] = useState<ShotAttributes>();
  const [bounds, mark] = useState<[number, number]>();
  const range = useMemo(
    () =>
      bounds
        ? Array.from(
            { length: Math.abs(bounds[1] - bounds[0]) + 1 },
            (_, i) => Math.min(...bounds) + i,
          )
        : [],
    [bounds],
  );
  const [review, setReview] = useState<{ index: number; returnTo: number }>();
  const [loopShot, setLoopShot] = useState(false);
  const playGate = useRef<Promise<void> | undefined>(undefined);
  const editGroup = useRef<{ key: string; at: number } | undefined>(undefined);
  const [dismissed, dismiss] = useState(false);
  const [issues, setIssues] = useState(new Map<File, string>());
  const [importing, setImporting] = useState(false);
  const importController = useRef<AbortController>(null);
  const [draft, offer] = useState<string | null>(null),
    [saving, autosave] = useState(false),
    [filter, search] = useState(""),
    [highest, sort] = useState(false),
    [progress, stage] = useState("");
  useEffect(() => {
    if (!p || !saving) return;
    try {
      localStorage.setItem(backupKey(p), JSON.stringify(p));
    } catch {
      autosave(false);
      notify("Storage unavailable. Save your edit plan from the title menu.");
    }
  }, [p, saving]);
  const [snap, snapping] = useState(true);
  const [ordered, order] = useState(false);
  const preciseAvailable =
    typeof VideoEncoder !== "undefined" && typeof AudioEncoder !== "undefined";
  const [precise, quality] = useState(preciseAvailable);
  const previousFocus = useRef<HTMLElement | null>(null);
  const assets = useRef<Assets>({}),
    music = useRef<AudioBuffer>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    controller = useRef<AbortController>(null),
    timer = useRef<number>(0),
    mode = useRef(false);
  const detect = detector((id) => assets.current[id].url);
  const s = p && current(p, t),
    clip = p?.clips.find((c) => c.id === s?.clipId),
    index = p && s ? p.shots.indexOf(s) : 0;
  const split = p && s ? splitPoint(p, s, t, snap) : undefined;
  function pick(i?: number, extend = false) {
    if (i === undefined) mark(bounds ? undefined : [index, index]);
    else if (extend || range.length === 1) mark([bounds?.[0] ?? index, i]);
    else mark(undefined);
  }
  function applyRange(field: "tone" | "framing" | "locked") {
    if (!p || range.length < 2) return;
    const locked = range.some((i) => p.shots[i].locked);
    if (field !== "locked" && (locked || !copied)) return;
    const patch =
      field === "locked"
        ? { locked: !range.every((i) => p.shots[i].locked) }
        : { [field]: copied?.[field] };
    commit(
      {
        ...p,
        shots: p.shots.map((q, i) =>
          range.includes(i) ? { ...q, ...patch } : q,
        ),
      },
      rangeLabel(range) +
        " · " +
        (field === "locked"
          ? "Updated locks"
          : field === "tone"
            ? "Pasted color"
            : "Pasted framing"),
    );
  }
  function divide() {
    if (!p || !s || split === undefined) return;
    safe(() => {
      commit(
        splitShot(p, s, t, snap),
        "Split at " +
          stamp(split) +
          " · choose a clip to replace the second half",
      );
      tick(split);
    });
  }
  function notify(x: string) {
    note(x);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => note(""), 5500);
  }
  function fail(e: unknown) {
    notify(e instanceof Error ? e.message : String(e));
  }
  function stop() {
    controller.current?.abort();
    setReview(undefined);
    mode.current = false;
    run(false);
  }
  function jump(x: number) {
    stop();
    tick(Math.max(0, Math.min(x, p?.duration ?? 0)));
  }
  function commit(next: Plan, info = "", group?: string) {
    if (next === p) return;
    if (
      next.shots.reduce(
        (sum, shot) => sum + (shot.mask?.frames.length ?? 0),
        0,
      ) > 480
    ) {
      notify("Mask data limit reached. Remove an unused mask first.");
      return;
    }
    const now = performance.now();
    const merge =
      group &&
      editGroup.current?.key === group &&
      now - editGroup.current.at < 750;
    editGroup.current = group ? { key: group, at: now } : undefined;
    if (p) {
      answer("");
      ready(undefined);
    }
    if (p) {
      if (!merge) history([...past.slice(-59), p]);
      redo([]);
    }
    stop();
    mark(undefined);
    set(next);
    tick((old) => Math.min(old, next.duration - 0.001));
    if (info) notify(info);
  }
  function patch(d: Partial<Plan>, group?: string) {
    if (p) commit({ ...p, ...d }, "", group);
  }
  function recipe(d: Partial<Style>) {
    if (p)
      patch(
        { style: { ...p.style, ...d } },
        "style-" + Object.keys(d).join(","),
      );
  }
  function reorderShot(from: number, to: number) {
    if (!p) return;
    safe(() => {
      const next = moveShot(p, from, to);
      commit(next, "Moved shot " + pad(from + 1) + " → " + pad(to + 1));
      tick(next.shots[to].start + 0.001);
    });
  }
  function deleteShot() {
    if (!p || !s) return;
    safe(() => {
      const next = rippleDelete(p, index);
      commit(next, "Ripple deleted shot " + pad(index + 1));
      tick(next.shots[Math.min(index, next.shots.length - 1)].start + 0.001);
    });
  }
  function copyShot() {
    if (!p || !s) return;
    safe(() => {
      const next = duplicateShot(p, index);
      commit(next, "Duplicated shot " + pad(index + 1));
      tick(next.shots[index + 1].start + 0.001);
    });
  }
  function adjustShot(value: ShotAttributes, label: string, group?: string) {
    if (!p || !s) return;
    safe(() =>
      commit(
        editShot(p, index, value),
        group ? "" : label,
        group ? s.id + "-" + group : undefined,
      ),
    );
  }
  function revert(back = true) {
    const list = back ? past : future,
      n = list.at(-1);
    if (!p || !n) return;
    editGroup.current = undefined;
    stop();
    if (back) {
      redo([...future, p]);
      history(past.slice(0, -1));
    } else {
      history([...past, p]);
      redo(future.slice(0, -1));
    }
    ready(undefined);
    mark(undefined);
    set(n);
    tick(Math.min(t, n.duration - 0.001));
    answer("");
  }
  function safe(f: () => void) {
    try {
      f();
    } catch (e) {
      fail(e);
    }
  }
  async function job(label: string, f: () => Promise<void>) {
    stop();
    wait(label);
    try {
      await playGate.current;
      await f();
    } catch (e) {
      fail(e);
    } finally {
      wait("");
    }
  }
  async function readStyle(f: File, signal?: AbortSignal) {
    const url = URL.createObjectURL(f);
    try {
      if (mediaKind(f) === "image") {
        const im = new Image();
        im.src = url;
        await im.decode();
        signal?.throwIfAborted();
        return await analyzeReference(im);
      }
      const v = await video(url, signal);
      try {
        return await analyzeReference(v, signal);
      } finally {
        v.removeAttribute("src");
        v.load();
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function colorFromPhoto(file: File) {
    if (!p || busy || rendering || modal) return;
    void job("Matching film color…", async () => {
      if (
        !file.size ||
        file.size > 25_000_000 ||
        mediaKind(file) !== "image" ||
        file.type === "image/svg+xml"
      )
        throw Error("Choose a PNG, JPEG, AVIF or WebP under 25 MB.");
      const ref = await readStyle(file).catch(() => {
        throw Error("Could not read that photo. Try a PNG or JPEG.");
      });
      const photo = { colors: ref.palette, mix: p.style.photo?.mix || 80 };
      commit(
        { ...p, style: { ...p.style, photo } },
        "Photo color applied to all " +
          p.shots.length +
          " shots · Undo available",
      );
      before(false);
      grading(false);
      tab("Style");
    });
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (
        !p ||
        modal ||
        busy ||
        rendering ||
        e.defaultPrevented ||
        (e.target instanceof Element &&
          e.target.closest(
            "input:not([type=range]), textarea, [contenteditable=true]",
          ))
      )
        return;
      const file = Array.from(e.clipboardData?.files ?? []).find(
        (f) => mediaKind(f) === "image",
      );
      if (!file) return;
      e.preventDefault();
      colorFromPhoto(file);
    }
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  });
  async function build(demo = false) {
    if (importController.current) return;
    if (!demo && (!song || !files.length || files.length > maxClips)) {
      notify("Choose 1–" + maxClips + " clips and one soundtrack.");
      return;
    }
    if (!demo && (song!.size > maxAudioBytes || !song!.size)) {
      notify("Choose a non-empty song smaller than 100 MB.");
      return;
    }
    const ac = audio();
    const ctl = new AbortController();
    importController.current = ctl;
    note("");
    setImporting(true);
    if (!demo) setIssues(new Map());
    const sources = demo
      ? Array.from({ length: 6 }, (_, i) => ({
          name: pad(i + 1) + ".webm",
          url: "/demo/" + pad(i + 1) + ".webm",
        }))
      : files.map((f) => ({ name: f.name, url: URL.createObjectURL(f) }));
    const media: Assets = {};
    await job("Listening to the soundtrack", async () => {
      try {
        let buf: AudioBuffer;
        try {
          const bytes = demo
            ? await (
                await fetch("/demo/Dawn.wav", { signal: ctl.signal })
              ).arrayBuffer()
            : await song!.arrayBuffer();
          ctl.signal.throwIfAborted();
          buf = await ac.decodeAudioData(bytes);
        } catch (e) {
          ctl.signal.throwIfAborted();
          throw Error(
            "Can't decode " +
              (demo ? "the demo soundtrack" : song!.name) +
              ". Try WAV or MP3.",
          );
        }
        ctl.signal.throwIfAborted();
        if (buf.duration < 3)
          throw Error("Choose music at least 3 seconds long.");
        const sequence = !demo && ordered;
        const span = Math.min(sequence ? 180 : 40, buf.duration);
        const windowBuf = ac.createBuffer(
          Math.min(buf.numberOfChannels, 2),
          Math.floor(span * buf.sampleRate),
          buf.sampleRate,
        );
        windowBuf.copyToChannel(
          buf.getChannelData(0).subarray(0, windowBuf.length),
          0,
        );
        if (windowBuf.numberOfChannels > 1)
          windowBuf.copyToChannel(
            buf.getChannelData(1).subarray(0, windowBuf.length),
            1,
          );
        // Probe once, serially. Reuse opened elements for sampling and playback.
        // Report the entire bad batch before starting expensive vision inference.
        const failed = new Map<File, string>();
        for (const [i, item] of sources.entries()) {
          ctl.signal.throwIfAborted();
          wait("Checking clips · " + (i + 1) + " / " + sources.length);
          try {
            const v = await video(item.url, ctl.signal);
            media["v" + i] = { video: v, thumb: "", url: item.url };
          } catch (e) {
            ctl.signal.throwIfAborted();
            if (demo)
              throw Error("Couldn't read " + item.name + ". Retry the demo.");
            failed.set(
              files[i],
              e instanceof Error ? e.message : "Try H.264 MP4 or WebM.",
            );
          }
        }
        ctl.signal.throwIfAborted();
        if (failed.size) {
          setIssues(failed);
          throw Error("Review flagged clips before importing.");
        }
        const data = analyzeMusic(windowBuf, demo ? "Dawn.wav" : song!.name);
        const clips: Clip[] = [];
        for (const [i, item] of sources.entries()) {
          wait("Finding strong moments · " + (i + 1) + " / " + sources.length);
          ctl.signal.throwIfAborted();
          const id = "v" + i;
          try {
            const v = media[id].video;
            const c = await analyzeClip(v, id, item.name, ctl.signal);
            const best = c.moments.reduce((a, b) =>
              a.score > b.score ? a : b,
            );
            await seek(v, best.time, ctl.signal);
            ctl.signal.throwIfAborted();
            media[id].thumb = thumb(v);
            clips.push(c);
          } catch (e) {
            ctl.signal.throwIfAborted();
            const message =
              e instanceof Error ? e.message : "Try H.264 MP4 or WebM.";
            if (!demo) setIssues(new Map([[files[i], message]]));
            throw Error(
              demo
                ? "Couldn't read " + item.name + ". " + message
                : "Review flagged clips before importing.",
            );
          }
        }
        wait("Directing the first cut");
        const look =
          !demo && !sequence && ref
            ? await readStyle(ref, ctl.signal)
            : preset(demo ? "Cinematic" : style);
        ctl.signal.throwIfAborted();
        let plan = direct(
          clips,
          data,
          look,
          Math.min(demo ? 24 : length, buf.duration),
        );

        if (sequence) plan = assemble(plan);
        release(assets.current);
        assets.current = media;
        music.current = windowBuf;
        autosave(false);
        offer(readBackup(plan));
        dismiss(false);
        search("");
        sort(false);
        mark(undefined);
        set(plan);
        history([]);
        editGroup.current = undefined;
        setCopied(undefined);
        setCompare(0);
        grading(false);
        setLoopShot(false);
        redo([]);
        open("");
        tab("Director");
        tick(0);
        before(false);
        record(undefined);
        rname("");
        answer("");
        ready(undefined);
        add([]);
        setIssues(new Map());
        track(undefined);
        reference(undefined);
        select(0);
        notify(
          (sequence ? "Sequence" : "First cut") +
            " ready · " +
            plan.shots.length +
            " shots",
        );
      } catch (e) {
        release(media);
        sources.forEach((a) => URL.revokeObjectURL(a.url));
        if (ctl.signal.aborted)
          notify("Import cancelled. Your previous project is unchanged.");
        else throw e;
      } finally {
        importController.current = null;
        setImporting(false);
      }
    });
  }
  function cancelImport() {
    importController.current?.abort();
    wait("Stopping import…");
  }
  function collect(list: File[]) {
    safe(() => {
      const batch = collectMedia(files, list);
      if (batch.song) track(batch.song);
      if (batch.image) reference(batch.image);
      add(batch.files);
      notify(batch.message);
    });
    open("New project");
  }
  useEffect(() => {
    if (!p || !s || !canvas.current || running || rendering || mode.current)
      return;
    let valid = true;
    const scrub = new AbortController();
    const c = canvas.current,
      v = assets.current[s.clipId].video;
    Promise.resolve(playGate.current)
      .then(async () => {
        if (!valid || mode.current) return;
        const comparing = !raw && panel === "Style" && gradeMode && compare;
        const prior =
          raw || comparing
            ? undefined
            : await transitionFrame(p, assets.current, s, t, scrub.signal);
        if (!valid || mode.current) return;
        await seek(v, s.offset + t - s.start, scrub.signal);
        if (!valid || mode.current) return;
        paint(
          c,
          comparing ? { ...p, words: [], showTitle: false } : p,
          v,
          t,
          s,
          raw,
          "",
          prior,
        );
        if (comparing) {
          const original = document.createElement("canvas");
          paint(original, p, v, t, s, true);
          const g = c.getContext("2d")!,
            x = Math.round((c.width * compare) / 100);
          g.save();
          g.drawImage(original, 0, 0, x, c.height, 0, 0, x, c.height);
          g.fillStyle = "#ffd362";
          g.fillRect(x, 0, 2, c.height);
          g.restore();
        }
      })
      .catch((e) => {
        if (valid) fail(e);
      });
    return () => {
      valid = false;
      scrub.abort();
    };
  }, [p, t, running, rendering, raw, s, compare, gradeMode, panel]);
  async function perform(recordFilm = false, all = false, cut?: number) {
    if (!p || !canvas.current || !music.current) return;
    if (mode.current) {
      stop();
      return;
    }
    const span = cut === undefined ? undefined : cutWindow(p, cut);
    if (span) setReview({ index, returnTo: t });
    audio();
    before(false);
    const previous = playGate.current;
    let done!: () => void;
    const gate = new Promise<void>((resolve) => {
      done = resolve;
    });
    playGate.current = gate;
    const ctl = new AbortController();
    controller.current = ctl;
    mode.current = true;
    if (recordFilm) {
      open("");
      render(true);
      ready(undefined);
    } else run(true);
    try {
      await previous;
      if (ctl.signal.aborted) return;
      wait(
        "Mixing audio" + (p.voice && !recording ? " · local voice 21 MB" : ""),
      );
      const sound = await mix(p, music.current, recording);
      if (ctl.signal.aborted) return;
      wait("");
      if (span) {
        await play(
          canvas.current!,
          p,
          assets.current,
          sound.mix,
          span.start,
          false,
          ctl.signal,
          tick,
          span.end,
        );
        if (!ctl.signal.aborted) tick(t);
        return;
      }
      if (!recordFilm && loopShot && s) {
        while (!ctl.signal.aborted) {
          await play(
            canvas.current!,
            p,
            assets.current,
            sound.mix,
            s.start,
            false,
            ctl.signal,
            tick,
            s.end,
          );
        }
        return;
      }
      const outputs: Record<string, Uint8Array> = {};
      for (const format of all ? formats : [p.format]) {
        stage(format);
        if (ctl.signal.aborted) return;
        const from = recordFilm || t >= p.duration - 0.06 ? 0 : t;
        const result: Blob | undefined =
          recordFilm && precise
            ? await (
                await import("./encode")
              ).encode(
                canvas.current!,
                { ...p, format },
                assets.current,
                sound.mix,
                ctl.signal,
                tick,
              )
            : await play(
                canvas.current!,
                { ...p, format },
                assets.current,
                sound.mix,
                from,
                recordFilm,
                ctl.signal,
                (x) => {
                  tick(x);
                },
              );
        if (ctl.signal.aborted) return;
        if (result) {
          const name =
            "Cadence-" +
            format.replace(":", "x") +
            (result.type.includes("mp4") ? ".mp4" : ".webm");
          if (all) outputs[name] = new Uint8Array(await result.arrayBuffer());
          else {
            ready({ name, file: result });
            save(result, name);
          }
        }
      }
      if (all) {
        const file = new Blob([new Uint8Array(zipSync(outputs, { level: 0 }))]);
        ready({ name: "Cadence-formats.zip", file });
        save(file, "Cadence-formats.zip");
      }
      tick(0);
      if (recordFilm) notify("Render complete. Your film is ready.");
    } catch (e) {
      if (!ctl.signal.aborted) fail(e);
    } finally {
      done();
      if (playGate.current === gate) playGate.current = undefined;
      if (controller.current !== ctl) return;
      mode.current = false;
      setReview(undefined);
      run(false);
      render(false);
      wait("");
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        busy ||
        modal ||
        rendering ||
        !p ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === "Escape" && review) {
        jump(review.returnTo);
        return;
      }
      if (e.key === "Escape" && bounds) {
        mark(undefined);
        return;
      }
      if (e.target instanceof HTMLButtonElement && e.code === "Space") return;
      if (
        e.code === "KeyS" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.repeat &&
        !running
      )
        divide();
      if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !running) {
        if (e.key === "Delete" && !rippleReason(p, index)) {
          e.preventDefault();
          deleteShot();
        }
        if (e.code === "KeyD" && !duplicateReason(p, index)) {
          e.preventDefault();
          copyShot();
        }
        if (e.code === "KeyL" && s) {
          e.preventDefault();
          commit(
            {
              ...p,
              shots: p.shots.map((q) =>
                q === s ? { ...q, locked: !q.locked } : q,
              ),
            },
            s.locked ? "Unlocked shot" : "Locked shot",
          );
        }
        if (e.key === "[" && canMove(p, index, index - 1)) {
          e.preventDefault();
          reorderShot(index, index - 1);
        }
        if (e.key === "]" && canMove(p, index, index + 1)) {
          e.preventDefault();
          reorderShot(index, index + 1);
        }
      }
      if (e.code === "Space") {
        e.preventDefault();
        void perform();
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        jump(
          t + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 0.25 : 1 / 24),
        );
      }
      if ((e.key === "Home" || e.key === "End") && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        jump(e.key === "Home" ? 0 : p.duration - 0.001);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        revert(!e.shiftKey);
      }
    }
    function hide() {
      if (document.hidden && mode.current) {
        stop();
        notify("Playback stopped. Keep this tab visible while exporting.");
      }
    }
    document.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", hide);
    };
  });
  function send(q: string) {
    if (!p || !s) return;
    try {
      const [next, result] = command(p, q, s);
      if (JSON.stringify(next) === JSON.stringify(p))
        throw Error("That change is already applied.");
      commit(next);
      answer(result);
    } catch (e) {
      answer(e instanceof Error ? e.message : String(e));
    }
  }
  function recover() {
    if (!p || !draft) return;
    void job("Restoring draft", async () => {
      const { restore } = await import("./restore");
      const saved = await restore(new File([draft], "draft.json"), p);
      commit(saved, "Draft restored. Reattach recorded narration if used.");
      offer(null);
      autosave(true);
      open("");
    });
  }
  function clearDraft() {
    if (!p) return;
    safe(() => {
      localStorage.removeItem(backupKey(p));
      offer(null);
      autosave(false);
      notify("Local draft removed.");
    });
  }
  function dialog(title: string) {
    stop();
    open(title);
  }
  async function pack() {
    if (!p) return;
    await job("Preparing editor tracks", async () => {
      const sounds = await mix(p, music.current!, recording, true),
        extras: Record<string, Uint8Array> = {};
      for (const [name, b] of Object.entries(sounds))
        if (b) extras[name + ".wav"] = wav(b);
      save(await editorPackage(p, extras), "Cadence-Link.zip");
    });
  }
  const titles = p
    ? [
        p.title,
        p.title + " • A short film",
        p.clips
          .flatMap((c) => c.tags)
          .filter((a) => !a.includes("%"))[0]
          ?.split(",")[0]
          ?.toUpperCase() +
          " / " +
          p.title,
      ]
    : [];
  async function makeCover() {
    if (!p || !s) return;
    await job("Preparing cover", async () => {
      const v = assets.current[s.clipId].video;
      await seek(v, s.offset + t - s.start);
      const c = document.createElement("canvas");
      paint(c, p, v, t, s, false, titles[cover]);
      c.toBlob((b) => b && save(b, "Cadence-cover.jpg"), "image/jpeg", 0.95);
    });
  }
  const looks = (p0?: Plan) => (
    <div className="looks">
      {styles.map((v, i) => (
        <button
          key={v}
          aria-pressed={(p0 ? p0.style.preset : style) === v}
          onClick={() =>
            p0
              ? safe(() => commit(recut(p0, preset(v)), v + " cut applied"))
              : choose(v)
          }
        >
          <img alt="" src={"/demo/" + [1, 4, 3, 2][i] + ".jpg"} />
          <span>{v}</span>
          {(p0 ? p0.style.preset : style) === v && <Check />}
        </button>
      ))}
    </div>
  );
  const langs = [
    ["en", "English"],
    ["it", "Italian"],
    ["ro", "Romanian"],
  ];
  return (
    <div
      className={p ? "app" : "app landing"}
      onDragOver={(e) => {
        e.preventDefault();
        if (
          !busy &&
          !rendering &&
          Array.from(e.dataTransfer.types).includes("Files")
        )
          dragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) dragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragging(false);
        if (!busy && !rendering && e.dataTransfer.files.length) {
          stop();
          const list = [...e.dataTransfer.files];
          if (
            p &&
            !modal &&
            list.length === 1 &&
            mediaKind(list[0]) === "image"
          )
            colorFromPhoto(list[0]);
          else collect(list);
        }
      }}
    >
      <header>
        <Brand />
        {p ? (
          <>
            <span className="vline" />
            <button
              className="project"
              onClick={() => dialog("Project settings")}
            >
              {p.title || "Untitled"}
              <ChevronDown />
            </button>
            <div className="spacer" />
            <Icon name="Undo" disabled={!past.length} go={() => revert()}>
              <Undo2 />
            </Icon>
            <Icon
              name="Redo"
              disabled={!future.length}
              go={() => revert(false)}
            >
              <Redo2 />
            </Icon>
            <button
              className="btn quiet link"
              onClick={() => dialog("Cadence Link")}
            >
              <Link2 />
              Cadence Link
            </button>
            <button
              className="btn primary"
              onClick={() => dialog("Export film")}
            >
              <ArrowUpRight />
              Export
            </button>
          </>
        ) : (
          <>
            <span className="spacer" />
            <span className="local">
              <ShieldCheck />
              On-device processing
            </span>
          </>
        )}
      </header>
      {!p ? (
        <main className="front">
          <section className="intro">
            <div className="eyebrow">
              <span /> AI VIDEO EDITOR
            </div>
            <h2>
              Cut to
              <br />
              the <em>beat.</em>
            </h2>
            <p>
              Drop in your clips and a song. Get a first cut that follows the
              music, with every shot yours to change.
            </p>
            <div className="buttons">
              <button
                className="btn primary"
                onClick={() => open("New project")}
              >
                <Plus />
                New project
              </button>
              <button className="btn" onClick={() => build(true)}>
                <Play fill="currentColor" />
                Try the demo
              </button>
            </div>
            <small>
              <HardDrive />
              Your media stays in this browser.
            </small>
          </section>
          <section className="showcase" aria-label="Demo film">
            <button
              className="poster"
              onClick={() => open("Chasing Light · Preview")}
            >
              <img
                src="/demo/poster.jpg"
                alt="Golden hot air balloons over a mountain range at sunrise"
              />
              <span className="counter">01 / 06</span>
              <span className="posterplay">
                <Play fill="currentColor" />
              </span>
              <span className="posterlabel">
                Chasing Light <small>00:24</small>
              </span>
            </button>
            <div className="mini">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <img key={i} alt="" src={"/demo/" + i + ".jpg"} />
              ))}
            </div>
            <div className="miniwave">
              {Array.from({ length: 155 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    height:
                      12 +
                      Math.abs(Math.sin(i * 0.22) * Math.cos(i * 0.9)) * 83 +
                      "%",
                  }}
                />
              ))}
            </div>
            <span className="needle" />
          </section>
        </main>
      ) : (
        s &&
        clip && (
          <>
            {draft && !dismissed && (
              <div className="resume">
                <span>Saved edit found for these sources</span>
                <button className="tiny on" onClick={recover}>
                  Restore draft
                </button>
                <button className="tiny" onClick={() => dismiss(true)}>
                  Later
                </button>
              </div>
            )}
            <main className="workspace">
              <section className="bin">
                <div className="row">
                  <h2>
                    Media <small>{p.clips.length}</small>
                  </h2>
                  <span className="spacer" />
                  <Icon name="New project" go={() => dialog("New project")}>
                    <Plus />
                  </Icon>
                </div>
                <div className="libraryTools">
                  <input
                    type="search"
                    aria-label="Search footage"
                    placeholder="Find clips or tags"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                  <button
                    className="tiny"
                    aria-pressed={highest}
                    onClick={() => sort(!highest)}
                  >
                    Score ↓
                  </button>
                </div>
                {filter &&
                  !p.clips.some((c) =>
                    [c.name, ...c.tags]
                      .join(" ")
                      .toLowerCase()
                      .includes(filter.trim().toLowerCase()),
                  ) && (
                    <button className="tiny" onClick={() => search("")}>
                      No results · Clear
                    </button>
                  )}
                <div className="grid">
                  {p.clips
                    .filter((c) =>
                      [c.name, ...c.tags]
                        .join(" ")
                        .toLowerCase()
                        .includes(filter.trim().toLowerCase()),
                    )
                    .sort((a, b) => (highest ? b.score - a.score : 0))
                    .map((c) => (
                      <button
                        key={c.id}
                        title={c.name + " · " + c.tags.join(" · ")}
                        onClick={() => {
                          inspect(c);
                          dialog("Clip details");
                        }}
                        className={"asset " + (clip === c ? "active" : "")}
                      >
                        <div>
                          <img src={assets.current[c.id].thumb} alt="" />
                          <span>{time(c.duration)}</span>
                          <b>{Math.round(c.score)}</b>
                        </div>
                        <small>{c.name}</small>
                      </button>
                    ))}
                </div>
                <h3>Soundtrack</h3>
                <button className="song" onClick={() => tab("Sound")}>
                  <Music2 />
                  <span>
                    {p.music.name}
                    <small>
                      {p.music.bpm} BPM · {time(p.music.duration)}
                    </small>
                  </span>
                </button>
                <div className="foot">
                  <ShieldCheck />
                  {saving ? "Plan saved locally" : "On this device"}
                </div>
              </section>
              <section
                className={
                  "viewer " +
                  (p.format === "9:16"
                    ? "portrait"
                    : p.format === "1:1"
                      ? "equal"
                      : "wide")
                }
              >
                <div className="row viewerbar">
                  <span className="dot" />
                  <span className="viewerlabel">
                    {raw ? "Original" : s.role} · {pad(index + 1)}
                  </span>
                  <span className="spacer" />
                  <select
                    aria-label="Frame format"
                    value={p.format}
                    onChange={(e) =>
                      patch({ format: e.target.value as Plan["format"] })
                    }
                  >
                    {formats.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                  <Icon
                    name="Full screen"
                    go={() => canvas.current?.requestFullscreen?.().catch(fail)}
                  >
                    <Maximize2 />
                  </Icon>
                </div>
                <div className="screen">
                  <canvas
                    width="1280"
                    height="720"
                    ref={canvas}
                    aria-label="Film preview"
                    onClick={() => perform()}
                  />
                </div>
                <div className="transport">
                  <span>
                    {stamp(t)} <small>/ {time(p.duration)}</small>
                  </span>
                  <div className="row">
                    <Icon
                      name="Previous shot"
                      go={() =>
                        jump(p.shots[Math.max(0, index - 1)].start + 0.001)
                      }
                    >
                      <SkipBack />
                    </Icon>
                    <button
                      className="play"
                      aria-label={running ? "Pause" : "Play"}
                      onClick={() => perform()}
                    >
                      {running ? (
                        <Pause fill="currentColor" />
                      ) : (
                        <Play fill="currentColor" />
                      )}
                    </button>
                    <Icon
                      name="Next shot"
                      go={() =>
                        jump(
                          p.shots[Math.min(p.shots.length - 1, index + 1)]
                            .start + 0.001,
                        )
                      }
                    >
                      <SkipForward />
                    </Icon>
                  </div>
                  <div className="row">
                    <button
                      className={"icon loopShot" + (loopShot ? " active" : "")}
                      aria-label="Loop selected shot"
                      aria-pressed={loopShot}
                      title={
                        loopShot
                          ? "Loop selected shot on"
                          : "Loop selected shot"
                      }
                      onClick={() => {
                        stop();
                        setLoopShot((x) => !x);
                      }}
                    >
                      <Repeat />
                    </button>
                    <Icon name="Mix sound" go={() => tab("Sound")}>
                      <Volume2 />
                    </Icon>
                  </div>
                </div>
              </section>
              <section className="side">
                <nav>
                  {panels.map((v, i) => {
                    const I = icons[i];
                    return (
                      <button
                        key={v}
                        aria-pressed={panel === v}
                        onClick={() => {
                          tab(v);
                          before(false);
                        }}
                      >
                        <I />
                        {v}
                      </button>
                    );
                  })}
                </nav>
                <div className="inspector" key={panel}>
                  {panel === "Director" && (
                    <>
                      <div className="row">
                        <h2>Director</h2>
                        <span className="spacer" />
                        <small>{p.style.preset}</small>
                      </div>
                      {looks(p)}
                      {p.ordered && (
                        <small>
                          Ordered sequence · presets change the look only.
                        </small>
                      )}
                      <div className="row split">
                        <h3>
                          Shot {pad(index + 1)} · {s.role}
                        </h3>
                        <span className="spacer" />
                        <button
                          className={"tiny " + (s.locked ? "on" : "")}
                          onClick={() =>
                            patch({
                              shots: p.shots.map((q) =>
                                q === s ? { ...q, locked: !q.locked } : q,
                              ),
                            })
                          }
                        >
                          {s.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
                          {s.locked ? "Unlock" : "Lock"}
                        </button>
                      </div>
                      <div className="why">
                        <div className="row">
                          <strong>Why this shot?</strong>
                          <span className="spacer" />
                          <small>{(s.end - s.start).toFixed(2)}s</small>
                        </div>
                        <p>{s.reason}</p>
                      </div>
                      <div className="cutActions">
                        <div className="row">
                          <button
                            className="btn"
                            disabled={s.locked}
                            onClick={() =>
                              safe(() =>
                                commit(
                                  swap(p, s),
                                  "Replaced with a sharp alternative",
                                ),
                              )
                            }
                          >
                            <Repeat2 />
                            Swap shot
                          </button>
                          <button
                            className="btn"
                            disabled={split === undefined || running}
                            title="Split this shot (S)"
                            onClick={divide}
                          >
                            <Scissors />
                            Split
                          </button>
                        </div>
                        <label>
                          <input
                            type="checkbox"
                            checked={snap}
                            onChange={(e) => snapping(e.target.checked)}
                          />
                          Snap to beat
                        </label>
                        <small>
                          {s.locked
                            ? "Unlock to edit"
                            : split !== undefined
                              ? "Cut at " + stamp(split)
                              : snap
                                ? "No inner beat available"
                                : "Move inside the shot"}
                        </small>
                      </div>
                      <details className="trim">
                        <summary>Source timing · {clip.name}</summary>
                        <small>
                          {stamp(s.offset)} —{" "}
                          {stamp(s.offset + s.end - s.start)}
                        </small>
                        {s.mask && (
                          <small>
                            Changing the source start clears this mask.
                          </small>
                        )}
                        {s.locked ? (
                          <p>Unlock this shot to adjust it.</p>
                        ) : clip.duration - (s.end - s.start) > 0.01 ? (
                          <Line
                            name="Source start (s)"
                            value={s.offset}
                            min={0}
                            step={0.01}
                            max={clip.duration - (s.end - s.start)}
                            change={(offset) =>
                              patch(
                                {
                                  shots: p.shots.map((q) =>
                                    q === s
                                      ? {
                                          ...s,
                                          offset,
                                          mask: undefined,
                                          reason:
                                            "Source adjusted manually. Beat boundaries preserved.",
                                        }
                                      : q,
                                  ),
                                },
                                s.id + "-source",
                              )
                            }
                          />
                        ) : (
                          <p>The full clip is in use.</p>
                        )}
                      </details>
                      <CutTiming
                        p={p}
                        index={review?.index ?? index}
                        running={running}
                        reviewing={!!review}
                        preview={(i) =>
                          review
                            ? jump(review.returnTo)
                            : void perform(false, false, i)
                        }
                        snap={snap}
                        apply={(next, at) => {
                          commit(next, "Cut moved to " + stamp(at));
                          // Keep the selected shot in view even if its boundary moved across the playhead.
                          const selected = next.shots[index];
                          tick(
                            Math.max(
                              selected.start + 0.001,
                              Math.min(t, selected.end - 0.001),
                            ),
                          );
                        }}
                      />
                      <EditReview p={p} jump={jump} />
                      <h3>Story</h3>
                      <p>{p.logline}</p>
                      <p>{p.suggestion}</p>
                      <button
                        className="tiny"
                        onClick={() => dialog("Project settings")}
                      >
                        Edit film title <ChevronRight />
                      </button>
                    </>
                  )}
                  {panel === "Shot" && (
                    <ShotControls
                      t={t}
                      batch={
                        range.length > 1 && (
                          <div className="shotSection rangeBox">
                            <div className="row">
                              <strong>{rangeLabel(range)}</strong>
                              <span className="spacer" />
                              <button
                                className="tiny"
                                onClick={() => mark(undefined)}
                              >
                                Clear range
                              </button>
                            </div>
                            <div className="shotButtons">
                              <button
                                className="btn"
                                onClick={() => applyRange("locked")}
                              >
                                {range.every((i) => p.shots[i].locked)
                                  ? "Unlock"
                                  : "Lock"}{" "}
                                range
                              </button>
                              <button
                                className="btn"
                                onClick={() => {
                                  tab("Copilot");
                                  before(false);
                                }}
                              >
                                Direct range
                              </button>
                              <button
                                className="btn"
                                disabled={
                                  !copied ||
                                  range.some((i) => p.shots[i].locked)
                                }
                                onClick={() => applyRange("tone")}
                              >
                                Paste color
                              </button>
                              <button
                                className="btn"
                                disabled={
                                  !copied ||
                                  range.some((i) => p.shots[i].locked)
                                }
                                onClick={() => applyRange("framing")}
                              >
                                Paste framing
                              </button>
                            </div>
                            <small>
                              {range.some((i) => p.shots[i].locked)
                                ? "Unlock the range to paste."
                                : copied
                                  ? "Paste replaces only the selected attributes."
                                  : "Copy shot attributes to enable selective paste."}{" "}
                              Controls below edit shot {pad(index + 1)} only.
                            </small>
                          </div>
                        )
                      }
                      key={s.id}
                      timingPanel={
                        <TimingPanel
                          p={p}
                          index={index}
                          apply={(tool, delta) =>
                            safe(() => {
                              const next = retime(p, index, tool, delta);
                              commit(next, tool + " · shot " + pad(index + 1));
                              if (tool === "Slide")
                                tick(
                                  Math.min(
                                    next.shots[index].end - 0.000001,
                                    Math.max(
                                      next.shots[index].start,
                                      t + delta,
                                    ),
                                  ),
                                );
                            })
                          }
                        />
                      }
                      maskPanel={
                        <MaskPanel
                          p={p}
                          index={index}
                          detect={detect}
                          commit={commit}
                        />
                      }
                      p={p}
                      index={index}
                      thumb={assets.current[s.clipId].thumb}
                      select={jump}
                      adjust={adjustShot}
                      move={reorderShot}
                      remove={deleteShot}
                      duplicate={copyShot}
                      copied={copied}
                      copy={() => {
                        setCopied({ framing: s.framing, tone: s.tone });
                        notify(
                          "Shot attributes copied. Select another shot to paste.",
                        );
                      }}
                      paste={() => {
                        if (copied)
                          adjustShot(copied, "Pasted shot attributes");
                      }}
                    />
                  )}
                  {panel === "Style" && (
                    <>
                      <div className="row">
                        <h2>{gradeMode ? "Color grading" : "Style DNA"}</h2>
                        <span className="spacer" />
                        <button
                          className={"tiny " + (raw ? "on" : "")}
                          onClick={() => {
                            stop();
                            before(!raw);
                          }}
                        >
                          <ScanLine />
                          {raw ? "Show grade" : "See original"}
                        </button>
                      </div>
                      <div className="row segments gradeNav">
                        <button
                          aria-pressed={!gradeMode}
                          onClick={() => grading(false)}
                        >
                          Style DNA
                        </button>
                        <button
                          aria-pressed={gradeMode}
                          onClick={() => grading(true)}
                        >
                          Color grading
                        </button>
                      </div>
                      {gradeMode ? (
                        <GradePanel
                          split={compare}
                          setSplit={(value) => {
                            stop();
                            before(false);
                            setCompare(value);
                          }}
                          canvas={canvas.current}
                          p={p}
                          commit={commit}
                        />
                      ) : (
                        <>
                          <h3>
                            {p.style.preset} · {p.style.pace.toFixed(1)}s pacing
                          </h3>
                          <div className="palette">
                            {p.style.palette.map((color, i) => (
                              <span
                                title={color}
                                key={i}
                                style={{ background: color }}
                              />
                            ))}
                          </div>
                          <section
                            className="shotSection"
                            aria-label="Photo color"
                          >
                            <div className="row">
                              <strong>Photo color</strong>
                              <span className="spacer" />
                              <small>Whole film</small>
                            </div>
                            <small>
                              Paste or drop one photo anywhere. Your cuts stay
                              in place.
                            </small>
                            <FileButton
                              label={
                                p.style.photo ? "Replace photo" : "Choose photo"
                              }
                              accept="image/png,image/jpeg,image/webp,image/avif"
                              choose={([f]) => colorFromPhoto(f)}
                            />
                            {p.style.photo && (
                              <>
                                <div className="palette">
                                  {p.style.photo.colors.map((c, i) => (
                                    <span
                                      key={i}
                                      style={{ background: c }}
                                      title={c}
                                    />
                                  ))}
                                </div>
                                <Line
                                  name="Photo mix"
                                  min={0}
                                  max={100}
                                  value={p.style.photo.mix}
                                  change={(mix) =>
                                    recipe({
                                      photo: { ...p.style.photo!, mix },
                                    })
                                  }
                                />
                                <button
                                  className="tiny"
                                  onClick={() =>
                                    patch({
                                      style: { ...p.style, photo: undefined },
                                    })
                                  }
                                >
                                  Remove photo color
                                </button>
                              </>
                            )}
                          </section>
                          <FileButton
                            label="Match a reference"
                            accept="image/*,video/*"
                            choose={([f]) =>
                              job("Reading reference frames", async () => {
                                commit(
                                  recut(p, await readStyle(f)),
                                  "Reference applied",
                                );
                              })
                            }
                          />
                          <Line
                            name="Grade strength"
                            min={0}
                            max={100}
                            value={p.style.strength}
                            change={(strength) => recipe({ strength })}
                          />
                          <Line
                            name="Warmth"
                            min={-100}
                            max={100}
                            value={p.style.warmth}
                            change={(warmth) => recipe({ warmth })}
                          />
                          <Line
                            name="Contrast"
                            min={60}
                            max={160}
                            value={p.style.contrast}
                            change={(contrast) => recipe({ contrast })}
                          />
                          <Line
                            name="Grain"
                            min={0}
                            max={100}
                            value={p.style.grain}
                            change={(grain) => recipe({ grain })}
                          />
                          {!p.ordered && (
                            <Line
                              name="Target shot length (s)"
                              min={0.6}
                              max={5}
                              step={0.1}
                              value={p.style.pace}
                              change={(pace) =>
                                safe(() =>
                                  commit(recut(p, { ...p.style, pace })),
                                )
                              }
                            />
                          )}
                          <label>
                            Transition
                            <select
                              value={p.style.transition}
                              onChange={(e) =>
                                recipe({
                                  transition: e.target
                                    .value as Style["transition"],
                                })
                              }
                            >
                              <option value="cut">Hard cut</option>
                              <option value="fade">Frame dissolve</option>
                              <option value="flash">Flash</option>
                            </select>
                          </label>
                        </>
                      )}
                    </>
                  )}
                  {panel === "Sound" && (
                    <>
                      <h2>Sound & voice</h2>
                      <div className="why">
                        <strong>
                          {p.music.bpm} BPM · {p.music.timing ?? "steady"}
                        </strong>
                        <p>
                          {p.music.confidence === undefined
                            ? ""
                            : Math.round(100 * p.music.confidence) +
                              "% rhythm evidence · "}
                          Peak at {time(p.music.peak)}
                        </p>
                        <div className="sectiontags">
                          {p.music.sections
                            .filter((z) => z.start < p.duration)
                            .map((z) => (
                              <button
                                key={z.start}
                                className="tiny"
                                onClick={() => jump(z.start)}
                              >
                                {z.name}
                              </button>
                            ))}
                        </div>
                      </div>
                      <Line
                        name="Music volume"
                        min={0}
                        max={100}
                        value={p.volume * 100}
                        change={(v) => patch({ volume: v / 100 })}
                      />
                      <label>
                        <input
                          type="checkbox"
                          checked={p.sfx}
                          onChange={(e) => patch({ sfx: e.target.checked })}
                        />
                        Beat effects
                      </label>
                      <h3>Narration</h3>
                      <label>
                        <input
                          type="checkbox"
                          checked={p.voice}
                          onChange={(e) => patch({ voice: e.target.checked })}
                        />
                        Include voice
                      </label>
                      <textarea
                        aria-label="Voiceover script"
                        rows={4}
                        maxLength={700}
                        value={p.script}
                        onChange={(e) => patch({ script: e.target.value })}
                      />
                      <small>
                        {recording
                          ? "Using " + recName
                          : "English voice · 21 MB on first use. Music ducks under the voice."}
                      </small>
                      <FileButton
                        label="Use recorded voice"
                        accept="audio/*"
                        choose={([f]) =>
                          job("Loading narration", async () => {
                            record(
                              await audio().decodeAudioData(
                                await f.arrayBuffer(),
                              ),
                            );
                            rname(f.name);
                            patch({ voice: true });
                          })
                        }
                      />
                      {recording && (
                        <button
                          className="tiny"
                          onClick={() => {
                            stop();
                            record(undefined);
                          }}
                        >
                          Use synthetic voice
                        </button>
                      )}
                      <button
                        className="btn full"
                        onClick={() => tab("Captions")}
                      >
                        <Captions />
                        Time captions
                      </button>
                    </>
                  )}
                  {panel === "Captions" && (
                    <>
                      <div className="row">
                        <h2>Captions</h2>
                        <span className="spacer" />
                        {p.words.length > 0 && (
                          <button
                            className="tiny"
                            onClick={() =>
                              document
                                .querySelector<HTMLInputElement>(
                                  '.cues input[aria-label="Caption word"]',
                                )
                                ?.focus()
                            }
                          >
                            Edit words ↓
                          </button>
                        )}
                      </div>
                      <section
                        className="shotSection"
                        aria-label="Subtitle track"
                      >
                        <FileButton
                          label="Import SRT or VTT"
                          accept=".srt,.vtt"
                          choose={([file]) =>
                            job("Reading subtitles", async () => {
                              if (file.size > 500000)
                                throw Error(
                                  "Use a subtitle file up to 500 KB.",
                                );
                              const words = readSubtitles(
                                await file.text(),
                                p.duration,
                              );
                              commit(
                                { ...p, words },
                                words.length +
                                  " words imported · Undo available",
                              );
                              jump(words[0].start);
                            })
                          }
                        />
                        <small>
                          Replaces captions only. Word times are estimated
                          inside each cue. Undo restores the previous track.
                        </small>
                        {p.words.length > 0 && (
                          <TrackSync
                            p={p}
                            apply={(words) => patch({ words })}
                          />
                        )}
                      </section>
                      <label>
                        Script
                        <textarea
                          rows={3}
                          maxLength={700}
                          value={p.script}
                          onChange={(e) => patch({ script: e.target.value })}
                        />
                      </label>
                      <button
                        className="btn full primary"
                        disabled={!p.script.trim()}
                        onClick={() =>
                          job("Timing narration", async () => {
                            if (p.voice && !recording)
                              await mix(p, music.current!);
                            patch({
                              words: timedWords(p.script, p, recording),
                            });
                          })
                        }
                      >
                        Time script to beats
                      </button>
                      <small>
                        Estimates use pauses in narration. Transcribe for spoken
                        timing.
                      </small>
                      <label>
                        Typeface
                        <select
                          value={p.style.font}
                          onChange={(e) => recipe({ font: e.target.value })}
                        >
                          <option>Space Grotesk</option>
                          <option>Inter</option>
                        </select>
                      </label>
                      <label>
                        Placement
                        <select
                          value={p.style.placement}
                          onChange={(e) =>
                            recipe({
                              placement: e.target.value as Style["placement"],
                            })
                          }
                        >
                          <option>top</option>
                          <option>center</option>
                          <option>bottom</option>
                        </select>
                      </label>
                      <h3>Speech recognition</h3>
                      <label>
                        Spoken language
                        <select
                          value={from}
                          onChange={(e) => source(e.target.value)}
                        >
                          {langs.map(([k, v]) => (
                            <option value={k} key={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="btn full"
                        onClick={() =>
                          job("Preparing audio", async () => {
                            const buf = p.voice
                              ? (await mix(p, music.current!, recording)).voice
                              : await audio().decodeAudioData(
                                  await (
                                    await fetch(assets.current[s.clipId].url)
                                  ).arrayBuffer(),
                                );
                            if (!buf)
                              throw Error(
                                "Enable a voice or pick a clip with audio.",
                              );
                            const region = new OfflineAudioContext(
                                1,
                                Math.ceil(
                                  16000 *
                                    (p.voice ? p.duration : s.end - s.start),
                                ),
                                16000,
                              ),
                              node = region.createBufferSource();
                            node.buffer = buf;
                            node.connect(region.destination);
                            node.start(0, p.voice ? 0 : s.offset);
                            const words = await transcribe(
                              await region.startRendering(),
                              wait,
                              from,
                            );
                            if (!words.length)
                              throw Error("No speech detected.");
                            patch({
                              words: p.voice
                                ? snapWords(words, p)
                                : replaceShotWords(p, s, words),
                            });
                          })
                        }
                      >
                        Transcribe {p.voice ? "voice" : "shot " + (index + 1)} ·
                        44 MB
                      </button>
                      <label>
                        Translate to
                        <select
                          value={to}
                          onChange={(e) => target(e.target.value)}
                        >
                          {langs.map(([k, v]) => (
                            <option value={k} key={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="btn full"
                        disabled={!p.words.length || from === to}
                        onClick={() =>
                          job("Loading translation", async () => {
                            patch({
                              words: await translate(p.words, from, to, wait),
                            });
                          })
                        }
                      >
                        Translate · ~640 MB
                      </button>
                      <small>
                        Optional models from Hugging Face. Media stays local.
                        Voice transcription replaces all words. Clip
                        transcription updates just this shot.
                      </small>
                      {p.words.length > 0 && (
                        <>
                          <CueEditor
                            p={p}
                            t={t}
                            change={(words) => patch({ words })}
                            jump={jump}
                          />
                          <button
                            className="tiny"
                            onClick={() => patch({ words: [] })}
                          >
                            Clear captions
                          </button>
                        </>
                      )}
                    </>
                  )}
                  {panel === "Copilot" && (
                    <>
                      <h2>Copilot</h2>
                      <p>
                        Name your shots or Shift-click a range. Combine up to
                        four changes in English, Romanian or Italian.
                      </p>
                      <Proposal
                        assets={assets.current}
                        selection={range.length > 1 ? range : []}
                        p={p}
                        t={t}
                        detect={detect}
                        apply={(n, info, focus) => {
                          commit(n);
                          if (focus !== undefined) tick(focus + 0.001);
                          answer(info);
                        }}
                      />
                      <small>
                        MiniLM · local language matching · ~23 MB on first use
                        plus runtime. Quick edits apply immediately.
                      </small>
                      <details className="trim">
                        <summary>Command examples</summary>
                        <p>Pan left on shots 2–4 and set saturation to 115%</p>
                        <p>Mask the subject on shot 2; Slow zoom in</p>
                        <p>Expunere +0,3 pe cadrele 1 și 3; Zoom in lent</p>
                        <p>Panoramica a sinistra sulle inquadrature 2 e 5</p>
                        <p>Title: “Night and day”; Tilt up at 6s</p>
                        <p>Match exposure; Warm grade; Highlights -15</p>
                        <p>Maschează subiectul; Zoom in lent</p>
                        <p>Italiano · Sfoca lo sfondo</p>
                        <p>English · Set music volume to 40%; Format 9:16</p>
                        <p>Română: Taie 4 secunde; Culori mai calde</p>
                        <p>Italiano: Volume musica 40%; Taglia 4 secondi</p>
                        <small>
                          These commands need no language model. Free-form
                          semantic matching is English only.
                        </small>
                      </details>
                      {feedback && (
                        <div className="why" role="status">
                          {feedback}
                        </div>
                      )}
                      <h3>Quick edits</h3>
                      {[
                        "Make the intro darker",
                        "Cut 4 seconds",
                        "Replace shot " +
                          (index + 1) +
                          " with something sharper",
                        "Make it faster on the chorus",
                        "Add caption: Above the clouds",
                      ].map((q) => (
                        <button
                          className="prompt"
                          key={q}
                          onClick={() => send(q)}
                        >
                          {q}
                          <ArrowUpRight />
                        </button>
                      ))}
                      <small>Undo reverses a whole group of changes.</small>
                    </>
                  )}
                </div>
              </section>
            </main>
            <Timeline
              range={range}
              pick={pick}
              p={p}
              assets={assets.current}
              t={t}
              go={jump}
              move={reorderShot}
              editable={!running && !busy && !rendering}
            />
          </>
        )
      )}
      <Dialog.Root
        open={!!modal}
        onOpenChange={(v) => {
          if (!v && !busy) open("");
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content
            className="dialog"
            aria-describedby={undefined}
            onOpenAutoFocus={() => {
              previousFocus.current = document.activeElement as HTMLElement;
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (previousFocus.current?.isConnected)
                previousFocus.current.focus();
              else
                document.querySelector<HTMLButtonElement>(".project")?.focus();
            }}
            onPointerDownOutside={(e) => {
              if (busy) e.preventDefault();
            }}
          >
            <div className="row">
              <Dialog.Title>{modal}</Dialog.Title>
              <span className="spacer" />
              <Dialog.Close
                className="icon"
                aria-label="Close"
                disabled={!!busy}
              >
                <X />
              </Dialog.Close>
            </div>
            {modal === "Chasing Light · Preview" && (
              <>
                <video
                  src="/demo/preview.mp4"
                  className="shotfilm"
                  playsInline
                  autoPlay
                  controls
                  poster="/demo/poster.jpg"
                  aria-label="Chasing Light sample film"
                />
                <div className="row">
                  <small>Sample edit · 24 seconds</small>
                  <span className="spacer" />
                  <button
                    className="btn primary"
                    onClick={() => {
                      open("");
                      build(true);
                    }}
                  >
                    Edit these clips <ArrowRight />
                  </button>
                </div>
              </>
            )}
            {modal === "New project" &&
              (importing ? (
                <>
                  <p role="status">{busy || "Preparing import…"}</p>
                  <small>
                    Your current project stays open until the new cut is ready.
                  </small>
                  <button
                    autoFocus
                    className="btn full"
                    disabled={importController.current?.signal.aborted}
                    onClick={cancelImport}
                  >
                    Cancel import
                  </button>
                </>
              ) : (
                <>
                  {msg && <p role="status">{msg}</p>}
                  <p>
                    {p
                      ? "Creating a new cut replaces your current project. "
                      : ""}
                    Drop up to {maxClips} clips and one song (max 100 MB) here,
                    or choose files below.
                  </p>
                  <div className="drop">
                    <FileButton
                      icon={<Film />}
                      label="Add clips"
                      multiple
                      accept="video/*"
                      choose={collect}
                    />
                    <FileButton
                      icon={<Music2 />}
                      label="Add song"
                      accept="audio/*"
                      choose={([f]) => track(f)}
                    />
                  </div>
                  {files.length > 0 && (
                    <ImportList
                      files={files}
                      ordered={ordered}
                      issues={issues}
                      notify={notify}
                      change={(next) => {
                        add(next);
                        setIssues(
                          new Map(
                            [...issues].filter(([file]) => next.includes(file)),
                          ),
                        );
                      }}
                    />
                  )}
                  {song && (
                    <small>
                      <Music2 /> {song.name}
                    </small>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      checked={ordered}
                      onChange={(e) => order(e.target.checked)}
                    />
                    Keep clip order
                  </label>
                  {ordered ? (
                    <small>
                      Uses complete takes in the order shown, up to 3 minutes or
                      the end of the song. Original clip audio is muted.
                    </small>
                  ) : (
                    <>
                      <div className="row">
                        <FileButton
                          label={
                            ref
                              ? "Change reference"
                              : "Add reference (optional)"
                          }
                          accept="video/*,image/*"
                          choose={([f]) => reference(f)}
                        />
                        {ref && (
                          <Icon
                            name="Remove reference"
                            go={() => reference(undefined)}
                          >
                            <Trash2 />
                          </Icon>
                        )}
                      </div>
                      {ref ? <p>Matching {ref.name}</p> : looks()}
                      <Line
                        name="Length in seconds · limited by song"
                        value={length}
                        min={3}
                        max={40}
                        change={limit}
                      />
                    </>
                  )}
                  <button
                    className="btn primary full"
                    disabled={
                      !files.length || !song || importing || !!issues.size
                    }
                    onClick={() => build()}
                  >
                    {ordered ? "Assemble sequence" : "Create first cut"}{" "}
                    <ArrowRight />
                  </button>
                </>
              ))}
            {p && s && (
              <>
                {modal === "Project settings" && (
                  <>
                    <label>
                      Film title
                      <input
                        value={p.title}
                        maxLength={70}
                        onChange={(e) => patch({ title: e.target.value })}
                      />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={p.showTitle}
                        onChange={(e) => patch({ showTitle: e.target.checked })}
                      />
                      Show title at opening
                    </label>
                    <label>
                      Logline
                      <textarea
                        value={p.logline}
                        onChange={(e) => patch({ logline: e.target.value })}
                      />
                    </label>
                    <Line
                      name="Film length in seconds"
                      value={p.duration}
                      min={Math.min(2, p.duration)}
                      step={0.1}
                      max={
                        p.ordered ? p.duration : Math.min(40, p.music.duration)
                      }
                      change={(d) =>
                        safe(() =>
                          commit(recut(p, p.style, d), "", "film-length"),
                        )
                      }
                    />
                    <details className="keyboardGuide">
                      <summary>
                        <Keyboard /> Keyboard shortcuts
                      </summary>
                      <dl>
                        <dt>Space</dt>
                        <dd>Play / pause</dd>
                        <dt>← / →</dt>
                        <dd>Step by 1/24 s</dd>
                        <dt>Shift + ← / →</dt>
                        <dd>Seek 0.25 s</dd>
                        <dt>Home / End</dt>
                        <dd>Film start / end</dd>
                        <dt>Shift + click</dt>
                        <dd>Select a range from the active shot</dd>
                        <dt>Esc</dt>
                        <dd>Clear shot range</dd>
                        <dt>S</dt>
                        <dd>Split at playhead</dd>
                        <dt>[ / ]</dt>
                        <dd>Move shot earlier / later</dd>
                        <dt>D</dt>
                        <dd>Duplicate shot</dd>
                        <dt>Delete</dt>
                        <dd>Ripple delete shot</dd>
                        <dt>L</dt>
                        <dd>Toggle shot lock</dd>
                        <dt>Ctrl / Cmd + Z</dt>
                        <dd>Undo (Shift for redo)</dd>
                      </dl>
                      <small>
                        Shortcuts are inactive in text fields, dialogs and
                        during rendering. Locked footage is protected.
                      </small>
                    </details>
                    <h3>Save and resume</h3>
                    <label>
                      <input
                        type="checkbox"
                        checked={saving}
                        disabled={!!draft}
                        onChange={(e) => autosave(e.target.checked)}
                      />
                      Autosave plan on this device
                    </label>
                    <small>
                      Stores text and file names locally. No footage or voice
                      recordings are saved.
                    </small>
                    {draft && (
                      <button className="btn full" onClick={recover}>
                        Restore draft
                      </button>
                    )}
                    {(draft || saving || readBackup(p)) && (
                      <button className="tiny" onClick={clearDraft}>
                        Delete local draft
                      </button>
                    )}
                    <p>
                      {p.shots.some((s) => s.mask)
                        ? "Saved plans and drafts include low-resolution mask silhouettes. "
                        : ""}
                      Keep the original files. To resume, load the same clips
                      and song, then restore your edit plan here. Add a recorded
                      voice again if needed.
                    </p>
                    <button
                      className="btn full"
                      onClick={() => save(blob(p), "edit-plan.json")}
                    >
                      Save edit plan
                    </button>
                    <FileButton
                      label="Restore edit plan"
                      accept=".json"
                      choose={([f]) =>
                        job("Checking edit plan", async () => {
                          const { restore } = await import("./restore");
                          commit(await restore(f, p), "Restored edit plan");
                          open("");
                        })
                      }
                    />
                    <button
                      className="btn full"
                      onClick={() => open("New project")}
                    >
                      <Plus />
                      New project
                    </button>
                    <button
                      className="btn primary full"
                      onClick={() => open("")}
                    >
                      Done
                    </button>
                  </>
                )}
                {modal === "Clip details" && detail && (
                  <>
                    <img
                      className="detail"
                      alt={detail.name}
                      src={assets.current[detail.id].thumb}
                    />
                    <strong>
                      {detail.name} · {detail.width} × {detail.height}
                    </strong>
                    <p>
                      {detail.tags.join(" · ")} · Score{" "}
                      {Math.round(detail.score)}/100
                    </p>
                    <div className="samples">
                      {detail.moments.map((m, i) => (
                        <div className="row" key={i}>
                          <strong>{m.time.toFixed(1)}s</strong>
                          <small>
                            Sharp {Math.round(m.sharpness * 100)} · Light{" "}
                            {Math.round(m.light * 100)} · Shake{" "}
                            {Math.round(m.shake * 100)} · {m.direction}
                          </small>
                          <b>{Math.round(m.score)}</b>
                        </div>
                      ))}
                    </div>
                    <button
                      className="btn primary full"
                      disabled={
                        detail === clip ||
                        s.locked ||
                        detail.duration < s.end - s.start - 0.001
                      }
                      onClick={() =>
                        safe(() => {
                          commit(swap(p, s, detail));
                          open("");
                        })
                      }
                    >
                      {detail === clip
                        ? "Used in this shot"
                        : s.locked
                          ? "Unlock shot first"
                          : detail.duration < s.end - s.start - 0.001
                            ? "Clip too short"
                            : "Replace shot " + (index + 1)}
                    </button>
                  </>
                )}
                {modal === "Cadence Link" && (
                  <>
                    <p>
                      Continue your edit in DaVinci Resolve, Premiere Pro or
                      After Effects. Keep your original footage for relinking.
                    </p>
                    <div className="why">
                      <strong>Inside the editor package</strong>
                      <p>
                        Timeline XML & EDL, beat and section markers, cut list,
                        plan, style recipe, WAV tracks, subtitle files and
                        editor scripts.
                      </p>
                      <small>
                        {p.shots.length} shots · {p.words.length} words · 30 fps
                      </small>
                    </div>
                    {!p.words.length && (
                      <p>
                        No captions yet. Time your script before exporting to
                        include words.
                      </p>
                    )}
                    <small>
                      Offline validation only. Test scripts in a duplicate
                      project. Read the included instructions before importing.
                    </small>
                    <button className="btn full primary" onClick={pack}>
                      <Download />
                      Download editor package
                    </button>
                    {p.music.name === "Dawn.wav" && (
                      <button
                        className="btn full"
                        onClick={() =>
                          job("Collecting demo sources", async () => {
                            const sources: Record<string, Uint8Array> = {};
                            for (const c of p.clips)
                              sources[c.name] = new Uint8Array(
                                await (
                                  await fetch(assets.current[c.id].url)
                                ).arrayBuffer(),
                              );
                            save(
                              new Blob([
                                new Uint8Array(zipSync(sources, { level: 0 })),
                              ]),
                              "Cadence-originals.zip",
                            );
                          })
                        }
                      >
                        Download demo footage
                      </button>
                    )}
                  </>
                )}
                {modal === "Export film" && (
                  <>
                    <div className="segments">
                      {formats.map((f) => (
                        <button
                          aria-pressed={p.format === f}
                          key={f}
                          onClick={() => patch({ format: f })}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                    <small>
                      720p · {time(p.duration)} ·{" "}
                      {precise
                        ? "Frame by frame at 24 fps."
                        : "Real-time recording."}{" "}
                      Keep this tab visible.
                    </small>
                    {preciseAvailable && (
                      <label>
                        <input
                          type="checkbox"
                          checked={precise}
                          onChange={(e) => quality(e.target.checked)}
                        />
                        Encode every frame{" "}
                        <small>
                          Slower on large files. Uncheck for real-time
                          recording.
                        </small>
                      </label>
                    )}
                    <button
                      className="btn primary full"
                      onClick={() => perform(true)}
                    >
                      <Download />
                      Render video
                    </button>
                    <button
                      className="btn full"
                      onClick={() => perform(true, true)}
                    >
                      Render all three formats
                    </button>
                    {download && (
                      <button
                        className="tiny"
                        onClick={() => save(download.file, download.name)}
                      >
                        Save last render again · {download.name}
                      </button>
                    )}
                    <h3>Project files</h3>
                    <div className="tiles">
                      {[
                        "Edit plan",
                        "Style recipe",
                        "How it was made",
                        "Cadence Link",
                      ].map((v, i) => (
                        <button
                          className="btn"
                          key={v}
                          onClick={() =>
                            [
                              () => save(blob(p), "edit-plan.json"),
                              () =>
                                save(
                                  blob({ ...p.style, grade: p.grade }),
                                  "style.json",
                                ),
                              () => save(new Blob([report(p)]), "report.txt"),
                              () => open("Cadence Link"),
                            ][i]()
                          }
                        >
                          {v}
                          <ArrowUpRight />
                        </button>
                      ))}
                    </div>
                    <h3>Cover from current frame</h3>
                    <div className="row">
                      <select
                        aria-label="Cover title"
                        value={cover}
                        onChange={(e) => select(+e.target.value)}
                      >
                        {titles.map((v, i) => (
                          <option key={i} value={i}>
                            {v}
                          </option>
                        ))}
                      </select>
                      <button className="btn" onClick={makeCover}>
                        <Download />
                        JPG
                      </button>
                    </div>
                    <textarea
                      aria-label="Post copy"
                      readOnly
                      value={social(p)}
                      rows={4}
                    />
                    <button
                      className="tiny"
                      onClick={() =>
                        navigator.clipboard
                          .writeText(social(p))
                          .then(() => notify("Copied post text"))
                          .catch(() => save(new Blob([social(p)]), "post.txt"))
                      }
                    >
                      <Copy />
                      Copy post
                    </button>
                  </>
                )}
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {drag && (
        <div className="drag">
          {p
            ? "Drop one photo for film color, or media for a new project"
            : "Drop clips and music here"}
        </div>
      )}
      {(busy || rendering) && !(importing && modal === "New project") && (
        <div
          className={"working " + (rendering && !busy ? "record" : "")}
          role="status"
        >
          <div>
            <LoaderCircle />
            {rendering && !busy && p && (
              <progress
                value={t}
                max={p.duration}
                aria-label="Render progress"
              />
            )}
            {busy ||
              "Rendering " +
                progress +
                " · " +
                time(t) +
                " / " +
                time(p!.duration)}
            {rendering && (
              <button className="btn" onClick={stop}>
                Cancel
              </button>
            )}
            {importing && (
              <button
                className="btn"
                disabled={importController.current?.signal.aborted}
                onClick={cancelImport}
              >
                Cancel import
              </button>
            )}
          </div>
        </div>
      )}
      {msg && modal !== "New project" && (
        <div role="status" className="toast" onClick={() => note("")}>
          {msg}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
