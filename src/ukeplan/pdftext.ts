/**
 * Positioned text out of a PDF, with nothing but node:zlib.
 *
 * Platebunken has no runtime dependencies (README), and this reads one kind of document: the
 * school's ukeplan, written in Word and saved as PDF every two weeks. So this is a small reader
 * for what such a file holds — objects, compressed object streams, Flate content streams,
 * simple and Type0 fonts with a ToUnicode CMap or WinAnsi — not a general PDF library. It
 * returns every run of text with where it sits on the page, top-down, and the parser
 * (parse.ts) does the rest by position.
 *
 * Unknown structure degrades to less text, never to a throw from deep inside: a document this
 * cannot read gives an empty page, and the parser says it found no plan.
 *
 * It runs in the server that plays the children's music, so it must also come to an end on any
 * input: a file cut off in a stream once kept it reading for ever, and both kiosks stopped
 * (review B5, 2026-12-27). Every loop here goes forward in the file, or is counted against a limit
 * no real plan comes near.
 */
import { inflateSync } from "node:zlib";

/** What two bytes can name: no font has a code or a width past it. */
const CODE_MAX = 0xffff;
/** Entries read from one font's tables. A whole two-byte font is 65,536. */
const TABLE_MAX = 200_000;
/** Values inside values. A plan has five or six. */
const DEPTH_MAX = 64;
/** All the streams of one document, unpacked. A plan is well under one megabyte. */
const BYTES_MAX = 16 * 1024 * 1024;

export interface TextItem {
  page: number;
  /** Left edge and baseline in points, measured from the page's top-left corner. */
  x: number;
  y: number;
  /** Advance width in points, from the font's own widths: what tells a word gap from a kern. */
  w: number;
  size: number;
  bold: boolean;
  text: string;
}

// ── values ──────────────────────────────────────────────────────────
type Ref = { ref: number };
type Name = { name: string };
type Value = number | boolean | null | string | Name | Ref | Value[] | Dict | Op;
type Dict = { dict: Map<string, Value> };
type Op = { op: string };

const isName = (v: unknown): v is Name => typeof v === "object" && v !== null && "name" in v;
const isRef = (v: unknown): v is Ref => typeof v === "object" && v !== null && "ref" in v;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && "dict" in v;
const isOp = (v: unknown): v is Op => typeof v === "object" && v !== null && "op" in v;

const WS = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIM = new Set([..."()<>[]{}/%"].map((c) => c.charCodeAt(0)));

/**
 * One tokenizer for object syntax and content streams alike. Strings come back as "binary"
 * (one char per byte), because a font decides what the bytes mean.
 */
class Lexer {
  pos = 0;
  private depth = 0;
  readonly s: string;
  constructor(s: string) { this.s = s; }

  private skip(): void {
    const s = this.s;
    while (this.pos < s.length) {
      const c = s.charCodeAt(this.pos);
      if (WS.has(c)) this.pos++;
      else if (c === 0x25) { while (this.pos < s.length && s[this.pos] !== "\n" && s[this.pos] !== "\r") this.pos++; }
      else break;
    }
  }

  /** The next value, or an operator word, or undefined at the end. Resolves `n g R`. */
  next(): Value | undefined {
    const v = this.raw();
    if (typeof v === "number" && Number.isInteger(v)) {
      const save = this.pos;
      // Only plain words are looked ahead at: a list after a number would be read twice, and a list
      // in that list four times.
      if (this.digit()) {
        const g = this.raw();
        this.skip();
        if (typeof g === "number" && this.s[this.pos] === "R") {
          const r = this.raw();
          if (isOp(r) && r.op === "R") return { ref: v };
        }
      }
      this.pos = save;
    }
    return v;
  }

  private digit(): boolean {
    this.skip();
    const c = this.s[this.pos];
    return c >= "0" && c <= "9";
  }

  /** A value with values in it. Too deep is no document: the rest is left unread. */
  private inside<T>(read: () => T): T | undefined {
    if (this.depth >= DEPTH_MAX) { this.pos = this.s.length; return undefined; }
    this.depth++;
    try { return read(); } finally { this.depth--; }
  }

