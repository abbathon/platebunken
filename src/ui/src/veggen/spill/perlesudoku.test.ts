/** Perlesudoku: every stored board has one answer and needs no guessing, proved here with a solver of its own; and what the page says is true. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, rng, roundLine } from "./engine.ts";
import { BRETT } from "./perlesudokubrett.ts";
import { clash, clashLine, dealt, form, nextStep, perlesudoku, PERLER, whyLine, type Data, startAt } from "./perlesudoku.ts";

const nums = (s: string) => Array.from(s, (c) => (c === "." ? 0 : Number(c)));
const width = (b: readonly number[]) => Math.sqrt(b.length);

// ── a solver that shares nothing with the game ──────────────────────
/** Do two squares see each other? Boxes are two rows high, and two or three wide. */
function sees(n: number, a: number, b: number): boolean {
  const [r1, c1, r2, c2] = [Math.floor(a / n), a % n, Math.floor(b / n), b % n], w = n === 4 ? 2 : 3;
  return a !== b && (r1 === r2 || c1 === c2 || (r1 >> 1 === r2 >> 1 && Math.floor(c1 / w) === Math.floor(c2 / w)));
}
const fits = (b: readonly number[], c: number, v: number) => !b[c] && !b.some((x, i) => x === v && sees(width(b), i, c));
/** Every answer of a board, by trying: stops at two. */
function answers(b: number[], found: string[] = []): string[] {
  const c = b.indexOf(0);
  if (c < 0) { found.push(b.join("")); return found; }
  for (let v = 1; v <= width(b) && found.length < 2; v++) if (fits(b, c, v)) { b[c] = v; answers(b, found); b[c] = 0; }
  return found;
}
/** The rows, the columns and the boxes, as lists of squares. */
function lines(n: number): { box: boolean; cells: number[] }[] {
  const all = Array.from({ length: n * n }, (_, i) => i), w = n === 4 ? 2 : 3, out: { box: boolean; cells: number[] }[] = [];
  for (let k = 0; k < n; k++) {
    out.push({ box: false, cells: all.filter((c) => Math.floor(c / n) === k) }, { box: false, cells: all.filter((c) => c % n === k) });
    out.push({ box: true, cells: all.filter((c) => (c % n) / w >= k % (n / w) && (c % n) / w < (k % (n / w)) + 1 && Math.floor(c / n / 2) === Math.floor(k / (n / w))) });
  }
  return out;
}
/** Solved by the simple steps alone, the easiest first (note 30 §6.2): how many of each it took, or null when they are not enough. `most` is the hardest step allowed. */
function simple(start: readonly number[], most: 2 | 4): { board: string; steps: number[] } | null {
  const b = [...start], n = width(b), ls = lines(n), steps = [0, 0, 0, 0], v = Array.from({ length: n }, (_, i) => i + 1);
  while (b.includes(0)) {
    let hit: [number, number, number] | null = null;
    const only = (box: boolean | null, last: boolean, kind: number) => { for (const l of ls) for (const x of v) { if (hit || (box !== null && l.box !== box) || l.cells.some((c) => b[c] === x)) continue; const at = l.cells.filter((c) => fits(b, c, x)); if (at.length === 1 && (!last || l.cells.filter((c) => !b[c]).length === 1)) hit = [at[0], x, kind]; } };
    only(null, true, 0);
    if (!hit) only(true, false, 1);
    if (!hit && most === 4) only(false, false, 2);
    if (!hit && most === 4) b.forEach((x, c) => { const can = v.filter((y) => fits(b, c, y)); if (!hit && !x && can.length === 1) hit = [c, can[0], 3]; });
    if (!hit) return null;
    const [c, x, kind] = hit as [number, number, number];
    b[c] = x;
    steps[kind]++;
  }
  return { board: b.join(""), steps };
}

const LEVELS = [{ level: 1, n: 4, given: 7, least: 20, most: 2 }, { level: 2, n: 6, given: 14, least: 30, most: 2 }, { level: 3, n: 6, given: 10, least: 30, most: 4 }] as const;

test("every stored board has exactly one answer, the one beside it, and is solved without guessing", () => {
  for (const l of LEVELS) {
    assert.ok(BRETT[l.level].length >= l.least, `level ${l.level}: ${BRETT[l.level].length}`);
    for (const line of BRETT[l.level]) {
      const [given, answer] = line.split(" ");
      assert.match(line, l.n === 4 ? /^[.1-4]{16} [1-4]{16}$/ : /^[.1-6]{36} [1-6]{36}$/);
      assert.equal(nums(given).filter(Boolean).length, l.given, line);
      assert.equal(new Set(nums(given).filter(Boolean)).size, l.n, `every colour is there from the start: ${line}`);
      assert.deepEqual(answers(nums(given)), [answer], line);
      const s = simple(nums(given), l.most);
      assert.equal(s?.board, answer, line);
      if (l.level === 3) assert.ok(s!.steps[2] + s!.steps[3] > 0, `level 3 asks for one step more than level 2: ${line}`);
    }
  }
});

