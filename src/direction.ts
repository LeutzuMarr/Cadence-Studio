import { isTextEdit, normalizeEdit } from "./commands.ts";
import type { Plan } from "./types";

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const nouns =
  "shots?|scenes?|clips?|cadrul|cadru|cadre(?:le)?|clipul|clipuri(?:le)?|scena|scenele|inquadratur[ae]";
const lead =
  "(?:(?:on|in|for|to|of|pe|la|din|pentru|su|sulla|sulle|nelle|alla|alle|nel|nella) )?(?:(?:the|le|il) )?";
const numbered = new RegExp(
  "\\b" +
    lead +
    "(?:" +
    nouns +
    ")\\s*#?(\\d+(?:\\s*(?:(?:[-–—]|to|through|pana la|la|a|fino a)|(?:&|,|and|si|e))\\s*(?:(?:" +
    nouns +
    ")\\s*)?#?\\d+)*)\\b",
  "g",
);
const ordinal = new RegExp(
  "\\b" +
    lead +
    "(second|third|fourth|fifth|al doilea|al treilea|al patrulea|al cincilea|seconda|terza|quarta|quinta) (?:shot|scene|clip|cadru|inquadratura)\\b",
  "g",
);
const captionPrefix =
  /^(?:(?:add|set|change|put) (?:a )?(?:caption|text)|caption|text|(?:adauga )?(?:subtitrare|text)|(?:aggiungi )?(?:sottotitolo|testo)) (.+)$/;
function targetedCaption(s: string) {
  const at = s.indexOf(":");
  if (at < 0) return;
  const phrase = fold(s.slice(0, at)).match(captionPrefix);
  if (!phrase) return;
  return { where: phrase[1], label: s.slice(at + 1).trim() };
}
const special = new RegExp(
  "\\b" +
    lead +
    "(first (?:shot|clip|scene)|last (?:shot|clip|scene)|primul (?:cadru|clip)|ultimul (?:cadru|clip)|prima inquadratura|ultima inquadratura|this (?:shot|clip|scene)|acest cadru|questa inquadratura|(?:all |every )?(?:unlocked (?:shots?|clips?))|(?:all|every) (?:shots?|clips?)|toate (?:cadrele|clipurile)(?: deblocate)?|tutte le inquadrature(?: sbloccate)?|selected shots|the selection|selection|selectie|selectia|selezione|same source|aceeasi sursa|stessa sorgente)\\b",
  "g",
);
const clock =
  /\b(?:at|la|a) (\d+(?:[.,]\d+)?)\s*(?:s|sec|seconds?|secunde?|second[io])\b/g;
export const rangeLabel = (indexes: number[]) => {
  const groups: string[] = [];
  for (let i = 0; i < indexes.length; i++) {
    const start = indexes[i] + 1;
    while (indexes[i + 1] === indexes[i] + 1) i++;
    groups.push(
      start === indexes[i] + 1 ? String(start) : start + "–" + (indexes[i] + 1),
    );
  }
  return (indexes.length === 1 ? "Shot " : "Shots ") + groups.join(", ");
};

