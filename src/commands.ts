// Explicit Italian/Romanian command aliases. MiniLM is still an English
// semantic model; unknown non-English text is not silently translated.
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
export function normalizeEdit(input: string): string {
  const q = input.trim();
  const colon = q.indexOf(":");
  if (colon >= 0) {
    const prefix = fold(q.slice(0, colon));
    const label = q.slice(colon + 1).trim();
    if (
      /^(?:adauga subtitrare|subtitrare|adauga text|aggiungi sottotitolo|sottotitolo|aggiungi testo)$/.test(
        prefix,
      )
    )
      return "Add caption: " + label;
    if (/^(?:titlu|schimba titlul|titolo|cambia titolo)$/.test(prefix))
      return "Set title: " + label;
  }
  const l = fold(q);
  let m = l.match(
    /^(?:taie|scurteaza cu|taglia|accorcia di) (\d+(?:[.,]\d+)?) (?:secunde?|second[io]|s)$/,
  );
  if (m) return `Cut ${m[1].replace(",", ".")} seconds`;
  m = l.match(
    /^(inlocuieste|schimba|sostituisci|blocheaza|deblocheaza|blocca|sblocca) (?:cadrul|cadru|clipul|clip|inquadratura|scena) (\d+)$/,
  );
  if (m)
    return `${/^(?:deblocheaza|sblocca)$/.test(m[1]) ? "Unlock" : /^(?:blocheaza|blocca)$/.test(m[1]) ? "Lock" : "Replace"} shot ${m[2]}`;
  m = l.match(
    /^(?:volum(?:ul)?(?: muzic(?:a|ii))?|volume(?: musica)?|set music volume(?: to)?) (\d+(?:[.,]\d+)?)\s*%$/,
  );
  if (m) return `Set music volume to ${m[1].replace(",", ".")}%`;
  m = l.match(/^(?:format|formato|raport)\s+(16:9|9:16|1:1)$/);
  if (m) return `Format ${m[1]}`;
  const exact: Record<string, string> = {
    "mai rapid": "Faster pacing",
    "piu veloce": "Faster pacing",
    "mai lent": "Slower pacing",
    "piu lento": "Slower pacing",
    "culori mai calde": "Warmer colors",
    "colori piu caldi": "Warmer colors",
    "culori mai reci": "Cooler colors",
    "colori piu freddi": "Cooler colors",
    "muzica mai incet": "Lower music",
    "abbassa musica": "Lower music",
    "muzica mai tare": "Raise music",
    "alza musica": "Raise music",
    "ascunde titlul": "Hide title",
    "nascondi titolo": "Hide title",
    "arata titlul": "Show title",
    "mostra titolo": "Show title",
  };
  return Object.hasOwn(exact, l) ? exact[l] : q;
}
export const exactTools: Record<string, string> = {
  "faster pacing": "paceUp",
  "slower pacing": "paceDown",
  "warmer colors": "warm",
  "cooler colors": "cool",
  "lower music": "softer",
  "raise music": "louder",
  "hide title": "hide",
  "show title": "show",
};
export function isTextEdit(q: string) {
  return /^(?:(?:add|set|change|put)?\s*(?:a )?(?:caption|title|text))\b/i.test(
    normalizeEdit(q),
  );
}