/** The same for a board and all its turned, mirrored and recoloured selves. */
function face(b: readonly number[]): string {
  const n = width(b), seen: string[] = [];
  for (const [down, across, side] of [[0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 1, 0], [0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 1]]) {
    if (side && n === 6) continue;
    const name = new Map<number, number>();
    seen.push(b.map((_, c) => { let y = Math.floor(c / n), x = c % n; if (side) [y, x] = [x, y]; const v = b[(down ? n - 1 - y : y) * n + (across ? n - 1 - x : x)]; if (v && !name.has(v)) name.set(v, name.size + 1); return v ? name.get(v) : 0; }).join(""));
  }
  return seen.sort()[0];
}
test("no two stored boards of a level are the same one turned, mirrored or recoloured", () => {
  for (const { level } of LEVELS) assert.equal(new Set(BRETT[level].map((l) => face(nums(l.split(" ")[0])))).size, BRETT[level].length);
});

test("the seed turns, mirrors and recolours a board, and it still has one answer and needs no guessing", () => {
  for (const { level, most } of LEVELS) {
    for (const line of BRETT[level]) {
      const mine = face(nums(line.split(" ")[0])), looks = new Set<string>();
      for (let seed = 1; seed <= 60; seed++) {
        const { given, answer } = dealt(line, rng(seed));
        looks.add(given.join(""));
        assert.equal(face(given), mine);
        if (seed > 3) continue;
        assert.deepEqual(answers([...given]), [answer.join("")]);
        assert.equal(simple(given, most)?.board, answer.join(""));
      }
      assert.ok(looks.size > (level === 1 ? 40 : 57), `${line}: ${looks.size} looks`);
    }
    const met = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) met.add((perlesudoku.make(level, rng(seed)) as { answer: string }).answer);
    // Four colours on sixteen squares have only 288 finished boards, so on level 1 the answer comes again now and then. Not on the big ones.
    assert.ok(met.size > (level === 1 ? 120 : 198), `level ${level}: ${met.size} of 200 boards`);
  }
});

test("a finished board is right; one she gave up is not, whatever she had laid", () => {
  assert.deepEqual([roundLine(1, 1), roundLine(0, 1)], ["Du klarte det på egen hånd.", "Denne gangen fikk du hjelp med svaret."]);
  for (const { level, n } of LEVELS) {
    const q = perlesudoku.make(level, rng(5));
    assert.ok(q.kind === "board");
    const d = q.data as Data;
    assert.deepEqual([d.level, d.n, d.given.length], [level, n, n * n]);
    assert.ok(check(q, q.answer));
    assert.ok(!check(q, d.given.join("")));
    d.given.forEach((v, c) => assert.ok(!v || v === Number(q.answer[c])));
  }
});

test("«Vis meg hvor» always has something to show, and what it says is true", () => {
  const said = new Set<string>();
  for (const { level, n } of LEVELS) for (const line of BRETT[level]) {
    const f = form(n), [given, answer] = line.split(" ").map(nums), r = rng(level), b = [...given];
    while (b.includes(0)) {
      const near = r.int(0, n * n - 1), s = nextStep(f, b, near)!;
      assert.ok(s, line);
      assert.equal(s.bead, answer[s.cell], "the only bead it can be");
      said.add(s.how + (s.unit?.kind ?? ""));
      if (s.how === "siste") assert.deepEqual(s.unit!.cells.filter((c) => !b[c]), [s.cell]);
      if (s.how === "plass") {
        const rest = s.unit!.cells.filter((c) => !b[c] && c !== s.cell);
        assert.ok(rest.length && rest.every((c) => s.because.some((x) => sees(n, x, c))));
        assert.ok(s.because.every((x) => b[x] === s.bead));
      }
      if (s.how === "perle") assert.deepEqual([...s.because.map((x) => b[x]), s.bead].sort(), Array.from({ length: n }, (_, i) => i + 1));
      // Half the time she lays another one that is right, and not the one it showed.
      const free = b.flatMap((v, c) => (v ? [] : [c])), c = r.next() < 0.5 ? s.cell : r.pick(free);
      b[c] = answer[c];
    }
    assert.equal(nextStep(f, b), null);
  }
  assert.ok(["sisteraden", "sistekolonnen", "sisteboksen", "plassboksen"].every((k) => said.has(k)), [...said].join(" "));
  // The last kind of step hardly ever comes first on the stored boards, so it is asked for here: five colours meet in the corner square.
  const few = Array<number>(36).fill(0);
  [few[3], few[4], few[5], few[12], few[24]] = [1, 2, 3, 4, 5];
  assert.deepEqual(nextStep(form(6), few), { cell: 0, bead: 6, how: "perle", unit: null, because: [3, 4, 5, 12, 24] });
  const f = form(6), at = (kind: string) => f.units.find((u) => u.kind === kind)!;
  assert.equal(whyLine({ cell: 0, bead: 4, how: "siste", unit: at("raden"), because: [] }), "I denne raden mangler bare gul.");
  assert.equal(whyLine({ cell: 0, bead: 1, how: "plass", unit: at("boksen"), because: [] }), "Dette er den eneste ruta i boksen som kan ha en rød perle.");
  assert.equal(whyLine({ cell: 0, bead: 6, how: "perle", unit: null, because: [] }), "Bare oransje kan ligge her, for alle de andre fargene er brukt i raden, kolonnen eller boksen.");
});

