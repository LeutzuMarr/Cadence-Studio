import { creativeEdit, creativeIntent, channelEdit } from "./creative";
import { maskEdit, parseMask, type Detector } from "./mask";
import { command, recut, swap } from "./actions";
import type { Plan, Shot } from "./types";
import { exactTools, isTextEdit, normalizeEdit } from "./commands";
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
export async function planEdits(
  p: Plan,
  t: number,
  input: string,
  signal: AbortSignal,
  detect: Detector,
  progress: (value: string) => void,
) {
  signal.throwIfAborted();
  const q = input.trim();
  if (!q || q.length > 320) throw Error("Use 1–320 characters.");
  const parts = isTextEdit(q)
    ? [q]
    : q.split(/\s*;\s*/).flatMap((part) =>
        isTextEdit(part)
          ? [part]
          : part
              .replace(/black and white/gi, "monochrome")
              .replace(/clean(?:,)? and cinematic/gi, "clean cinematic")
              .replace(
                /clean balanced and cinematic/gi,
                "clean balanced cinematic",
              )
              .replace(
                /(mask (?:the )?subject|mascheaza subiectul|maschera il soggetto) (?:and|si|și|e) (blur (?:the )?background|blureaza fundalul|sfoca lo sfondo)/gi,
                "Blur background",
              )
              .split(
                /(?:,\s+(?!(?:and|then|și|si|apoi)\s)|,?\s+(?:and(?: then)?|then|si|și|apoi|e poi)\s+)/i,
              ),
      );
  if (parts.length > 4) throw Error("Try up to four changes at a time.");
  const todo = parts.map((original) => {
    const text = normalizeEdit(original);
    if (
      !text ||
      (!/^(?:(?:add|set|change|put) )?(?:a )?(caption|title|text)\b/i.test(
        text,
      ) &&
        /\b(?:not|never|don't|don’t|do not|except)\b/i.test(text))
    )
      throw Error("Describe the change you want in positive terms.");
    if (
      !isTextEdit(text) &&
      /\b(?:erase|generate|replace the sky|remove the logo|deepfake|lip sync|slow motion|reverse playback)\b/i.test(
        text,
      )
    )
      throw Error(
        "That operation isn't available. I can adjust pacing, framing, masks, color, titles and levels.",
      );
    const mask = isTextEdit(text) ? undefined : parseMask(text);
    const custom = isTextEdit(text) ? undefined : creativeIntent(text);
    const channel = !isTextEdit(text) && !!channelEdit(p, text);
    if (
      !isTextEdit(text) &&
      /\b(?:nu|non|never|except|without|fara)\b/i.test(text)
    )
      throw Error("Describe the change you want in positive terms.");
    const direct =
      !!mask ||
      !!custom ||
      channel ||
      Object.hasOwn(exactTools, text.toLowerCase()) ||
      /^(?:set music volume to \d+(?:\.\d+)?%|format (?:16:9|9:16|1:1))$/i.test(
        text,
      ) ||
      /^(?:(?:add|set|change|put)?\s*(?:a )?(?:caption|title|text)\b|(?:cut|trim|remove|shorten by)\s+\d+(?:\.\d+)?\s*s(?:ec(?:ond)?s?)?$|(?:un)?lock(?: (?:shot|scene)(?: \d+)?)?$|(?:cinematic|travel|energetic|moody)$|(?:replace|swap) (?:shot|scene) \d+(?: with something sharper)?$)/i.test(
        text,
      );
    return { text, direct, mask, custom, channel };
  });
  const semantic = todo.filter((x) => !x.direct);
  const hits = semantic.length
    ? await rank(
        semantic.map((x) =>
          x.text.replace(/\b(shot|scene)\s+\d+/gi, "this shot"),
        ),
        signal,
      )
    : [];
  signal.throwIfAborted();
  let next = p;
  let focusId: string | undefined;
  const edits: string[] = [];
  for (const { text, direct, mask, custom, channel } of todo) {
    const n =
      /^(?:(?:add|set|change|put) )?(?:a )?(caption|title|text)\b/i.test(text)
        ? null
        : text.match(
            /(?:shot|scene|clipul|clip|cadrul|cadru|scena|inquadratura)\s*#?(\d+)/i,
          );
    const s = n
      ? next.shots[+n[1] - 1]
      : (next.shots.find((x) => x.id === focusId) ??
        next.shots.find((x) => t < x.end) ??
        next.shots.at(-1));
    if (!s) throw Error("Choose an existing shot.");
    if (n) focusId = s.id;
    let result: [Plan, string];
    if (mask)
      result = await maskEdit(next, s, mask.task, detect, signal, progress);
    else if (custom) result = tool(next, s, custom);
    else if (channel) result = channelEdit(next, text)!;
    else if (direct)
      result = exactTools[text.toLowerCase()]
        ? tool(next, s, exactTools[text.toLowerCase()])
        : command(next, text, s);
    else {
      const h = hits.shift()!;
      if (h.score < 0.43 || h.margin < 0.025 || h.key === "reject")
        throw Error(
          "I could not match “" +
            text +
            "” reliably. Try a more specific change.",
        );
      result = tool(next, s, h.key);
    }
    if (JSON.stringify(next) === JSON.stringify(result[0])) {
      edits.push("Already applied · " + text);
      continue;
    }
    if (
      next.shots.some(
        (x) => x.mask && !result[0].shots.some((y) => y.id === x.id && y.mask),
      ) &&
      mask?.task !== "remove"
    )
      throw Error(
        "This would discard a mask. Lock the masked shot or remove its mask first.",
      );
    next = result[0];
    edits.push(...result[1].split("\n"));
  }
  if (JSON.stringify(next) === JSON.stringify(p))
    throw Error("Those settings are already applied.");
  return {
    base: p,
    next,
    edits,
    semantic: !!semantic.length,
    focus: next.shots.find((x) => x.id === focusId)?.start,
  };
}
