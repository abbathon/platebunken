/**
 * The PDF reader (pdftext.ts), on documents built here: no real ukeplan is ever committed, since
 * one names a school, a class and a teacher.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { Worker } from "node:worker_threads";
import { pdfText } from "./pdftext.ts";

/** A one-page PDF: the content stream compressed, the font packed into an object stream. */
function pdf(content: string, opts: { objStm?: boolean } = {}): Buffer {
  const widths = Array.from({ length: 224 }, () => 500).join(" ");
  const font = `<< /Type /Font /Subtype /TrueType /BaseFont /Calibri-Bold /FirstChar 32 /LastChar 255 /Widths [${widths}] /Encoding /WinAnsiEncoding >>`;
  const z = deflateSync(Buffer.from(content, "latin1"));
  const parts: Buffer[] = [];
  const add = (s: string | Buffer) => parts.push(typeof s === "string" ? Buffer.from(s, "latin1") : s);
  add("%PDF-1.7\n");
  add("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n");
  add("2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 595 842] >> endobj\n");
  add("3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >> endobj\n");
  add(`4 0 obj << /Length ${z.length} /Filter /FlateDecode >> stream\n`); add(z); add("\nendstream endobj\n");
  if (opts.objStm) {
    const body = `5 0 ${font}`;
    const inner = Buffer.from(body.replace(/^5 0 /, ""), "latin1");
    const head = "5 0 ";
    const data = deflateSync(Buffer.from(head + inner.toString("latin1"), "latin1"));
    add(`6 0 obj << /Type /ObjStm /N 1 /First ${head.length} /Length ${data.length} /Filter /FlateDecode >> stream\n`); add(data); add("\nendstream endobj\n");
  } else {
    add(`5 0 obj ${font} endobj\n`);
  }
  add("trailer << /Root 1 0 R >>\n%%EOF\n");
  return Buffer.concat(parts);
}

test("text comes out with its place on the page, top-down, and its width from the font", () => {
  const items = pdfText(pdf("BT /F1 12 Tf 1 0 0 1 72 770 Tm (Mandag) Tj ET BT /F1 10 Tf 1 0 0 1 72 750 Tm (Norsk) Tj ET"));
  assert.deepEqual(items.map((i) => [i.text, i.x, i.y, i.size, i.w, i.bold]), [
    ["Mandag", 72, 72, 12, 36, true],
    ["Norsk", 72, 92, 10, 25, true],
  ]);
});

test("a show that carries on where the last ended is one run; WinAnsi and octal escapes decode", () => {
  const items = pdfText(pdf("BT /F1 10 Tf 1 0 0 1 50 700 Tm (Lillef) Tj (ii) Tj ET BT /F1 10 Tf 1 0 0 1 50 680 Tm (Kroppsøving \\226 \\(gym\\)) Tj ET"));
  assert.deepEqual(items.map((i) => i.text), ["Lillefii", "Kroppsøving – (gym)"]);
});

test("a wide kern inside TJ is a word gap; a small one is not", () => {
  const items = pdfText(pdf("BT /F1 10 Tf 1 0 0 1 50 700 Tm [(Kunst)-250(og)-300(h)-10(åndverk)] TJ ET"));
  assert.equal(items[0].text, "Kunst og håndverk");
});

test("fonts inside a compressed object stream are found", () => {
  const items = pdfText(pdf("BT /F1 12 Tf 1 0 0 1 72 770 Tm (Uke 49) Tj ET", { objStm: true }));
  assert.deepEqual(items.map((i) => [i.text, i.w]), [["Uke 49", 36]]);
});

test("Td moves from the line start, and cm scales and moves the page", () => {
  const items = pdfText(pdf("q 0.5 0 0 0.5 0 421 cm BT /F1 20 Tf 100 100 Td (A) Tj 0 -40 Td (B) Tj ET Q"));
  assert.deepEqual(items.map((i) => [i.text, i.x, i.y, i.size]), [["A", 50, 371, 10], ["B", 50, 391, 10]]);
});

test("something that is not a PDF is no text, never a throw", () => {
  assert.deepEqual(pdfText(Buffer.from("not a pdf")), []);
});

/* ── a file that is cut off or damaged (review B5, 2026-12-27) ──────────────────────────────── */

/**
 * Reads every document on a thread of its own, with a time limit for all of them: an endless loop
 * must fail the test, not hang it (on the server it stopped both kiosks until a restart).
 */