  private raw(): Value | undefined {
    this.skip();
    const s = this.s;
    if (this.pos >= s.length) return undefined;
    const c = s[this.pos];
    if (c === "/") {
      let e = ++this.pos;
      while (e < s.length && !WS.has(s.charCodeAt(e)) && !DELIM.has(s.charCodeAt(e))) e++;
      const n = s.slice(this.pos, e).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      this.pos = e;
      return { name: n };
    }
    if (c === "(") return this.literal();
    if (c === "<" && s[this.pos + 1] === "<") {
      this.pos += 2;
      const dict = new Map<string, Value>();
      return this.inside(() => {
        for (;;) {
          this.skip();
          if (s.startsWith(">>", this.pos)) { this.pos += 2; return { dict }; }
          const k = this.next();
          if (k === undefined) return { dict };
          const v = this.next();
          if (isName(k) && v !== undefined) dict.set(k.name, v);
        }
      });
    }
    if (c === "<") {
      const e = s.indexOf(">", this.pos);
      const hex = s.slice(this.pos + 1, e < 0 ? s.length : e).replace(/\s+/g, "");
      this.pos = e < 0 ? s.length : e + 1;
      let out = "";
      for (let i = 0; i < hex.length; i += 2) out += String.fromCharCode(parseInt((hex.slice(i, i + 2) + "0").slice(0, 2), 16));
      return out;
    }
    if (c === "[") {
      this.pos++;
      const arr: Value[] = [];
      return this.inside(() => {
        for (;;) {
          this.skip();
          if (s[this.pos] === "]") { this.pos++; return arr; }
          const v = this.next();
          if (v === undefined) return arr;
          arr.push(v);
        }
      });
    }
    if (c === "]" || c === ">" || c === ")" || c === "{" || c === "}") { this.pos++; return { op: c }; }
    let e = this.pos;
    while (e < s.length && !WS.has(s.charCodeAt(e)) && !DELIM.has(s.charCodeAt(e))) e++;
    if (e === this.pos) e++;
    const w = s.slice(this.pos, e);
    this.pos = e;
    if (/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(w)) return Number(w);
    if (w === "true") return true;
    if (w === "false") return false;
    if (w === "null") return null;
    return { op: w };
  }

  private literal(): string {
    const s = this.s;
    let depth = 1, out = "";
    this.pos++;
    while (this.pos < s.length && depth > 0) {
      const c = s[this.pos++];
      if (c === "\\") {
        if (this.pos >= s.length) break;
        const n = s[this.pos++];
        const map: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" };
        if (n in map) out += map[n];
        else if (n >= "0" && n <= "7") {
          let oct = n;
          while (oct.length < 3 && s[this.pos] >= "0" && s[this.pos] <= "7") oct += s[this.pos++];
          out += String.fromCharCode(parseInt(oct, 8) & 0xff);
        } else if (n === "\r") { if (s[this.pos] === "\n") this.pos++; }
        else if (n !== "\n") out += n;
      } else if (c === "(") { depth++; out += c; }
      else if (c === ")") { if (--depth) out += c; }
      else out += c;
    }
    return out;
  }
}

// ── the document's objects ──────────────────────────────────────────
interface Obj { value: Value; stream?: Buffer }
/** `left`: how much more may be unpacked. */
class Objects extends Map<number, Obj> { left = BYTES_MAX; }

function readObjects(buf: Buffer): Objects {
  const s = buf.toString("latin1");
  const objs = new Objects();
  const re = /(\d{1,10})\s+(\d{1,5})\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const lx = new Lexer(s);
    lx.pos = m.index + m[0].length;
    const value = lx.next();
    if (value === undefined) continue;
    let stream: Buffer | undefined;
    const after = s.slice(lx.pos, lx.pos + 20);
    const sm = /^\s*stream(\r\n|\n|\r)/.exec(after);
    if (sm && isDict(value)) {
      const start = lx.pos + sm[0].length;
      const len = value.dict.get("Length");
      let end = typeof len === "number" ? start + len : -1;
      // /Length is trusted only when "endstream" really follows it (it may be an indirect ref).
      // Nor when it points back, over what has been read.
      if (!(end >= start) || !/^\s*endstream/.test(s.slice(end, end + 16))) end = s.indexOf("endstream", start);
      // No end: the file was cut off here. What there is of the stream is read, and nothing comes after it.
      if (end < 0) end = s.length;
      stream = buf.subarray(start, end);
      re.lastIndex = end;
    } else {
      re.lastIndex = lx.pos;
    }
    objs.set(Number(m[1]), { value, stream });
  }
  // Objects packed in compressed object streams (PDF 1.5+; Word uses them).
  for (const o of [...objs.values()]) {
    if (!isDict(o.value) || !o.stream) continue;
    const t = o.value.dict.get("Type");
    if (!isName(t) || t.name !== "ObjStm") continue;
    const data = decode(o.value, o.stream, objs).toString("latin1");
    const n = Number(o.value.dict.get("N")), first = Number(o.value.dict.get("First"));
    const head = new Lexer(data.slice(0, first));
    for (let i = 0; i < n; i++) {
      const num = head.next(), off = head.next();
      if (num === undefined) break;
      if (typeof num !== "number" || typeof off !== "number" || objs.has(num)) continue;
      const lx = new Lexer(data);
      lx.pos = first + off;
      const v = lx.next();
      if (v !== undefined) objs.set(num, { value: v });
    }
  }
  return objs;
}

