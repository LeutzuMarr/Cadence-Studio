import { balance, looks, neutral } from "./grade.ts";
import { defaultFraming, defaultTone, editShot, moveShot } from "./shot.ts";
import type { Plan, Shot } from "./types";
export const examples = {
  polish: [
    "give this film a polished professional finish",
    "make the whole video clean balanced and cinematic",
    "make it look professional",
  ],
  match: [
    "even out the brightness between clips",
    "balance the exposure across all shots",
    "make the lighting more consistent",
  ],
  push: [
    "slowly push in on this shot",
    "add a subtle zoom towards the subject",
    "make the camera slowly move closer",
  ],
  reveal: ["ease out to reveal the scene", "slowly zoom out on this shot"],
  brighten: [
    "this shot looks too dark lift the exposure",
    "make this shot brighter",
  ],
  monoShot: [
    "make this shot black and white",
    "remove all the color from this shot",
  ],
  social: [
    "prepare the film for a vertical reel",
    "make a clean vertical short for TikTok",
  ],
  reject: [
    "erase a logo or unwanted object",
    "generate new footage",
    "lip sync a person",
    "add music from the internet",
    "change the weather",
    "make a 3D animation",
    "remove background noise",
    "add a new character",
    "change playback speed",
    "translate the dialogue",
    "track a specific face",
  ],
};
export function creativeIntent(query: string) {
  const text = query
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\b(shot|scene|clip|cadrul|clipul|scena)\s*#?\d+\b/g, "")
    .trim()
    .replace(/[.!?]+$/, "");
  if (/\b(not|don't|never|nu|non|except|without)\b/.test(text)) return;
  if (
    /^(?:please |te rog )?(?:make (?:it|this|the video) (?:look )?(?:professional|polished)|polish(?: the film)?|finiseaza(?: filmul| montajul)?|fa(?:-l| clipul| filmul)?(?: sa arate)? (?:mai )?(?:profi|profesional)|rendilo professionale)$/.test(
      text,
    )
  )
    return "polish";
  if (
    /^(?:match exposure(?: across shots)?|balance exposure|uniformizeaza (?:lumina|expunerea)|egalizeaza expunerea|uniforma l'esposizione)$/.test(
      text,
    )
  )
    return "match";
  if (
    /^(?:slow (?:zoom|push) in|zoom in lent|apropie lent|zoom in|push in|avvicina lentamente)$/.test(
      text,
    )
  )
    return "push";
  if (/^(?:slow zoom out|zoom out lent|zoom out|departeaza lent)$/.test(text))
    return "reveal";
  if (/^(?:make brighter|brighten|lumineaza|schiarisci)$/.test(text))
    return "brighten";
  if (/^(?:black and white|alb.negru|bianco e nero|monochrome)$/.test(text))
    return "monoShot";
  if (
    /^(?:vertical reel|reel vertical|pregateste pentru (?:reels|tiktok)|reel verticale)$/.test(
      text,
    )
  )
    return "social";
  if (/^(?:flip horizontally|mirror|oglindeste|specchia)$/.test(text))
    return "flip";
  if (/^(?:move to (?:the )?start|use as opener|muta la inceput)$/.test(text))
    return "open";
  if (
    /^(?:warm (?:film|look|grade)|da-i un ton cald|ton cald|culori calde|toni caldi|amber)$/.test(
      text,
    )
  )
    return "amber";
  if (
    /^(?:cool (?:film|look|grade)|ton rece|culori reci|toni freddi|coastal)$/.test(
      text,
    )
  )
    return "coastal";
  if (/^(?:reset grade|reseteaza gradarea|reset colore)$/.test(text))
    return "reset";
}
export function creativeEdit(
  p: Plan,
  s: Shot,
  key: string,
): [Plan, string] | undefined {
  const i = p.shots.indexOf(s),
    name = "Shot " + (i + 1) + " · ";
  const f = s.framing ?? defaultFraming,
    tone = s.tone ?? defaultTone;
  if (key === "match" || key === "polish" || key === "social") {
    if (p.shots.every((x) => x.locked))
      throw Error("Unlock a shot before balancing exposure.");
    const n = balance(p);
    const changes = [
      "Match exposure · " +
        p.shots.filter((x) => !x.locked).length +
        " unlocked shots (replace exposure, ±0.55 EV)",
    ];
    if (key !== "match") {
      n.grade = looks.Film;
      n.style = {
        ...p.style,
        grain: Math.min(8, p.style.grain),
        transition: "fade",
      };
      changes.push(
        "Film grade · subtle warmth, soft highlights and vignette",
        "Cap grain at 8 · frame dissolves",
      );
      if (key === "social") {
        n.format = "9:16";
        n.style.placement = "center";
        changes.push("Portrait 9:16 · captions at center");
      }
    }
    return [n, changes.join("\n")];
  }
  if (key === "amber" || key === "coastal" || key === "reset") {
    const look =
      key === "amber" ? "Amber" : key === "coastal" ? "Coastal" : "Neutral";
    return [{ ...p, grade: looks[look] }, "Whole film · " + look + " grade"];
  }
  if (key === "open")
    return [i ? moveShot(p, i, 0) : p, name + "Move to opening"];
  if (key === "flip")
    return [
      editShot(p, i, { framing: { ...f, flip: !f.flip } }),
      name + "Toggle horizontal mirror",
    ];
  if (key === "push" || key === "reveal") {
    const start = { ...f.start, zoom: key === "push" ? 1 : 1.16 },
      end = { ...f.start, zoom: key === "push" ? 1.16 : 1 };
    return [
      editShot(p, i, { framing: { ...f, start, end } }),
      name + "Replace motion · " + start.zoom + "× → " + end.zoom + "×",
    ];
  }
  if (key === "brighten" || key === "monoShot") {
    const next =
      key === "brighten"
        ? { ...tone, exposure: Math.min(1, tone.exposure + 0.25) }
        : { ...tone, saturation: 0 };
    return [
      editShot(p, i, { tone: next }),
      name +
        (key === "brighten"
          ? "Exposure → " + next.exposure.toFixed(2) + " EV"
          : "Saturation → 0% before grade"),
    ];
  }
}
export function channelEdit(p: Plan, text: string): [Plan, string] | undefined {
  const m = text
    .toLowerCase()
    .match(
      /^(?:set )?(shadows|midtones|highlights|temperature|tint|fade|vignette|umbre|tonuri medii|lumini|temperatura|vinieta)(?: to)? ([+-]?\d+)%?$/,
    );
  if (!m) return;
  const alias: Record<string, string> = {
    umbre: "shadows",
    "tonuri medii": "midtones",
    lumini: "highlights",
    temperatura: "temperature",
    vinieta: "vignette",
  };
  const channel = (alias[m[1]] ?? m[1]) as keyof typeof neutral;
  const min = channel === "vignette" || channel === "fade" ? 0 : -100;
  if (+m[2] < min || +m[2] > 100)
    throw Error("Use a value between " + min + " and 100.");
  const grade = p.grade ?? neutral;
  return [
    { ...p, grade: { ...grade, [channel]: +m[2] } },
    "Film " + channel + " · " + grade[channel] + " → " + +m[2],
  ];
}
