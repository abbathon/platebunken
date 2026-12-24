/**
 * The import queue (store/videoImport.ts, schema v12).
 *
 *   node --test src/store/videoImport.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { MIGRATIONS } from "./schema.ts";
import {
  byYoutubeId, enqueue, forgetImport, imports, nextWaiting, resumeInterrupted, retryImport, updateImport,
} from "./videoImport.ts";

const A = "aaaaaaaaaaa", B = "bbbbbbbbbbb";
const url = (id: string) => `https://www.youtube.com/watch?v=${id}`;

test("schema v12 is in, and the table refuses what is not a YouTube id or a known state", () => {
  const db = openStore(":memory:");
  assert.ok(MIGRATIONS.length >= 12);
  const t = new Date().toISOString();
  assert.throws(() => db.prepare(`INSERT INTO video_import (url, youtube_id, created_at, updated_at) VALUES ('x', 'short', ?, ?)`).run(t, t));
  assert.throws(() => db.prepare(`INSERT INTO video_import (url, youtube_id, state, created_at, updated_at) VALUES ('x', ?, 'done', ?, ?)`).run(A, t, t));
});

test("a video is queued once: the same YouTube id again comes back as existing", () => {
  const db = openStore(":memory:");
  const first = enqueue(db, [{ youtubeId: A, url: url(A) }, { youtubeId: B, url: url(B), title: "T", durationS: 200 }]);
  assert.equal(first.added.length, 2);
  assert.equal(first.added[1].title, "T");
  const again = enqueue(db, [{ youtubeId: A, url: url(A) }]);
  assert.equal(again.added.length, 0);
  assert.equal(again.existing[0].youtubeId, A);
  assert.equal(imports(db).length, 2);
  assert.equal(imports(db)[0].youtubeId, B, "newest first");
});

test("the worker takes the oldest waiting row; a failure keeps its reason until it is retried", () => {
  const db = openStore(":memory:");
  enqueue(db, [{ youtubeId: A, url: url(A) }, { youtubeId: B, url: url(B) }]);
  const a = nextWaiting(db)!;
  assert.equal(a.youtubeId, A);
  updateImport(db, a.id, { state: "feilet", error: "for lang (over 15 min)" });
  assert.equal(nextWaiting(db)!.youtubeId, B);
  assert.equal(byYoutubeId(db, A)!.error, "for lang (over 15 min)");
  assert.equal(retryImport(db, a.id), true);
  assert.equal(byYoutubeId(db, A)!.state, "venter");
  assert.equal(byYoutubeId(db, A)!.error, null);
  assert.equal(retryImport(db, a.id), false, "only a failed row is retried");
});

test("a job cut off by a restart waits again; a forgotten row can be imported anew", () => {
  const db = openStore(":memory:");
  const { added } = enqueue(db, [{ youtubeId: A, url: url(A) }, { youtubeId: B, url: url(B) }]);
  updateImport(db, added[0].id, { state: "henter" });
  updateImport(db, added[1].id, { state: "på_lista", jellyfinId: "jf1", filePath: "/videos/x.mp4" });
  assert.equal(resumeInterrupted(db), 1);
  assert.equal(byYoutubeId(db, A)!.state, "venter");
  assert.equal(byYoutubeId(db, B)!.state, "på_lista");
  forgetImport(db, added[1].id);
  assert.equal(enqueue(db, [{ youtubeId: B, url: url(B) }]).added.length, 1);
});

test("an import that waits for the parent is listed however many came after it", () => {
  const db = openStore(":memory:");
  const id = (n: number) => `vid${String(n).padStart(8, "0")}`;
  const { added } = enqueue(db, Array.from({ length: 260 }, (_, n) => ({ youtubeId: id(n), url: `https://youtu.be/${id(n)}` })));
  for (const r of added) updateImport(db, r.id, { state: r.youtubeId === id(3) ? "til_godkjenning" : r.youtubeId === id(5) ? "feilet" : "på_lista" });
  const list = imports(db);
  assert.deepEqual(list.filter((r) => r.state !== "på_lista").map((r) => r.youtubeId), [id(5), id(3)], "newest first, none lost");
  assert.equal(list.length, 202, "the finished ones are still a window");
});