function resolve(v: Value | undefined, objs: Objects): Value | undefined {
  for (let i = 0; i < 8 && isRef(v); i++) v = objs.get(v.ref)?.value;
  return v;
}

function decode(d: Dict, raw: Buffer, objs: Objects): Buffer {
  const f = resolve(d.dict.get("Filter"), objs);
  const filters = (Array.isArray(f) ? f : f ? [f] : []).filter(isName).map((n) => n.name);
  let out = raw;
  for (const name of filters) {
    if (name !== "FlateDecode") return Buffer.alloc(0); // images and the like: not text
    if (objs.left <= 0) return Buffer.alloc(0);
    try { out = inflateSync(out, { finishFlush: 2, maxOutputLength: objs.left }); } catch { return Buffer.alloc(0); }
    objs.left -= out.length;
  }
  if (!filters.length) objs.left -= out.length;
  return objs.left < 0 ? Buffer.alloc(0) : out;
}

function streamOf(v: Value | undefined, objs: Objects): Buffer {
  if (!isRef(v)) return Buffer.alloc(0);
  const o = objs.get(v.ref);
  return o?.stream && isDict(o.value) ? decode(o.value, o.stream, objs) : Buffer.alloc(0);
}

// ── fonts ───────────────────────────────────────────────────────────
/** cp1252's 0x80–0x9f, which is where WinAnsi differs from Latin-1. */
const WIN = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
const winAnsi = (c: number) => (c >= 0x80 && c <= 0x9f ? WIN[c - 0x80] : String.fromCharCode(c));

interface Font { bytes: 1 | 2; map: Map<number, string> | null; bold: boolean; widths: Map<number, number>; dw: number }

/** The text between each `begin` and its `end`. Looked up, not matched: a pattern reads on to the end of the file for every `begin` without one. */
function* blocks(text: string, begin: string, end: string): Generator<string> {
  for (let at = text.indexOf(begin); at >= 0;) {
    const from = at + begin.length, to = text.indexOf(end, from);
    if (to < 0) return;
    yield text.slice(from, to);
    at = text.indexOf(begin, to);
  }
}

function cmap(text: string): Map<number, string> {
  const map = new Map<number, string>();
  let left = TABLE_MAX;
  const hex = (h: string) => parseInt(h, 16);
  const utf16 = (h: string) => {
    let out = "";
    for (let i = 0; i + 4 <= h.length; i += 4) out += String.fromCharCode(hex(h.slice(i, i + 4)));
    return out;
  };
  for (const block of blocks(text, "beginbfchar", "endbfchar")) {
    for (const m of block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) map.set(hex(m[1]), utf16(m[2]));
  }
  for (const block of blocks(text, "beginbfrange", "endbfrange")) {
    for (const m of block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g)) {
      const a = hex(m[1]), b = Math.min(hex(m[2]), CODE_MAX);
      if (m[3].startsWith("[")) {
        [...m[3].matchAll(/<([0-9a-fA-F]*)>/g)].forEach((d, i) => map.set(a + i, utf16(d[1])));
      } else {
        const d = m[3].slice(1, -1), base = hex(d.slice(-4) || "0"), pre = utf16(d.slice(0, -4));
        for (let c = a; c <= b && left-- > 0; c++) map.set(c, pre + String.fromCharCode(base + c - a));
      }
    }
  }
  return map;
}

