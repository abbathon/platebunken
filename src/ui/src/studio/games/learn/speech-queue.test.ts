// The order the learning games' words are said in (speech-queue.ts). The QC of 2026-12-04 heard every counted word cut off the last one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SpeechQueue } from "./speech-queue.ts";

function rig() {
  const said: string[] = [], tokens: number[] = [];
  let cancels = 0;
  const q = new SpeechQueue<string>({ speak: (t, tok) => { said.push(t); tokens.push(tok); }, cancel: () => { cancels++; } });
  const finish = () => q.ended(tokens[tokens.length - 1]);
  return { q, said, finish, cancels: () => cancels, tokens };
}

test("fast drumming: no count word is cut off, and the latest number is said next", () => {
  const { q, said, finish, cancels } = rig();
  q.say("én", "count"); q.say("to", "count"); q.say("tre", "count"); q.say("fire", "count");
  assert.deepEqual(said, ["én"]);
  assert.deepEqual(q.waiting, ["fire"]);
  finish();
  assert.deepEqual(said, ["én", "fire"]);
  finish();
  assert.equal(q.speaking, false);
  assert.equal(cancels(), 0);
});

test("the last number and then the praise, in that order", () => {
  const { q, said, finish } = rig();
  q.say("to", "count"); q.say("tre", "count"); q.say("Tre slag!", "queue");
  finish(); finish();
  assert.deepEqual(said, ["to", "tre", "Tre slag!"]);
});

test("a count after praise waits behind it and does not replace it", () => {
  const { q, finish, said } = rig();
  q.say("a", "count"); q.say("b", "queue"); q.say("c", "count"); q.say("d", "count");
  assert.deepEqual(q.waiting, ["b", "d"]);
  finish(); finish(); finish();
  assert.deepEqual(said, ["a", "b", "d"]);
});

test("'now' cuts off and drops what waits; the cut-off word's late end is ignored", () => {
  const { q, said, tokens, cancels, finish } = rig();
  q.say("fem", "count"); q.say("seks", "count");
  const old = tokens[0];
  q.say("Sju", "now");
  assert.equal(cancels(), 1);
  assert.deepEqual(q.waiting, []);
  q.ended(old);                 // the cancelled utterance reports in late
  assert.equal(q.speaking, true);
  finish();
  assert.deepEqual(said, ["fem", "Sju"]);
});

test("hush stops everything", () => {
  const { q, cancels } = rig();
  q.say("a", "count"); q.say("b", "count");
  q.hush();
  assert.equal(q.speaking, false);
  assert.deepEqual(q.waiting, []);
  assert.equal(cancels(), 1);
});