test("a bead that breaks a rule: which rules, and which beads it meets", () => {
  const f = form(6), b = Array<number>(36).fill(0);
  b[0] = 1; b[4] = 1; // the same row, not the same box
  assert.deepEqual(clash(f, b, 4), { kinds: ["raden"], twins: [0] });
  b[4] = 0; b[24] = 1;
  assert.deepEqual(clash(f, b, 24), { kinds: ["kolonnen"], twins: [0] });
  b[24] = 0; b[8] = 1;
  assert.deepEqual(clash(f, b, 8), { kinds: ["boksen"], twins: [0] });
  b[8] = 2;
  assert.deepEqual(clash(f, b, 8), { kinds: [], twins: [] });
  assert.deepEqual(clash(f, b, 9), { kinds: [], twins: [] }, "an empty square meets nothing");
  assert.equal(clashLine(1, ["raden"]), "Det er allerede en rød perle i raden.");
  assert.equal(clashLine(2, ["raden", "boksen"]), "Det er allerede en blå perle i raden og boksen.");
  assert.equal(clashLine(5, ["raden", "kolonnen", "boksen"]), "Det er allerede en lilla perle i raden, kolonnen og boksen.");
});

test("a big board she left half done is the one she gets next; a small or a broken one is not", () => {
  const store = new Map<string, string>(), had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } });
  try {
    assert.equal(perlesudoku.seed!(2, 9), 9);
    store.set("veggen.spill.perlesudoku.2", JSON.stringify({ seed: 5, answer: "x", beads: "1".repeat(36) }));
    assert.equal(perlesudoku.seed!(2, 9), 5);
    assert.equal(perlesudoku.seed!(3, 9), 9);
    for (const bad of ["", "null", "{", '{"seed":5}', '{"seed":5,"beads":"12"}']) { store.set("veggen.spill.perlesudoku.2", bad); assert.equal(perlesudoku.seed!(2, 9), 9, bad); }
  } finally { if (had) Object.defineProperty(globalThis, "localStorage", had); else delete (globalThis as { localStorage?: unknown }).localStorage; }
});

// ── the colours ─────────────────────────────────────────────────────
const lin = (h: string) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
test("the number on a bead can be read, and no two beads look alike to a colour-blind eye", () => {
  const light = (h: string) => { const [r, g, b] = lin(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05; };
  for (const p of PERLER) assert.ok(Math.max(light(p.b), light(p.ink)) / Math.min(light(p.b), light(p.ink)) >= 4.5, p.name);
  // How the colours look with one kind of cone missing (Machado and others 2009), and how far apart they are then (OKLab).
  const EYES = { all: [1, 0, 0, 0, 1, 0, 0, 0, 1], noRed: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998], noGreen: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881], noBlue: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039] };
  const lab = (c: number[], m: number[]) => {
    const [r, g, b] = [0, 1, 2].map((i) => Math.min(1, Math.max(0, m[i * 3] * c[0] + m[i * 3 + 1] * c[1] + m[i * 3 + 2] * c[2])));
    const [l, a, s] = [Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)];
    return [0.2105 * l + 0.7936 * a - 0.0041 * s, 1.978 * l - 2.4286 * a + 0.4506 * s, 0.0259 * l + 0.7828 * a - 0.8087 * s];
  };
  for (const [eye, m] of Object.entries(EYES)) for (const [i, p] of PERLER.entries()) for (const q of PERLER.slice(i + 1)) {
    const a = lab(lin(p.b), m), b = lab(lin(q.b), m), far = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    assert.ok(far > 0.1, `${p.name} and ${q.name}, ${eye}: ${far.toFixed(3)}`);
  }
});

test("a board she comes back to has a square to start in, also when it is full and not right", () => {
  const given = [1, 0, 0, 2];
  assert.equal(startAt(given, [1, 3, 0, 2]), 2);
  assert.equal(startAt(given, [1, 3, 3, 2]), 1, "full: a bead of hers, never one that lies fast, and never nowhere");
});
