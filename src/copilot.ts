import { instructions, scope, rangeLabel } from "./direction.ts";
import { applyControl, moves, pictureControl } from "./motion.ts";
import { creativeEdit, creativeIntent, channelEdit } from "./creative.ts";
import { maskEdit, parseMask, type Detector } from "./mask.ts";
import { command, recut, swap } from "./actions.ts";
import type { Plan, Shot } from "./types";
import { exactTools, isTextEdit } from "./commands.ts";
let worker: Worker | undefined;
let idle: number | undefined;
type Hit = { key: string; score: number; margin: number };
function dispose() {
  worker?.terminate();
  worker = undefined;
}
function rank(queries: string[], signal: AbortSignal) {
  signal.throwIfAborted();
  clearTimeout(idle);
  return new Promise<Hit[]>((resolve, reject) => {
    const w = (worker ??= new Worker(
      new URL("./intentWorker.ts", import.meta.url),
      { type: "module" },
    ));
    const abort = () =>
      done("Language analysis stopped. Try again or use a quick edit.");
    const timeout = setTimeout(abort, 90000);
    let finished = false;
    function done(error?: string, results?: Hit[]) {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      if (error || !results) {
        dispose();
        reject(Error(error || "Model unavailable."));
        return;
      }
      idle = window.setTimeout(dispose, 90000);
      resolve(results);
    }
    w.onerror = () =>
      done("Cannot load MiniLM. Quick edits are still available.");
    signal.addEventListener("abort", abort, { once: true });
    w.onmessage = (e) => done(e.data.error, e.data.results);
    try {
      w.postMessage(queries);
    } catch {
      done("Cannot start language analysis. Use a quick edit or retry.");
    }
  });
}
function tool(p: Plan, s: Shot, key: string): [Plan, string] {
  const custom = creativeEdit(p, s, key);
  if (custom) return custom;
  const pct = (n: number) => Math.round(n * 100) + "%";
  if (key === "softer" || key === "louder") {
    const volume = Math.min(
      1,
      Math.max(0, p.volume + (key === "softer" ? -0.2 : 0.2)),
    );
    return [
      { ...p, volume },
      "Music level " + pct(p.volume) + " → " + pct(volume),
    ];
  }
  if (key === "paceUp" || key === "paceDown") {
    if (p.ordered) throw Error("Pacing is fixed in ordered sequences.");
    const pace = Math.max(
      0.6,
      Math.min(5, p.style.pace * (key === "paceUp" ? 0.65 : 1.55)),
    );
    const next = recut(p, { ...p.style, pace });
    if (JSON.stringify(next.shots) === JSON.stringify(p.shots))
      throw Error("No matching beat cuts available. Try unlocking a shot.");
    return [
      next,
      "Rebuild unlocked cuts · " +
        p.shots.length +
        " → " +
        next.shots.length +
        " shots",
    ];
  }
  if (key === "replace" || key === "moody" || key === "chorus")
    return command(
      p,
      { replace: "replace shot", moody: "dark intro", chorus: "faster chorus" }[
        key
      ],
      s,
    );
  if (key === "stabilize") {
    const span = s.end - s.start;
    const source = p.clips
      .filter((c) => c.id !== s.clipId && c.duration >= span)
      .flatMap((c) => c.moments.map((m) => ({ c, m })))
      .sort((a, b) => a.m.shake - b.m.shake || b.m.score - a.m.score)[0];
    if (!source) throw Error("No other take fits this shot.");
    const { c, m } = source,
      offset = Math.max(0, Math.min(c.duration - span, m.time - span / 2));
    const next = swap(p, s, c);
    next.shots[p.shots.indexOf(s)] = {
      ...s,
      clipId: c.id,
      mask: undefined,
      offset,
      reason: "Lowest sampled shake among alternative takes · " + c.name,
    };
    return [next, "Use the steadiest alternative · " + c.name];
  }
  if (key === "show" || key === "hide")
    return [
      { ...p, showTitle: key === "show" },
      key === "show" ? "Show title" : "Hide title",
    ];
  if (key === "wide" || key === "portrait" || key === "square") {
    const format = ({ wide: "16:9", portrait: "9:16", square: "1:1" } as const)[
      key
    ];
    return [{ ...p, format }, "Reframe " + p.format + " → " + format];
  }
  const style = { ...p.style };
  if (key === "cool" || key === "warm") {
    style.warmth = Math.max(
      -100,
      Math.min(100, style.warmth + (key === "cool" ? -30 : 30)),
    );
    style.strength = Math.max(style.strength, 35);
    return [{ ...p, style }, "Warmth " + p.style.warmth + " → " + style.warmth];
  }
  if (key === "fade" || key === "cut") {
    style.transition = key;
    return [
      { ...p, style },
      key === "fade" ? "Use frame dissolves" : "Use hard cuts",
    ];
  }
  if (key === "clean") {
    style.grain = 0;
    return [{ ...p, style }, "Remove grain"];
  }
  throw Error("Try describing the pacing, framing, color or volume.");
}
const localTools = new Set([
  ...Object.keys(moves),
  "flip",
  "open",
  "replace",
  "stabilize",
  "monoShot",
  "brighten",
  "darker",
  "vivid",
  "muted",
]);
const aliases: Record<string, string> = {
  "make the intro darker": "moody",
  "make it faster on the chorus": "chorus",
  blocheaza: "lock",
  blocca: "lock",
  deblocheaza: "unlock",
  sblocca: "unlock",
  inlocuieste: "replace",
  sostituisci: "replace",
  swap: "replace",
  "replace with something sharper": "replace",
  "replace shot": "replace",
  "lock shot": "lock",
  "unlock shot": "unlock",
  "make warmer": "warm",
  warmer: "warm",
  "mai cald": "warm",
  "piu caldo": "warm",
  "make cooler": "cool",
  cooler: "cool",
  "mai rece": "cool",
  "piu freddo": "cool",
  dissolves: "fade",
  crossfade: "fade",
  dizolvari: "fade",
  dissolvenza: "fade",
  "hard cuts": "cut",
  "taieturi directe": "cut",
  "stacchi netti": "cut",
  "remove grain": "clean",
  "elimina granulatia": "clean",
  "rimuovi grana": "clean",
};
function step(p: Plan, index: number, selection: number[], request: string) {
  const { text, targets } = scope(p, index, selection, request);
  if (isTextEdit(text))
    return {
      text,
      targets,
      key: /^(?:(?:add|set|change|put) )?(?:a )?title\b/i.test(text)
        ? "title"
        : "caption",
    };
  if (
    /\b(?:not|never|don't|don’t|dont|except|without|nu|non|fara|senza|mai putin de|exclude|skip|no)\b/i.test(
      text,
    )
  )
    throw Error("Describe the change you want in positive terms.");
  if (
    /\b(?:erase|generate|replace the sky|remove the logo|deepfake|lip sync|slow motion|reverse playback|delete|sterge cadrul|slow down the video|time remap|speed ramp)\b/i.test(
      text,
    )
  )
    throw Error(
      "That operation isn't available. I can adjust pacing, framing, masks, color, titles and levels.",
    );
  const white = text.match(
    /^(?:set )?(temperature|temperatura|tint)(?: to| la| a)? ([+-]?\d+)%?$/,
  );
  const localWhite = white && (targets || selection.length);
  if (localWhite && Math.abs(+white[2]) > 100)
    throw Error("Keep shot offsets between -100 and 100.");
  const control = localWhite
    ? { key: white[1] === "tint" ? "shotTint" : "shotTemp", value: +white[2] }
    : pictureControl(text);
  const mask = control ? undefined : parseMask(text);
  let key = control?.key;
  if (!key) {
    if (mask) key = "mask";
    else if (Object.hasOwn(aliases, text)) key = aliases[text];
    else if (Object.hasOwn(exactTools, text)) key = exactTools[text];
    else if (/^(?:lock|unlock|replace)$/.test(text)) key = text;
    else if (channelEdit(p, text)) key = "channel";
    else if (
      /^(?:set music volume to \d+(?:\.\d+)?%|format (?:16:9|9:16|1:1)|(?:cut|trim|remove|shorten by)\s+\d+(?:\.\d+)?\s*s(?:ec(?:ond)?s?)?|cinematic|travel|energetic|moody)$/.test(
        text,
      )
    )
      key = "command";
    else key = creativeIntent(text);
  }
  if (
    !key &&
    (/[\d%#]/.test(text) ||
      /\b(?:all|every|selection|selected|first|last|toate|tutte|except|doar|only|between|until|through)\b/.test(
        text,
      ))
  )
    throw Error(
      "I could not place the target or value reliably. Try “Exposure +0.3 EV on shots 2–4”.",
    );
  return { text, key, targets, control, mask };
}

export async function planEdits(
  p: Plan,
  t: number,
  input: string,
  signal: AbortSignal,
  detect: Detector,
  progress: (value: string) => void,
  selection: number[] = [],
) {
  signal.throwIfAborted();
  const q = input.trim();
  if (!q || q.length > 320) throw Error("Use 1–320 characters.");
  const index = p.shots.findIndex((x) => t < x.end);
  const current = index < 0 ? p.shots.length - 1 : index;
  const todo = instructions(q).map((request) =>
    step(p, current, selection, request),
  );
  const semantic = todo.filter((x) => !x.key);
  const hits = semantic.length
    ? await rank(
        semantic.map((x) => x.text),
        signal,
      )
    : [];
  signal.throwIfAborted();
  let next = p,
    active = selection.length ? selection : [current],
    focus: string | undefined;
  const edits: string[] = [];
  const touched = new Set<string>();
  let rebuilt = false;
  for (const item of todo) {
    const { text, mask, targets } = item;
    let control = item.control;
    let key = item.key;
    if (!key) {
      const h = hits.shift()!;
      if (h.score < 0.43 || h.margin < 0.025 || h.key === "reject")
        throw Error(
          "I could not match “" +
            text +
            "” reliably. Try a more specific change.",
        );
      key = h.key;
    }
    if (
      focus &&
      key === "channel" &&
      /^(?:set )?(?:temperature|temperatura|tint) /.test(text)
    ) {
      const grade = channelEdit(p, text)![0].grade!;
      control = text.includes("tint")
        ? { key: "shotTint", value: grade.tint }
        : { key: "shotTemp", value: grade.temperature };
      key = control.key;
    }
    if (
      (targets || selection.length || focus) &&
      (key === "warm" || key === "cool")
    )
      key = key === "warm" ? "shotWarm" : "shotCool";
    const local =
      key === "shotWarm" ||
      key === "shotCool" ||
      !!control ||
      localTools.has(key) ||
      ["lock", "unlock", "mask", "caption"].includes(key);
    if (
      selection.length &&
      !targets &&
      !local &&
      [
        "match",
        "polish",
        "social",
        "amber",
        "coastal",
        "reset",
        "channel",
      ].includes(key)
    )
      edits.push("Film-wide edit · extends beyond the selected range");
    if (targets && !local)
      throw Error(
        "That tool affects the whole film. Remove the shot target or choose a shot adjustment.",
      );
    if (local && rebuilt)
      throw Error(
        "Confirm the sequence change first, then target the new shots.",
      );
    if (targets) active = targets;
    const ids = local ? active : [0];
    const label = rangeLabel(ids);
    if (
      local &&
      ids.length > 1 &&
      ["open", "caption", "replace", "stabilize"].includes(key)
    )
      throw Error("Choose one shot for this operation.");
    if (mask && typeof mask.task !== "string" && ids.length > 4)
      throw Error("Choose up to four shots for local segmentation.");
    if (local && !["lock", "unlock", "caption"].includes(key)) {
      const locked = ids.filter((i) => next.shots[i]?.locked);
      if (locked.length)
        throw Error(
          "Unlock " + rangeLabel(locked) + " first or specify unlocked shots.",
        );
    }
    const before = next;
    const notes = new Set<string>();
    for (const i of ids) {
      signal.throwIfAborted();
      const s = next.shots[i];
      if (!s) throw Error("Choose an existing shot.");
      if (local) {
        if (targets || selection.length) focus ??= s.id;
        touched.add(s.id);
      }
      let result: [Plan, string];
      if (mask)
        result = await maskEdit(next, s, mask.task, detect, signal, (v) =>
          progress("Shot " + (i + 1) + " · " + v),
        );
      else if (key === "channel") result = channelEdit(next, text)!;
      else if (
        key === "lock" ||
        key === "unlock" ||
        key === "title" ||
        key === "caption" ||
        key === "command"
      )
        result = command(
          next,
          key === "lock" || key === "unlock" ? key : text,
          s,
        );
      else
        result =
          applyControl(next, s, control ?? { key }) ?? tool(next, s, key);
      next = result[0];
      notes.add(local ? result[1].replace(/^Shot \d+ · /, "") : result[1]);
    }
    const rearranged =
      next.shots.length !== before.shots.length ||
      next.shots.some(
        (s, i) =>
          s.id !== before.shots[i].id ||
          s.clipId !== before.shots[i].clipId ||
          s.start !== before.shots[i].start ||
          s.end !== before.shots[i].end,
      );
    if (rearranged && key !== "replace" && key !== "stabilize") {
      if (touched.size && key !== "open")
        throw Error(
          "Confirm the shot adjustments and lock them before rebuilding the sequence.",
        );
      const lost = before.shots.filter(
        (old) =>
          (old.framing || old.tone) &&
          !next.shots.some(
            (s) =>
              s.id === old.id &&
              s.framing === old.framing &&
              s.tone === old.tone,
          ),
      );
      if (lost.length)
        edits.push(
          "Rebuild replaces picture adjustments on " +
            lost.length +
            " shots. Lock them first to preserve their settings.",
        );
      rebuilt = true;
    }
    if (
      mask?.task !== "remove" &&
      before.shots.some(
        (x) => x.mask && !next.shots.some((y) => y.id === x.id && y.mask),
      )
    )
      throw Error(
        "This would discard a mask. Lock the masked shot or remove its mask first.",
      );
    if (
      next.shots.reduce((sum, s) => sum + (s.mask?.frames.length ?? 0), 0) > 480
    )
      throw Error("Mask data limit reached. Remove an unused mask first.");
    const unique = [...notes];
    const description =
      unique.length > 3
        ? unique.slice(0, 2).join(" · ") + " · " + unique.length + " variations"
        : unique.join(" · ");
    edits.push(...((local ? label + " · " : "") + description).split("\n"));
  }
  if (JSON.stringify(next) === JSON.stringify(p))
    throw Error("Those settings are already applied.");
  const preview = next.shots.flatMap((s, i) => (touched.has(s.id) ? [i] : []));
  return {
    base: p,
    next,
    edits,
    semantic: !!semantic.length,
    focus: next.shots.find((x) => x.id === focus)?.start,
    preview,
  };
}