// Text after a caption/title colon is literal. Quoting it also allows another
// instruction on the same line, even if the label contains punctuation or numbers.
export function instructions(input: string) {
  if (/[\u0000-\u0008\u000b-\u001f]/.test(input))
    throw Error("Use plain text.");
  const labels: string[] = [];
  const escaped = input.replace(/"([^"]*)"|“([^”]*)”|„([^”"]*)[”"]/g, (s) => {
    labels.push(s.slice(1, -1));
    return "\u0001" + (labels.length - 1) + "\u0002";
  });
  if (/["“”„]/.test(escaped))
    throw Error("Close the quotation marks around your text.");
  const lines = escaped.split(/\s*[;\n]+\s*/).filter((x) => x.trim());
  const parts = lines.flatMap((line) => {
    if ((isTextEdit(line) || targetedCaption(line)) && !line.includes("\u0001"))
      return [line];
    return (
      line
        .replace(/(\d),\s+(?:and|și|si|e)\s+(?=#?\d+\b)/gi, "$1 & ")
        .replace(
          /^(on (?:shots?|clips?) [\d #–—-]+(?:to \d+)?|pe (?:cadrele|cadrul) [\d #–—-]+|sulle inquadrature [\d #–—-]+),\s+/i,
          "$1: ",
        )
        .replace(
          /black and white|alb (?:și|si) negru|bianco e nero/gi,
          "monochrome",
        )
        .replace(/ease in and out/gi, "smooth")
        .replace(/clean(?:,)? and cinematic/gi, "clean cinematic")
        .replace(/clean balanced and cinematic/gi, "clean balanced cinematic")
        .replace(
          /(mask (?:the )?subject|mascheaz[ăa] subiectul|maschera il soggetto) (?:and|si|și|e) (blur (?:the )?background|blureaz[ăa] fundalul|sfoca lo sfondo)/gi,
          "Blur background",
        )
        // Keep numbered lists together, including "shots 1, 3 and 5".
        .replace(
          new RegExp(
            "(\\d)(?:,\\s+|\\s+(?:and|și|si|e)\\s+)(?=(?:(?:" +
              nouns +
              ")\\s*)?#?\\d+\\b)",
            "gi",
          ),
          "$1 & ",
        )
        .split(
          /(?:,\s+(?!(?:and|then|și|si|apoi|e)\s)|,?\s+(?:and(?: then)?|then|si|și|apoi|e(?: poi)?)\s+)/i,
        )
    );
  });
  if (!parts.length || parts.length > 4)
    throw Error("Try one to four changes at a time.");
  return parts.map((part) => {
    const clean = part
      .trim()
      .replace(
        /^(?:can you |could you |would you |poți să |poti sa |puoi )?(?:please |te rog |per favore )?/i,
        "",
      );
    const text = normalizeEdit(clean);
    if (isTextEdit(text) || targetedCaption(text)) {
      if (
        text.includes("\u0001") &&
        !/^[^\u0001]*\u0001\d+\u0002[.!?]?$/.test(text)
      )
        throw Error(
          "Put instructions after the quoted text in a separate step.",
        );
      return text.replace(
        /\u0001(\d+)\u0002[.!?]?/g,
        (_, i) => '"' + labels[+i] + '"',
      );
    }
    if (text.includes("\u0001"))
      throw Error("Use Caption: or Title: before quoted text.");
    return fold(text).replace(/[.!?]+$/, "");
  });
}

function parseNumbers(spec: string, length: number) {
  const indices = new Set<number>();
  for (const piece of spec
    .replace(new RegExp("\\b(?:" + nouns + ")\\b|#", "g"), "")
    .split(/\s*(?:&|,|and|si|e)\s*/)) {
    const nums = piece.match(/\d+/g)?.map(Number) ?? [];
    const [a, b = a] = nums;
    if (nums.length < 1 || nums.length > 2 || a < 1 || b < a || b > length)
      throw Error("Choose shots from 1 to " + length + " in ascending ranges.");
    for (let n = a; n <= b; n++) indices.add(n - 1);
  }
  return [...indices].sort((a, b) => a - b);
}
export function scope(
  p: Plan,
  index: number,
  selection: number[],
  request: string,
): { text: string; targets?: number[] } {
  const caption = targetedCaption(request);
  if (caption) {
    const place = scope(p, index, selection, "mark " + caption.where);
    if (place.text !== "mark" || !place.targets || place.targets.length !== 1)
      throw Error(
        "Name one shot before the colon. Try “Caption on shot 2: Hello”.",
      );
    return { text: "Add caption: " + caption.label, targets: place.targets };
  }
  if (isTextEdit(request)) {
    if (
      /^(?:(?:add|set|change|put) )?(?:a )?(?:caption|text|title) (?:on |at |for )?(?:shot|scene|clip) #?\d/i.test(
        request,
      )
    )
      throw Error(
        "For literal text use a colon. Try “Caption on shot 2: Hello”.",
      );
    return { text: request };
  }
  let targets: number[] | undefined;
  const collect = (ids: number[]) => {
    if (targets) throw Error("Use one target per change, such as shots 2–4.");
    if (!ids.length)
      throw Error("No matching shots. Check the selection and locks.");
    targets = ids;
    return " ";
  };
  const filter = (match: (i: number) => boolean) =>
    p.shots.flatMap((_, i) => (match(i) ? [i] : []));
  const body = request
    .replace(numbered, (_, spec) => collect(parseNumbers(spec, p.shots.length)))
    .replace(ordinal, (_, value) => {
      const order = /second|doilea/.test(value)
        ? 2
        : /third|treilea|terza/.test(value)
          ? 3
          : /fourth|patrulea|quarta/.test(value)
            ? 4
            : 5;
      return collect(parseNumbers(String(order), p.shots.length));
    })
    .replace(special, (_, what: string) => {
      if (/^(first|prim)/.test(what)) return collect([0]);
      if (/^(last|ultim)/.test(what)) return collect([p.shots.length - 1]);
      if (/^(this|acest|questa)/.test(what)) return collect([index]);
      if (/select|selez/.test(what)) return collect(selection);
      if (/source|sursa|sorgente/.test(what))
        return collect(
          filter((i) => p.shots[i].clipId === p.shots[index].clipId),
        );
      if (/unlocked|deblocate|sbloccate/.test(what))
        return collect(filter((i) => !p.shots[i].locked));
      return collect(filter(() => true));
    })
    .replace(clock, (_, raw) => {
      const time = Number(raw.replace(",", "."));
      return collect(
        filter((i) => p.shots[i].start <= time && time < p.shots[i].end),
      );
    });
  const text = normalizeEdit(
    body
      .replace(/\s+/g, " ")
      .replace(/^[\s:,]+|[\s:,]+$/g, "")
      .trim(),
  ).toLowerCase();
  if (
    !text ||
    /\b(?:shots?|clips?|scenes?|cadrele|cadrul|inquadratur[ae])\s*(?:#|[-+]?\d)|\b(?:first|last|second|third|fourth|fifth|next|previous|primul|ultimul|urmatorul|al doilea)\s+(?:shot|clip|scene|cadru)\b|\b(?:shots|clips|cadrele)\s+(?:one|two|three|all)\b/.test(
      text,
    )
  )
    throw Error(
      "Give a shot number or a range, for example “Pan right on shots 2–4”.",
    );
  return { text, targets };
}
