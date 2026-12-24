import { curves, defaultFraming, defaultTone, editShot } from "./shot.ts";
import type { Plan, Shot, Framing } from "./types";

export type Motion =
  "push" | "reveal" | "panLeft" | "panRight" | "tiltUp" | "tiltDown";
export const moves: Record<Motion, string> = {
  push: "Push in",
  reveal: "Pull back",
  panLeft: "Pan left",
  panRight: "Pan right",
  tiltUp: "Tilt up",
  tiltDown: "Tilt down",
};
export function camera(f: Framing, motion: Motion, zoom?: number): Framing {
  const curve = curves.Smooth;
  if (motion === "push" || motion === "reveal") {
    const near = { ...f.start, zoom: zoom ?? 1.16 };
    const far = { ...f.start, zoom: 1 };
    return {
      ...f,
      curve,
      start: motion === "push" ? far : near,
      end: motion === "push" ? near : far,
    };
  }
  const horizontal = motion === "panLeft" || motion === "panRight";
  // A mirrored source reverses screen-space pan direction.
  const forward = horizontal
    ? (motion === "panRight") !== f.flip
    : motion === "tiltDown";
  const point = (v: number) => ({
    zoom: zoom ?? 1.25,
    x: horizontal ? v : 0.5,
    y: horizontal ? 0.5 : v,
  });
  return {
    ...f,
    mode: "manual",
    curve,
    start: point(forward ? 0.18 : 0.82),
    end: point(forward ? 0.82 : 0.18),
  };
}
export function reverseMotion(f: Framing): Framing {
  if (!f.end) return f;
  return {
    ...f,
    start: f.end,
    end: f.start,
    curve: f.curve ? [1 - f.curve[1], 1 - f.curve[0]] : undefined,
  };
}