async function readInTime(docs: Buffer[], what: string, ms = 30_000): Promise<void> {
  const worker = new Worker(`
    const { parentPort, workerData } = require("node:worker_threads");
    Promise.all([import(workerData.pdf), import(workerData.plan)]).then(([{ pdfText }, { parseUkeplan }]) => {
      parentPort.on("message", ({ i, bytes }) => {
        let error = null;
        try { const items = pdfText(Buffer.from(bytes)); if (!Array.isArray(items)) error = "no list"; parseUkeplan(items); } catch (e) { error = String(e); }
        parentPort.postMessage({ i, error });
      });
      parentPort.postMessage({ i: -1, error: null });
    });
  `, { eval: true, workerData: { pdf: new URL("./pdftext.ts", import.meta.url).href, plan: new URL("./parse.ts", import.meta.url).href } });
  let at = -1;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${what}: document ${at + 1} of ${docs.length} was not finished in time`)), ms);
      worker.on("error", reject);
      worker.on("message", ({ i, error }: { i: number; error: string | null }) => {
        at = i;
        if (error) { clearTimeout(timer); reject(new Error(`${what}: document ${i}: ${error}`)); return; }
        if (i + 1 < docs.length) worker.postMessage({ i: i + 1, bytes: docs[i + 1] });
        else { clearTimeout(timer); resolve(); }
      });
    });
  } finally {
    await worker.terminate();
  }
}

/** A page of a plan, with everything the reader has a loop for: two fonts, a CMap, widths, an inline image. */
function bigPdf(): Buffer {
  const parts: Buffer[] = [];
  const add = (s: string | Buffer) => parts.push(typeof s === "string" ? Buffer.from(s, "latin1") : s);
  const stream = (n: number, extra: string, data: string) => {
    const z = deflateSync(Buffer.from(data, "latin1"));
    add(`${n} 0 obj << ${extra} /Length ${z.length} /Filter /FlateDecode >> stream\n`); add(z); add("\nendstream endobj\n");
  };
  add("%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n");
  add("2 0 obj << /Type /Pages /Count 2 /Kids [3 0 R 9 0 R] /MediaBox [0 0 595 842] >> endobj\n");
  for (const n of [3, 9]) add(`${n} 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents [4 0 R] >> endobj\n`);
  stream(4, "", "q BT /F1 12 Tf 1 0 0 1 72 770 Tm (Mandag \\(uke\\) \\101) Tj ET BI /W 1 /H 1 ID xx EI BT /F2 10 Tf 72 700 Td [<00010002>-250<0003>] TJ T* <0002> ' ET Q");
  add("5 0 obj << /Type /Font /Subtype /TrueType /BaseFont /Calibri /FirstChar 32 /LastChar 40 /Widths [500 500 500 500 500 500 500 500 500] >> endobj\n");
  add("6 0 obj << /Type /Font /Subtype /Type0 /BaseFont /Calibri-Bold /DescendantFonts [7 0 R] /ToUnicode 8 0 R >> endobj\n");
  add("7 0 obj << /Type /Font /DW 1000 /W [1 [500 600] 3 9 700] >> endobj\n");
  stream(8, "", "1 beginbfchar <0001> <004E> endbfchar 2 beginbfrange <0002> <0009> <006F> <000A> <000B> [<0061> <0062>] endbfrange");
  const inner = "11 0 << /Type /ExtGState >>";
  stream(10, "/Type /ObjStm /N 1 /First 5", inner);
  add("trailer << /Root 1 0 R >>\n%%EOF\n");
  return Buffer.concat(parts);
}

test("the damaged files below are cut from one that reads well", () => {
  assert.deepEqual(pdfText(bigPdf()).filter((i) => i.page === 0).map((i) => i.text), ["Mandag (uke) A", "No p", "o"]);
});

test("a file cut off at any byte is read to the end of what is there, and never for ever", async () => {
  for (const [what, doc] of [["a small file", pdf("BT /F1 12 Tf 1 0 0 1 72 770 Tm (Uke 49) Tj ET", { objStm: true })], ["a big one", bigPdf()]] as const) {
    await readInTime(Array.from({ length: doc.length }, (_, n) => doc.subarray(0, n)), what);
  }
});

test("a file with flipped bytes is finished with too", async () => {
  // The same bytes every time: a failure here can be run again.
  let seed = 20261227;
  const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const doc = bigPdf();
  await readInTime(Array.from({ length: 4000 }, () => {
    const d = Buffer.from(doc);
    for (let k = 1 + rnd(4); k > 0; k--) d[rnd(d.length)] = rnd(256);
    return d;
  }), "flipped");
});

test("numbers no file should have do not keep it busy", async () => {
  const one = (obj: string) => Buffer.from(`1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj 2 0 obj << /Type /Page /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj 4 0 obj << >> stream\nBT /F1 12 Tf (x) Tj ET\nendstream endobj ${obj}`, "latin1");
  const type0 = (w: string, map = "") => one(`5 0 obj << /Subtype /Type0 /DescendantFonts [<< /W ${w} >>] /ToUnicode 8 0 R >> endobj 8 0 obj << >> stream\n${map}\nendstream endobj`);
  await readInTime([
    // A length that points back, to an "endstream" already passed.
    Buffer.from("1 0 obj << >> stream\nab\nendstream endobj 2 0 obj << /Length -60 >> stream\nab\nendstream endobj", "latin1"),
    // More objects in a stream than there is room for.
    Buffer.from("1 0 obj << /Type /ObjStm /N 99999999999999 /First 4 >> stream\n5 0 <<>>\nendstream endobj", "latin1"),
    // Widths and codes far past what two bytes can name.
    type0("[1 99999999999999 500]"),
    type0("[99999999999999999999 999999999999999999999 500]"),
    type0("[1 2 500]", "beginbfrange <FFFFFFFFFFFFFFFFFFFF> <FFFFFFFFFFFFFFFFFFFFFF> <0041> endbfrange"),
    type0("[1 2 500]", `beginbfrange ${"<0000> <FFFF> <0041> ".repeat(20_000)} endbfrange`),
    // Pages that hold themselves, and values inside values.
    Buffer.from("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj 2 0 obj << /Type /Pages /Kids [2 0 R 2 0 R 2 0 R] >> endobj", "latin1"),
    Buffer.from(`1 0 obj ${"[1 ".repeat(200)}`, "latin1"),
    Buffer.from(`1 0 obj ${"[".repeat(300_000)}`, "latin1"),
    Buffer.from(`1 0 obj ${"<<".repeat(300_000)}`, "latin1"),
    // Long runs that a careless pattern reads once for every character.
    Buffer.from("1".repeat(400_000), "latin1"),
    Buffer.from(`1 0 obj ${"1".repeat(400_000)}x`, "latin1"),
    type0("[1 2 500]", "beginbfchar ".repeat(40_000)),
  ], "odd", 20_000);
});