function font(v: Value | undefined, objs: Objects, cache: Map<Value, Font>): Font {
  const hit = v !== undefined ? cache.get(v) : undefined;
  if (hit) return hit;
  const d = resolve(v, objs);
  const f: Font = { bytes: 1, map: null, bold: false, widths: new Map(), dw: 500 };
  if (isDict(d)) {
    const sub = resolve(d.dict.get("Subtype"), objs);
    if (isName(sub) && sub.name === "Type0") {
      f.bytes = 2;
      const desc = resolve(d.dict.get("DescendantFonts"), objs);
      const cid = Array.isArray(desc) ? resolve(desc[0], objs) : undefined;
      if (isDict(cid)) {
        const dw = resolve(cid.dict.get("DW"), objs);
        f.dw = typeof dw === "number" ? dw : 1000;
        // W: [c [w1 w2 ...]] or [cFirst cLast w].
        const w = resolve(cid.dict.get("W"), objs);
        if (Array.isArray(w)) {
          let left = TABLE_MAX;
          for (let i = 0; i < w.length && left > 0;) {
            const c = w[i], nx = resolve(w[i + 1], objs);
            if (typeof c !== "number") break;
            if (Array.isArray(nx)) { left -= nx.length; nx.forEach((x, k) => typeof x === "number" && f.widths.set(c + k, x)); i += 2; }
            else { const last = nx, x = w[i + 2]; if (typeof last === "number" && typeof x === "number") for (let k = c; k <= Math.min(last, CODE_MAX) && left-- > 0; k++) f.widths.set(k, x); i += 3; }
          }
        }
      }
    } else {
      const first = resolve(d.dict.get("FirstChar"), objs), ws = resolve(d.dict.get("Widths"), objs);
      if (typeof first === "number" && Array.isArray(ws)) ws.forEach((x, k) => { const v = resolve(x, objs); if (typeof v === "number") f.widths.set(first + k, v); });
      const fd = resolve(d.dict.get("FontDescriptor"), objs);
      const mw = isDict(fd) ? resolve(fd.dict.get("MissingWidth"), objs) : undefined;
      f.dw = typeof mw === "number" && mw > 0 ? mw : 500;
    }
    const base = resolve(d.dict.get("BaseFont"), objs);
    f.bold = isName(base) && /bold|black|heavy/i.test(base.name);
    const tu = d.dict.get("ToUnicode");
    if (tu) f.map = cmap(streamOf(tu, objs).toString("latin1"));
  }
  if (v !== undefined) cache.set(v, f);
  return f;
}

/** The advance of a shown string, in text space units (thousandths of the font size). */
function advance(f: Font, raw: string): number {
  let w = 0;
  if (f.bytes === 2) for (let i = 0; i + 1 < raw.length; i += 2) w += f.widths.get((raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1)) ?? f.dw;
  else for (let i = 0; i < raw.length; i++) w += f.widths.get(raw.charCodeAt(i)) ?? f.dw;
  return w;
}

function show(f: Font, raw: string): string {
  let out = "";
  if (f.bytes === 2) {
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const code = (raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1);
      out += f.map?.get(code) ?? "";
    }
    return out;
  }
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    out += f.map?.get(code) ?? winAnsi(code);
  }
  return out;
}

// ── pages ───────────────────────────────────────────────────────────
type M = [number, number, number, number, number, number];
const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
];
const I: M = [1, 0, 0, 1, 0, 0];

function pages(objs: Objects): Dict[] {
  const root = [...objs.values()].map((o) => o.value).find((v) => isDict(v) && isName(v.dict.get("Type")) && (v.dict.get("Type") as Name).name === "Catalog");
  const out: Dict[] = [];
  const seen = new Set<Dict>(); // a page that holds itself, twice, is met 4 billion times in 32 steps
  const walk = (v: Value | undefined, inherited: Map<string, Value>, depth: number) => {
    const d = resolve(v, objs);
    if (!isDict(d) || depth > 32 || seen.has(d)) return;
    seen.add(d);
    const here = new Map(inherited);
    for (const k of ["Resources", "MediaBox"]) if (d.dict.has(k)) here.set(k, d.dict.get(k)!);
    const type = resolve(d.dict.get("Type"), objs);
    if (isName(type) && type.name === "Pages") {
      const kids = resolve(d.dict.get("Kids"), objs);
      if (Array.isArray(kids)) for (const k of kids) walk(k, here, depth + 1);
    } else {
      out.push({ dict: new Map([...here, ...d.dict]) });
    }
  };
  if (isDict(root)) walk(root.dict.get("Pages"), new Map(), 0);
  return out;
}