type Control = { key: string; value?: number };
export function pictureControl(text: string): Control | undefined {
  const q = text
    .toLowerCase()
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(
      /^(?:set |apply |add (?:a )?|seteaza |pune |imposta |fa |make (?:it |them )?)/,
      "",
    )
    .replace(/^(pan|tilt) (?:the camera )?(?:to (?:the )?)?/, "$1 ")
    .replace(/\s+(?:te rog|please|per favore)$/, "");
  const level = q.match(
    /^(exposure|expunere[a]?|esposizione|saturation|saturati[ae]|saturazione|zoom)(?: to| la| a| at| de| pe)?\s*([+-]?(?:\d*\.)?\d+)\s*(ev|%|x|×)?$/,
  );
  if (level) {
    const key =
      level[1] === "zoom"
        ? "zoom"
        : level[1].startsWith("s")
          ? "saturation"
          : "exposure";
    const value =
      Number(level[2]) / (key === "zoom" && level[3] === "%" ? 100 : 1);
    const [min, max, unit] =
      key === "zoom"
        ? ([1, 3, "×"] as const)
        : key === "saturation"
          ? ([0, 200, "%"] as const)
          : ([-1, 1, "EV"] as const);
    if (
      value < min ||
      value > max ||
      (level[3] &&
        !(key === "zoom" ? ["x", "×", "%"] : [unit.toLowerCase()]).includes(
          level[3],
        ))
    )
      throw Error(
        "Set " + key + " between " + min + " and " + max + " " + unit + ".",
      );
    return { key, value };
  }
  const motion = q.match(
    /^(?:(?:slow|slowly|gentle|smooth|subtle|gently) )?(zoom in|zoom out|push in|pull back|pan left|pan right|tilt up|tilt down|panorameaza (?:spre |la )?(?:stanga|dreapta)|panoramica (?:a |verso )?(?:sinistra|destra)|apropie|departeaza|avvicina|allontana)(?: lent| lentamente)?(?:(?: to| la| a)? (\d+(?:\.\d+)?)\s*(%|x|×))?$/,
  );
  if (motion) {
    const label = motion[1];
    const key = /left|stanga|sinistra/.test(label)
      ? "panLeft"
      : /right|dreapta|destra/.test(label)
        ? "panRight"
        : label === "tilt up"
          ? "tiltUp"
          : label === "tilt down"
            ? "tiltDown"
            : /out|back|departeaza|allontana/.test(label)
              ? "reveal"
              : "push";
    const value = motion[2]
      ? +motion[2] / (motion[3] === "%" ? 100 : 1)
      : undefined;
    if (value !== undefined && (value <= 1 || value > 3))
      throw Error("Use a motion zoom above 100% and up to 300%.");
    return { key, value };
  }
  const aliases: [RegExp, string][] = [
    [/^(?:ease in|accelerare|accelera)$/, "Ease in"],
    [/^(?:ease out|decelerare|incetinire|decelera)$/, "Ease out"],
    [
      /^(?:smooth(?: the motion)?|ease in out|ease in and out|miscare lina|movimento fluido)$/,
      "Smooth",
    ],
    [/^(?:linear(?: motion)?|liniar|lineare)$/, "Linear"],
    [
      /^(?:reverse (?:camera )?motion|inverseaza miscarea|inverti movimento)$/,
      "reverseMotion",
    ],
    [
      /^(?:reset (?:frame|framing|crop)|reseteaza incadrarea|ripristina inquadratura)$/,
      "resetFrame",
    ],
    [
      /^(?:reset (?:shot )?colou?r|reseteaza culoarea|ripristina colore)$/,
      "resetTone",
    ],
    [/^(?:darker|darken|dim|intuneca|mai intunecat|scurisci)$/, "darker"],
    [
      /^(?:brighter|brighten|mai luminos|mai luminoase|lumineaza|schiarisci)$/,
      "brighten",
    ],
    [
      /^(?:more vibrant|boost saturation|culori mai vii|colori piu vivaci)$/,
      "vivid",
    ],
    [
      /^(?:desaturate|less saturated|reduce saturation|redu saturatia|riduci saturazione)$/,
      "muted",
    ],
    [/^(?:monochrome|alb[- ]negru|bianco e nero)$/, "monoShot"],
  ];
  const found = aliases.find(([pattern]) => pattern.test(q));
  if (found) return { key: found[1] };
}
export function applyControl(
  p: Plan,
  s: Shot,
  control: Control,
): [Plan, string] | undefined {
  const { key, value } = control,
    f = s.framing ?? defaultFraming,
    tone = s.tone ?? defaultTone,
    index = p.shots.indexOf(s);
  const frame = (
    framing: Framing | undefined,
    label: string,
  ): [Plan, string] => [editShot(p, index, { framing }), label];
  if (Object.hasOwn(moves, key)) {
    const next = camera(f, key as Motion, value);
    return frame(
      next,
      moves[key as Motion] +
        " · Smooth · " +
        next.start.zoom +
        "×" +
        (next.start.zoom === next.end!.zoom
          ? ""
          : " → " + next.end!.zoom + "×"),
    );
  }
  if (
    key === "shotTemp" ||
    key === "shotTint" ||
    key === "shotWarm" ||
    key === "shotCool"
  ) {
    const field = key === "shotTint" ? "tint" : "temperature";
    const v =
      value ??
      Math.min(
        100,
        Math.max(-100, (tone[field] ?? 0) + (key === "shotCool" ? -20 : 20)),
      );
    return [
      editShot(p, index, { tone: { ...tone, [field]: v } }),
      (field === "tint" ? "Tint" : "Temperature") + " offset → " + v,
    ];
  }
  if (key === "resetFrame") return frame(undefined, "Reset framing");
  if (key === "resetTone")
    return [editShot(p, index, { tone: undefined }), "Reset shot color"];
  if (key === "zoom")
    return frame(
      {
        ...f,
        start: { ...f.start, zoom: value! },
        end: undefined,
        curve: undefined,
      },
      "Static crop · " + value + "×",
    );
  if (Object.hasOwn(curves, key) || key === "reverseMotion") {
    if (!f.end) throw Error("Add motion to shot " + (index + 1) + " first.");
    return key === "reverseMotion"
      ? frame(reverseMotion(f), "Reverse camera motion")
      : frame({ ...f, curve: curves[key] }, "Interpolation · " + key);
  }
  if (key === "exposure" || key === "brighten" || key === "darker") {
    const exposure =
      value ??
      Math.min(
        1,
        Math.max(-1, tone.exposure + (key === "darker" ? -0.25 : 0.25)),
      );
    return [
      editShot(p, index, { tone: { ...tone, exposure } }),
      "Exposure → " + exposure + " EV",
    ];
  }
  if (
    key === "saturation" ||
    key === "monoShot" ||
    key === "vivid" ||
    key === "muted"
  ) {
    const saturation =
      value ??
      (key === "monoShot"
        ? 0
        : Math.min(
            200,
            Math.max(0, tone.saturation + (key === "vivid" ? 20 : -20)),
          ));
    return [
      editShot(p, index, { tone: { ...tone, saturation } }),
      "Saturation → " + saturation + "% before grade",
    ];
  }
}
