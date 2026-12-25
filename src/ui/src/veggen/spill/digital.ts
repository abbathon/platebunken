/**
 * A digital clock for a question in Klokka: seven-segment digits on a small dark display.
 *
 * She reads the time off a thing that looks like the clock on an oven or a train, not off a line of
 * text (owner, 2026-12-25). Where she is to write the time herself the display starts empty and her
 * keys light it, so "1530" is seen to be 15:30 before she answers.
 */
const LIT: Record<string, string> = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g", " ": "" };
const SEG: Record<string, string> = {
  a: "M7 4H17", b: "M20 7V19", c: "M20 25V37", d: "M7 40H17", e: "M4 25V37", f: "M4 7V19", g: "M7 22H17",
};
const AT = [0, 30, 72, 102];

const digit = (ch: string, i: number): string =>
  `<g transform="translate(${AT[i]} 0)" data-digit="${ch}">${Object.entries(SEG).map(([s, d]) => `<path d="${d}" data-seg="${s}"${(LIT[ch] ?? "").includes(s) ? " data-lit" : ""}/>`).join("")}</g>`;

/** The four places of "15:30": what is not there yet is blank. */
const places = (t: string): string[] => { const [h = "", m = ""] = t.split(":"); return [...h.padStart(2, " ").slice(-2), ...m.padEnd(2, " ").slice(0, 2)]; };

/** A clock that shows this time. `live`: the one she fills in, empty until she types. */
export function digitalClock(time: string, live = false): string {
  return `<svg class="sp-dig" viewBox="-12 -10 150 64" role="img" aria-label="${live ? "Digital klokke, tom" : `Digital klokke som viser ${time}`}"${live ? " data-sp-live" : ""}>
    <rect x="-12" y="-10" width="150" height="64" rx="12" class="sp-dig__body"/>${places(live ? "" : time).map(digit).join("")}
    <g class="sp-dig__colon"><circle cx="63" cy="14" r="3"/><circle cx="63" cy="30" r="3"/></g></svg>`;
}

/**
 * What the display shows for what she has typed so far. "9:10", "09.10" and "0910" are all ways to
 * write a time (games.ts, `typed`): with a mark between, the mark decides; without one, the first two
 * digits are the hour if a day has that hour, else the first alone.
 */
export function shownFor(input: string): string {
  const s = input.trim(), cut = /^(\d{1,2})\s*[:. ]\s*(\d{0,2})/.exec(s);
  if (cut) return `${cut[1]}:${cut[2]}`;
  const d = s.replace(/\D/g, "").slice(0, 4);
  const h = d.length <= 2 ? d : Number(d.slice(0, 2)) <= 23 ? d.slice(0, 2) : d.slice(0, 1);
  return `${h}:${d.slice(h.length, h.length + 2)}`;
}

/** Light the empty display with this time. The segments fade over by themselves (style.css). */
export function lightLive(root: ParentNode, time: string): void {
  const svg = root.querySelector<SVGElement>("[data-sp-live]");
  if (!svg) return;
  const at = places(time);
  svg.querySelectorAll<SVGElement>("[data-digit]").forEach((g, i) => {
    g.dataset.digit = at[i]!;
    g.querySelectorAll<SVGElement>("[data-seg]").forEach((p) => p.toggleAttribute("data-lit", (LIT[at[i]!] ?? "").includes(p.dataset.seg!)));
  });
  svg.setAttribute("aria-label", time.replace(/\D/g, "") ? `Digital klokke som viser ${time}` : "Digital klokke, tom");
}
