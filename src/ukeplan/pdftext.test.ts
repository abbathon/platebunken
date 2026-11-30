/**
 * The PDF reader (pdftext.ts), on documents built here: no real ukeplan is ever committed, since
 * one names a school, a class and a teacher.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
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