/** Every run of text in the document, page by page, top-down. */
export function pdfText(buf: Buffer): TextItem[] {
  const objs = readObjects(buf);
  const fontCache = new Map<Value, Font>();
  const items: TextItem[] = [];

  pages(objs).forEach((page, pi) => {
    const box = resolve(page.dict.get("MediaBox"), objs);
    const height = Array.isArray(box) && typeof box[3] === "number" ? box[3] : 842;
    const res = resolve(page.dict.get("Resources"), objs);
    const fonts = isDict(res) ? resolve(res.dict.get("Font"), objs) : undefined;
    const contents = resolve(page.dict.get("Contents"), objs);
    const parts = Array.isArray(contents) ? contents : [page.dict.get("Contents")!];
    const content = parts.map((c) => streamOf(c, objs).toString("latin1")).join("\n");

    const lx = new Lexer(content);
    const stack: M[] = [];
    let ctm: M = I, tm: M = I, lm: M = I;
    let f: Font = { bytes: 1, map: null, bold: false, widths: new Map(), dw: 500 }, size = 12, leading = 0;
    let ops: Value[] = [];
    let run: TextItem | null = null;

    /** Show text whose advance is `units` thousandths of the font size, and move past it. */
    const emit = (text: string, units: number) => {
      const m = mul(tm, ctm);
      const x = m[4], y = height - m[5], eff = Math.abs(size * (m[3] || m[0]));
      const scale = Math.hypot(m[0], m[1]);
      const w = (units / 1000) * size * scale;
      tm = mul([1, 0, 0, 1, (units / 1000) * size, 0], tm);
      if (!text) return;
      // A show that carries on exactly where the last one ended is the same run.
      if (run && run.page === pi && Math.abs(run.y - y) < 0.5 && Math.abs(run.x + run.w - x) < 0.5) { run.text += text; run.w += w; return; }
      run = { page: pi, x, y, w, size: eff, bold: f.bold, text };
      items.push(run);
    };
    const newline = () => { lm = mul([1, 0, 0, 1, 0, -leading], lm); tm = lm; run = null; };

    for (let v = lx.next(); v !== undefined; v = lx.next()) {
      if (!isOp(v)) { ops.push(v); continue; }
      const n = ops.map((o) => (typeof o === "number" ? o : 0));
      switch (v.op) {
        case "q": stack.push(ctm); break;
        case "Q": ctm = stack.pop() ?? I; break;
        case "cm": ctm = mul(n.slice(0, 6) as M, ctm); break;
        case "BT": tm = lm = I; run = null; break;
        case "Tf": {
          const name = ops[0];
          f = isName(name) && isDict(fonts) ? font(fonts.dict.get(name.name), objs, fontCache) : f;
          size = n[1] || size;
          break;
        }
        case "TL": leading = n[0]; break;
        case "Td": lm = mul([1, 0, 0, 1, n[0], n[1]], lm); tm = lm; run = null; break;
        case "TD": leading = -n[1]; lm = mul([1, 0, 0, 1, n[0], n[1]], lm); tm = lm; run = null; break;
        case "Tm": lm = tm = n.slice(0, 6) as M; run = null; break;
        case "T*": newline(); break;
        case "Tj": if (typeof ops[0] === "string") emit(show(f, ops[0]), advance(f, ops[0])); break;
        case "'": newline(); if (typeof ops[0] === "string") emit(show(f, ops[0]), advance(f, ops[0])); break;
        case "\"": newline(); if (typeof ops[2] === "string") emit(show(f, ops[2]), advance(f, ops[2])); break;
        case "TJ": {
          const arr = ops[0];
          if (!Array.isArray(arr)) break;
          // A large negative kern inside a TJ is a word gap that Word set by position.
          let text = "", units = 0;
          for (const p of arr) {
            if (typeof p === "string") { text += show(f, p); units += advance(f, p); }
            else if (typeof p === "number") { units -= p; if (p < -180) text += " "; }
          }
          emit(text, units);
          break;
        }
        case "BI": {
          // An inline image: skip its bytes, which are not text.
          const e = content.indexOf("EI", lx.pos);
          lx.pos = e < 0 ? content.length : e + 2;
          break;
        }
      }
      ops = [];
    }
  });
  return items
    .map((it) => ({ ...it, text: it.text.replace(/\s+/g, " ") }))
    .filter((it) => it.text.trim());
}
