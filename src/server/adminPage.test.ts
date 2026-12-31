/**
 * /admin as a parent uses it: the page's own script, run against the real server (app.ts) on this
 * machine. The page is a string, so neither the type checker nor admin.test.ts sees what a tap does,
 * and five of its controls said nothing when a save failed (review 2026-12-27).
 *
 * There is no browser here and no package for one: below is the small part of a document the page
 * uses. It draws nothing and knows no layout. How the page looks is looked at in a browser.
 *
 *   node --test src/server/adminPage.test.ts
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createContext, runInContext } from "node:vm";

process.env.NOTE_PIN = "246810";
for (const k of ["MA_HOST", "MA_TOKEN", "PLAYER_ID_PRIMARY"]) delete process.env[k];
const { openStore } = await import("../store/db.ts");
const crate = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const chat = await import("../store/chat.ts");
const { adminHtml } = await import("./admin.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { forgetCommands } = await import("./kioskCommands.ts");
const { forgetMachines, recordMachine } = await import("./machine.ts");
const { VERSION } = await import("./metrics.ts");
const { needsNow } = await import("./needs.ts");
const { forgetSeen, noteLaptop, notePage } = await import("./pageSeen.ts");
const { load, save } = await import("./settings.ts");
const { pressTonight } = await import("./bedtime.ts");
const { lightParent } = await import("../store/light.ts");
const { createRoomLight } = await import("./roomLight.ts");

const KID = config.profile.id, SIS = "child_b";

/* ── the document ──────────────────────────────────────────────────────── */

type Listener = (ev: Ev) => unknown;
interface Ev { type: string; target: El; key?: string; defaultPrevented: boolean; preventDefault(): void }
const VOID = new Set(["meta", "input", "br", "img", "link", "hr"]);

class El {
  parentNode: El | null = null;
  childNodes: El[] = [];
  style: Record<string, unknown> = {};
  dataset: Record<string, string> = {};
  scrollTop = 0; scrollLeft = 0; scrollHeight = 0; offsetLeft = 0; offsetWidth = 0; offsetHeight = 0; clientWidth = 0;
  offsetParent = null;
  tag: string;
  text: string;
  doc: Doc;
  private attrs = new Map<string, string>();
  private props: Record<string, unknown> = {};
  private on = new Map<string, Listener[]>();
  constructor(doc: Doc, tag: string, text = "") { this.doc = doc; this.tag = tag; this.text = text; }

  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  setAttribute(k: string, v: unknown) { this.attrs.set(k, String(v)); if (k.startsWith("data-")) this.dataset[k.slice(5)] = String(v); }
  removeAttribute(k: string) { this.attrs.delete(k); }
  get id() { return this.attrs.get("id") ?? ""; } set id(v) { this.attrs.set("id", v); }
  get className() { return this.attrs.get("class") ?? ""; } set className(v) { this.attrs.set("class", v ?? ""); }
  get type() { return this.attrs.get("type") ?? (this.tag === "input" ? "text" : ""); } set type(v) { this.attrs.set("type", v); }
  private flag(k: string) { return this.attrs.has(k); }
  private setFlag(k: string, v: unknown) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); }
  get hidden() { return this.flag("hidden"); } set hidden(v: boolean) { this.setFlag("hidden", v); }
  get disabled() { return this.flag("disabled"); } set disabled(v: boolean) { this.setFlag("disabled", v); }
  get open() { return this.flag("open"); } set open(v: boolean) { this.setFlag("open", v); }
  get checked() { return (this.props.checked as boolean | undefined) ?? this.flag("checked"); } set checked(v: boolean) { this.props.checked = !!v; }
  get selected() { return (this.props.selected as boolean | undefined) ?? this.flag("selected"); }
  set selected(v: boolean) { if (v) for (const o of this.parentNode?.options ?? []) o.props.selected = false; this.props.selected = !!v; }
  get options(): El[] { return this.all().filter((e) => e.tag === "option"); }
  get selectedIndex() { return Math.max(0, this.options.findIndex((o) => o.selected)); }
  get value(): string {
    if (this.tag === "select") return this.options[this.selectedIndex]?.value ?? "";
    return String(this.props.value ?? this.attrs.get("value") ?? (this.tag === "option" ? this.textContent : ""));
  }
  set value(v: unknown) { if (this.tag === "select") for (const o of this.options) o.props.selected = o.value === String(v); else this.props.value = String(v); }
  get classList() {
    const now = () => this.className.split(/\s+/).filter(Boolean);
    return {
      contains: (c: string) => now().includes(c), add: (...c: string[]) => { this.className = [...new Set([...now(), ...c])].join(" "); },
      remove: (...c: string[]) => { this.className = now().filter((x) => !c.includes(x)).join(" "); },
      toggle: (c: string, on?: boolean) => { this.className = [...now().filter((x) => x !== c), ...(on ?? !now().includes(c) ? [c] : [])].join(" "); },
    };
  }

  get children() { return this.childNodes.filter((n) => n.tag !== "#text"); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get firstElementChild() { return this.children[0] ?? null; }
  get nextSibling() { const l = this.parentNode?.childNodes ?? []; return l[l.indexOf(this) + 1] ?? null; }
  get textContent(): string { return this.tag === "#text" ? this.text : this.childNodes.map((n) => n.textContent).join(""); }
  set textContent(v: unknown) { for (const n of this.childNodes) n.parentNode = null; this.childNodes = []; if (String(v)) this.appendChild(new El(this.doc, "#text", String(v))); }
  /** Only for the page's own constants (the kinds of a mood's light). */
  set innerHTML(html: string) { this.textContent = ""; parse(this.doc, this, html); }
  appendChild(n: El) { return this.insertBefore(n, null); }
  insertBefore(n: El, at: El | null) { n.remove(); n.parentNode = this; this.childNodes.splice(at ? this.childNodes.indexOf(at) : this.childNodes.length, 0, n); return n; }
  removeChild(n: El) { n.remove(); return n; }
  replaceChild(n: El, old: El) { this.insertBefore(n, old); old.remove(); return old; }
  remove() { const p = this.parentNode; if (p) p.childNodes.splice(p.childNodes.indexOf(this), 1); this.parentNode = null; }
  contains(n: El | null) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }

  all(): El[] { return this.children.flatMap((c) => [c, ...c.all()]); }
  private is(one: string): boolean {
    for (const m of one.matchAll(/([#.]?)([\w-]+)|\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]|:([\w-]+)/g)) {
      const [, mark, name, attr, val, pseudo] = m;
      if (pseudo ? !(pseudo === "checked" ? this.checked : pseudo === "disabled" && this.disabled)
        : attr ? (this.attrs.get(attr) ?? null) === null || (val !== undefined && this.attrs.get(attr) !== val)
        : mark === "#" ? this.id !== name : mark === "." ? !this.classList.contains(name!) : this.tag !== name) return false;
    }
    return true;
  }
  matches(sel: string): boolean {
    return sel.split(",").some((one) => {
      const parts = one.trim().split(/\s*(>)\s*|\s+/).filter(Boolean);
      const fits = (n: El, i: number): boolean => {
        if (!n.is(parts[i]!)) return false;
        if (i === 0) return true;
        if (parts[i - 1] === ">") return !!n.parentNode && fits(n.parentNode, i - 2);
        for (let p = n.parentNode; p; p = p.parentNode) if (fits(p, i - 1)) return true;
        return false;
      };
      return fits(this, parts.length - 1);
    });
  }
  querySelectorAll(sel: string) { return this.all().filter((e) => e.matches(sel)); }
  querySelector(sel: string) { return this.querySelectorAll(sel)[0] ?? null; }
  closest(sel: string) { for (let n: El | null = this; n; n = n.parentNode) if (n.matches(sel)) return n; return null; }

  addEventListener(type: string, fn: Listener) { this.on.set(type, [...(this.on.get(type) ?? []), fn]); }
  fire(type: string, more: Partial<Ev> = {}) {
    const ev: Ev = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...more };
    for (let n: El | null = this; n; n = type === "blur" ? null : n.parentNode) for (const fn of n.on.get(type) ?? []) fn.call(n, ev);
  }
  focus() { if (this.doc.activeElement !== this) { this.blur(); this.doc.activeElement = this; } }
  blur() { const was = this.doc.activeElement; if (was) { this.doc.activeElement = null; was.fire("blur"); } }
  scrollIntoView() { this.doc.scrolledTo = this; }
  click() {
    if (this.disabled) return;
    if (this.type === "checkbox") this.checked = !this.checked;
    this.fire("click");
    if (this.type === "checkbox") this.fire("change");
  }
}
class Doc extends El {
  activeElement: El | null = null;
  scrolledTo: El | null = null;
  title = "";
  constructor() { super(null as never, "#document"); this.doc = this; }
  get documentElement() { return this.children[0]!; }
  createElement(tag: string) { return new El(this, tag); }
  createTextNode(t: string) { return new El(this, "#text", t); }
  getElementById(id: string) { return this.all().find((e) => e.id === id) ?? null; }
}
const words = (t: string) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
function parse(doc: Doc, at: El, html: string) {
  let now = at;
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<(style|script)[^>]*>[\s\S]*?<\/\1>|<!doctype[^>]*>|<\/([\w-]+)>|<([\w-]+)((?:\s+[\w-]+(?:=(?:"[^"]*"|[^\s">]+))?)*)\s*>|([^<]+)/gi)) {
    if (m[5]?.trim()) now.appendChild(new El(doc, "#text", words(m[5])));
    if (m[2]) { assert.equal(now.tag, m[2], "the markup closes what it opened"); now = now.parentNode!; }
    if (!m[3]) continue;
    const e = now.appendChild(new El(doc, m[3]));
    for (const a of m[4]!.matchAll(/([\w-]+)(?:=(?:"([^"]*)"|(\S+)))?/g)) e.setAttribute(a[1]!, words(a[2] ?? a[3] ?? ""));
    if (!VOID.has(m[3])) now = e;
  }
  assert.equal(now, at, "and closes all of it");
}

/* ── the home, and a phone that is logged in ───────────────────────────── */

const until = async <T>(what: string, is: () => T, ms = 10_000): Promise<NonNullable<T>> => {
  for (const end = Date.now() + ms; ;) {
    const got = is();
    if (got) return got as NonNullable<T>;
    if (Date.now() > end) throw new Error(`never: ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
};

const laptop = (id: string, profile: string | null, ip: string, o: { page?: string | null; pageAt?: number; heard?: number } = {}) => {
  const now = Date.now();
  recordMachine({ battery: { level: 58, status: "Not charging", health: 80, cycles: 10, limitStart: 55, limitEnd: 60 }, system: null }, now, { id, profile });
  noteLaptop(id, ip, now - 3600_000 * 5); noteLaptop(id, ip, now - (o.heard ?? 10) * 1000);
  if (o.page !== null) notePage(ip, o.page ?? VERSION, now - (o.pageAt ?? 5) * 1000);
};

async function open(t: TestContext, deps: Record<string, unknown> = {}, before: (db: ReturnType<typeof openStore>) => void = () => {}) {
  forgetMachines(); forgetSeen(); forgetCommands();
  const db = openStore(":memory:");
  crate.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "Kari", gate: "open-with-review", text: true, search: true });
  laptop("kiosk-1", null, "192.0.2.1"); laptop("kiosk-2", SIS, "192.0.2.2");
  before(db);
  const server = createServer(createApp(db, deps as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const doc = new Doc(), html = adminHtml(), at = html.indexOf("<script>");
  parse(doc, doc, html.slice(0, at) + html.slice(html.lastIndexOf("</script>") + 9));
  const asked: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
  /** What the network does to a request before it leaves: nothing, or fail it, or answer it. */
  const net: { on: ((method: string, path: string) => Response | "gone" | undefined) | null } = { on: null };
  const timers = new Set<NodeJS.Timeout>();
  const kept = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
  const errors: unknown[] = [];
  /** The test is over: the page asks for nothing more, and its clocks do not keep the process alive. */
  let closed = false;
  const win = {
    document: doc, console, Response, URL, Promise, navigator: {}, sessionStorage: kept(), localStorage: kept(), scrollY: 0, scrollTo() {}, addEventListener() {}, location: { reload() {} },
    setTimeout: (f: () => void, ms: number) => { if (closed) return; const x = setTimeout(() => { timers.delete(x); f(); }, ms); timers.add(x); return x; }, clearTimeout, setInterval, clearInterval,
    fetch: async (path: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      if (closed) return new Promise<Response>(() => {});
      asked.push({ method, path, body: typeof init.body === "string" ? JSON.parse(init.body) : null });
      const said = net.on?.(method, path);
      if (said === "gone") throw new TypeError("Failed to fetch");
      return said ?? fetch(base + path, { ...init, headers: { ...init.headers, "x-platebunken-pin": "246810" } });
    },
  };
  const ctx = createContext(win) as typeof win & { window: unknown };
  ctx.window = ctx;
  const failed = (e: unknown) => void errors.push(e);
  process.on("unhandledRejection", failed);
  t.after(async () => {
    closed = true;
    process.off("unhandledRejection", failed);
    for (const x of timers) clearTimeout(x);
    server.closeAllConnections(); server.close();
    assert.deepEqual(errors, [], "nothing the page asked for failed in silence");
  });
  // Logged in: the page asks, and the header stands in for the cookie. The keypad itself is typed.
  runInContext(html.slice(at + 8, html.lastIndexOf("</script>")), ctx);
  const $ = (id: string) => doc.getElementById(id) ?? assert.fail(`no #${id}`);
  for (const d of "246810") doc.fire("keydown", { key: d });
  doc.fire("keydown", { key: "Enter" });
  await until("the page opens", () => !$("app").hidden);
  await until("the children are known", () => $("scope").children.length === 2);
  const sum = () => $("sum-text").textContent;
  await until("both questions of the summary are answered", () => $("sum-bed").children.length && $("health").getAttribute("data-level"));
  const lines = () => $("sum-lines").children.map((x) => x.textContent);
  return {
    db, doc, $, asked, net, sum, lines,
    puts: (part: string) => asked.filter((a) => a.method !== "GET" && a.path.includes(part)).map((a) => a.body),
    toast: () => ($("toast").hidden ? "" : $("toast").textContent),
    async go(child: "his" | "hers", tab: string) {
      const b = $("scope").children[child === "his" ? 0 : 1]!;
      if (b.getAttribute("aria-pressed") !== "true") b.click();
      $(`tab-${tab}`).click();
      await new Promise((r) => setTimeout(r, 150));
    },
  };
}
const record = (db: ReturnType<typeof openStore>, n: number) => {
  crate.upsertAlbum(db, { uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n), artist: `Artist ${n}`, title: `Album ${n}`, year: 2000, coverProxyId: null, explicit: false });
  crate.setTracks(db, `qobuz://album/${n}`, [{ n: 1, title: "One" }]);
  crate.suggest(db, `qobuz://album/${n}`, "seed");
};

/* ── does anything need me? ────────────────────────────────────────────── */

test("a quiet home says so in one line, and each child's bedtime tonight leads to where it is set", async (t) => {
  const p = await open(t, {}, (db) => save(db, { bedtime: { from: "19:00", until: "07:00", starts: "2999-01-04" } }, SIS));
  assert.equal(p.sum(), "Ingenting trenger deg nå.");
  assert.equal(p.$("sum-lines").hidden, true);
  const [his, hers] = p.$("sum-bed").children;
  assert.match(his!.textContent, /^Bunken hans: ingen leggetid$/);
  assert.match(hers!.textContent, /^Karis vegg fri til /);
  hers!.click();
  assert.equal(p.$("tab-setup").getAttribute("aria-selected"), "true");
  assert.equal(p.$("scope").children[1]!.getAttribute("aria-pressed"), "true", "on her page, not his");
});

test("what waits and what is wrong are counted, trouble first, and each line leads to its place", async (t) => {
  const contract = () => ({ at: Date.now(), maVersion: null, ok: false, problems: [`${SIS}: no speaker chosen`], checked: { players: 2, albums: 0 } });
  const p = await open(t, { contract }, (db) => {
    record(db, 1); record(db, 2);
    laptop("kiosk-1", null, "192.0.2.1", { page: "0.0.1" });
    chat.ensureChat(db, SIS);
    chat.sendFromWall(db, SIS, { contactId: chat.parentContact(db, SIS)!.id, presetId: chat.presets(db, SIS).find((x) => x.request)!.id });
  });
  await until("the queue is there", () => p.$("sum-bed").children[0]!.textContent === "2 forslag i køen");
  assert.equal(p.sum(), "3 ting trenger deg", "suggestions wait always, and are not counted");
  assert.deepEqual(p.$("sum-lines").children.map((x) => x.children[0]!.getAttribute("data-level")), ["bad", "warn", "wait"]);
  assert.match(p.lines()[0]!, /^Karis vegg har ingen høyttaler/);
  assert.match(p.lines()[1]!, /^kiosk-1 \(bunken hans\) viser en side fra før siste oppdatering/);
  p.$("sum-lines").children[2]!.children[0]!.click();
  assert.equal(p.$("tab-chat").getAttribute("aria-selected"), "true", "what she asked for is under Meldinger");
  assert.equal(p.$("sum-lines").hidden, true, "folded on every tab but the first");
  assert.equal(p.sum(), "3 ting trenger deg", "but counted there too");
  p.$("sum-what").click();
  assert.equal(p.$("sum-lines").hidden, false);
});

test("a flagged record is counted, and off the summary at once when it is decided", async (t) => {
  const p = await open(t, {}, (db) => { record(db, 1); crate.addFlag(db, "qobuz://album/1", "explicit", "qobuz"); });
  await until("it waits", () => p.lines().includes("1 merket plate venter på ja eller nei.›"));
  p.$("list").querySelector(".yes")!.click();
  assert.equal(p.sum(), "Ingenting trenger deg nå.");
});

test("a summary that could not be asked for never says that all is well", async (t) => {
  const p = await open(t);
  p.net.on = (_, path) => (path.includes("/needs") || path.includes("device/report") ? "gone" : undefined);
  p.doc.fire("visibilitychange");
  await until("it says so", () => p.sum() === "Fikk ikke spurt serveren om alt. Prøver igjen.");
  p.net.on = null;
  p.doc.fire("visibilitychange");
  await until("and is well again", () => p.sum().startsWith("Ingenting trenger deg"));
});

/* ── the kiosks ────────────────────────────────────────────────────────── */

test("an old page on a kiosk says so, with the reload beside it, and is quiet while that is under way", async (t) => {
  const p = await open(t, {}, () => laptop("kiosk-1", null, "192.0.2.1", { page: "0.0.1" }));
  p.$("sum-lines").children[0]!.children[0]!.click();
  assert.equal(p.$("health-panel").hidden, false);
  const box = p.$("health-panel").children[0]!, reload = box.querySelector('[data-act="kiosk-1.reload"]')!;
  assert.match(box.textContent, /Viser en side fra før siste oppdatering \(0\.0\.1\)\. Last siden på nytt/);
  assert.ok(reload.classList.contains("yes"));
  reload.click();
  await until("nothing needs the parent while the kiosk gets it", () => p.sum().startsWith("Ingenting trenger deg"));
  assert.match(p.$("health-panel").textContent, /Bedt om å laste siden på nytt/);
});

test("a laptop that is quiet needs somebody; a page that is away only when it has lasted", async (t) => {
  const p = await open(t, {}, () => {
    laptop("kiosk-1", null, "192.0.2.1", { heard: 3 * 3600 });
    laptop("kiosk-2", SIS, "192.0.2.2", { pageAt: 1800 });
  });
  assert.deepEqual(p.lines(), ["kiosk-1 (bunken hans) er stille.Sist hørt for 3 t siden. Er laptopen på?›"]);
  const hers = p.$("health-panel").children[1]!;
  assert.match(hers.textContent, /Viser ikke Platebunken nå, eller svarer ikke \(sist for 30 min siden\)/, "homework on another site is no fault");
  assert.equal(hers.querySelector("i")!.getAttribute("data-level"), "ok");
  forgetSeen();
  laptop("kiosk-1", null, "192.0.2.1"); laptop("kiosk-2", SIS, "192.0.2.2", { pageAt: 3 * 3600 });
  p.doc.fire("visibilitychange");
  await until("three hours is", () => p.lines()[0]?.startsWith("kiosk-2 (Karis vegg) viser ikke Platebunken, eller svarer ikke.Sist for 3 t siden."));
  forgetSeen();
  laptop("kiosk-1", null, "192.0.2.1"); laptop("kiosk-2", SIS, "192.0.2.2", { page: null });
  p.doc.fire("visibilitychange");
  await until("and never, since the server started", () => p.lines()[0]?.includes("Ikke siden serveren startet."));
});

test("a kiosk that is off is one line, and nobody is asked to choose another speaker (2026-12-28)", async (t) => {
  const contract = () => ({ at: Date.now(), maVersion: null, ok: false, problems: [`${KID}: speaker his-own no longer exists in MA (if its kiosk is on, choose it again in /admin)`], off: [], checked: { players: 2, albums: 2 } });
  const p = await open(t, { contract }, (db) => { save(db, { playerId: "his-own" }, KID); forgetSeen(); laptop("kiosk-1", null, "192.0.2.1", { heard: 3 * 3600 }); laptop("kiosk-2", SIS, "192.0.2.2"); });
  assert.deepEqual(p.lines(), ["kiosk-1 (bunken hans) er stille.Sist hørt for 3 t siden. Er laptopen på?›"]);
  laptop("kiosk-1", null, "192.0.2.1");
  p.doc.fire("visibilitychange");
  await until("on, and still gone: choose one", () => /^Høyttaleren til bunken hans finnes ikke lenger\.Velg en i Oppsett\./.test(p.lines()[0] ?? ""));
  forgetMachines(); laptop("kiosk-2", SIS, "192.0.2.2");
  p.doc.fire("visibilitychange");
  await until("not heard since the server started: look at the laptop first", () => /^Høyttaleren til bunken hans er borte\.Er laptopen på\? Hvis ikke, slå den på\./.test(p.lines()[0] ?? ""));
});

test("a laptop this phone knows, and the server has not heard since it started, is told once it has had time", async (t) => {
  const p = await open(t);
  const needs = needsNow(p.db, { contract: null, disk: null, videos: 0 });
  forgetMachines(); laptop("kiosk-1", null, "192.0.2.1");
  p.net.on = (_, path) => (path.includes("/needs") ? Response.json({ ...needs, upSec: 300 }) : undefined);
  p.doc.fire("visibilitychange");
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(p.sum(), "Ingenting trenger deg nå.", "five minutes after a start is no news");
  p.net.on = (_, path) => (path.includes("/needs") ? Response.json({ ...needs, upSec: 3600, version: "99.0.0" }) : undefined);
  p.doc.fire("visibilitychange");
  await until("an hour is", () => p.lines()[0]?.startsWith("kiosk-2 (Karis vegg) er stille.Ikke hørt siden serveren startet for 60 min siden."));
  assert.match(p.lines()[1]!, /^Denne siden er fra før siste oppdatering\./, "and a phone that has had /admin open since before a release is told too");
});

/* ── Oppsett ───────────────────────────────────────────────────────────── */

test("the studio's games and sounds are drawn for his kiosk, and a tick is saved (N1)", async (t) => {
  const p = await open(t, {}, (db) => save(db, { studioEnabled: true, studioGames: ["telle"] }, KID));
  await p.go("his", "setup");
  const box = await until("the games are drawn", () => p.$("kset-games-list").querySelector('[data-game="remiks"]'));
  assert.equal(p.$("kset-games").hidden, false);
  assert.equal(p.$("kset-games-list").querySelector('[data-game="telle"]')!.checked, true);
  assert.equal(p.$("kset-sets-list").querySelectorAll("input").length, 3);
  box.click();
  await until("it is saved", () => load(p.db, KID).studioGames.length === 2);
  assert.deepEqual(load(p.db, KID).studioGames, ["remiks", "telle"]);
  await until("and said under the thumb", () => p.toast().startsWith("Spillet er på."));
});

test("his room: his lights, which lamp is which, and a switch, on the card the lights have", async (t) => {
  const lamp = (id: string, name: string) => ({ id, name, on: false, available: true, brightness: null, modes: ["brightness"], rgb: null, kelvin: null, colorMode: null });
  const all = [lamp("light.a", "Taket"), lamp("light.b", "Hylla")];
  const ha = { call: async () => true, states: async () => [], watch() {}, onChange() {}, all: async () => all, scenes: async () => [], live: true, close() {} };
  const rooms = { of: (id: string) => (id === KID ? { svg: "<svg/>", v: "v1", lamps: [{ k: "tak", label: "Taklampe" }, { k: "stjerne", label: "Stjerna" }] } : null) };
  let db!: ReturnType<typeof openStore>;
  const p = await open(t, { rooms, light: { ...createRoomLight(openStore(":memory:"), ha as never, { playing: () => false, log: () => {} }) } }, (d) => { db = d; });
  await p.go("his", "setup");
  await until("his lights are there", () => p.$("light-list").querySelectorAll("input").length === 2);
  assert.equal(p.$("light-of").textContent, "Lysene på rommet hans");
  assert.equal(p.$("light-hers").hidden, true, "no moods and no Fest on his");
  assert.match(p.$("room-hint").textContent, /Velg lysene over først/);
  p.$("light-list").querySelectorAll("input")[1]!.click();
  await until("a light is his", () => lightParent(db, KID).lights.length === 1);
  await until("it can be chosen", () => p.$("room-lamps").querySelectorAll("select")[0]!.options.length === 2);
  const pick = p.$("room-lamps").querySelectorAll("select")[0]!;
  pick.value = lightParent(db, KID).lights[0]!; pick.fire("change");
  await until("the lamp is that light", () => Object.keys(lightParent(db, KID).lamps).join() === "tak");
  assert.equal(lightParent(db, KID).room, false, "still not shown to him");
  p.$("room-on").click();
  await until("and now it is", () => lightParent(db, KID).room);
  await p.go("hers", "setup");
  await until("hers says that there is no drawing", () => p.$("light-of").textContent === "Lysene på rommet hennes" && /ingen tegning/.test(p.$("room-hint").textContent));
  assert.equal(p.$("light-hers").hidden, false);
  assert.equal(p.$("room-on").checked, false);
  assert.deepEqual(lightParent(db, SIS).lights, []);
});

test("a tick for two on a retro game says nothing about a game that is not on screen (N5)", async (t) => {
  const games = [11, 12, 13].map((id) => ({ id, name: `Game ${id}`, platform: "nes", platformName: "NES", cover: null }));
  let away = [12];
  const romm = { list: async () => games.filter((g) => !away.includes(g.id)), playing: async () => null, status: () => ({ count: 2, missing: ["Game 12"], other: 0, at: null, error: null }) };
  const p = await open(t, { romm }, (db) => save(db, { gamesEnabled: true, gamesShown: [11, 13] }, KID));
  await p.go("his", "setup");
  const two = await until("the games are drawn", () => p.$("gm-list").querySelector(".gm-two"));
  assert.deepEqual(p.$("gm-list").querySelectorAll(".gm-show").map((c) => c.checked), [true, true], "every box on screen is ticked");
  two.click();
  await until("it is saved", () => load(p.db, KID).gamesForTwo.length === 1);
  away = [];
  assert.deepEqual(load(p.db, KID).gamesShown, [11, 13], "Game 12 is still hidden when its file comes back");
  assert.deepEqual(p.puts("/review/games"), [{ profile: KID, game: 11, two: true }]);
});

test("a speaker that could not be chosen: the reason stays, and the list shows the one that plays (N28)", async (t) => {
  const p = await open(t);
  p.net.on = (method, path) => (path.includes("/api/speaker/players") ? Response.json({ players: [{ id: "a", name: "A", current: true, takenBy: null }, { id: "b", name: "B", current: false, takenBy: null }] })
    : path.includes("/api/settings") && method === "PUT" ? Response.json({ error: "unknown player" }, { status: 400 }) : undefined);
  await p.go("his", "setup");
  const pick = p.$("kset-player");
  await until("the speakers are there", () => pick.options.length === 2);
  pick.value = "b"; pick.fire("change");
  await until("it is refused", () => p.$("kset-status").textContent.startsWith("Ikke lagret."));
  await new Promise((r) => setTimeout(r, 300));
  assert.match(p.$("kset-status").textContent, /kjenner ikke den høyttaleren/);
  assert.equal(pick.value, "a");
});

/** Typing on a computer: a key, and the browser calls the field changed as soon as it can be read as a time. */
const type = (f: El, ...seen: string[]) => { f.focus(); for (const v of seen) { f.fire("keydown", { key: "0" }); f.value = v; f.fire("change"); } };

test("a bedtime that is typed is saved once, when it is finished (N31)", async (t) => {
  const p = await open(t, {}, (db) => save(db, { bedtime: { from: "19:00", until: "07:00", starts: null } }, KID));
  await p.go("his", "setup");
  await until("the times are there", () => p.$("bt-from").value === "19:00");
  type(p.$("bt-from"), "02:00", "20:00", "20:03", "20:30");
  await new Promise((r) => setTimeout(r, 1500));
  assert.deepEqual(p.puts("bedtime"), [], "nothing on the way");
  assert.match(p.$("bt-status").textContent, /^Ikke lagret ennå/);
  p.$("bt-until").focus();
  await until("left, it is saved", () => load(p.db, KID).bedtime?.from === "20:30");
  assert.equal(p.puts("bedtime").length, 1);
  // From a picker, with no keys: a moment after it is still.
  const until2 = p.$("bt-until");
  for (const v of ["06:00", "06:30"]) { until2.value = v; until2.fire("change"); }
  await until("still, it is saved", () => load(p.db, KID).bedtime?.until === "06:30");
  assert.equal(p.puts("bedtime").length, 2);
});

test("her alarm, typed, is saved once too", async (t) => {
  const p = await open(t);
  await p.go("hers", "setup");
  await until("the clock is there", () => !p.$("alarm-box").hidden);
  type(p.$("alarm-time"), "00:00", "06:00", "06:04", "06:45");
  assert.deepEqual(p.puts("/review/alarm"), []);
  p.$("alarm-time").fire("keydown", { key: "Enter" });
  await until("Enter saves it", () => p.puts("/review/alarm").length === 1);
  assert.deepEqual(p.puts("/review/alarm"), [{ time: "06:45" }]);
});

/* ── Meldinger: a save that fails is said, and the control goes back (N29) ── */

test("every control in Meldinger says so when it could not save, and shows what is true", async (t) => {
  const p = await open(t, {}, (db) => {
    chat.ensureChat(db, SIS); chat.setChatEnabled(db, SIS, true);
    const gran = chat.addContact(db, SIS, { label: "Gran" });
    chat.redeemEnrol(db, chat.newEnrolCode(db, SIS, gran.id).code, "42");
    chat.sendFromWall(db, SIS, { contactId: chat.parentContact(db, SIS)!.id, presetId: chat.presets(db, SIS).find((x) => x.request)!.id });
  });
  await p.go("hers", "chat");
  await until("the messages are there", () => p.$("chat-switch").querySelector("input") && p.$("chat-contacts").children.length === 2);
  const said = async (what: string) => { await until(what, () => /Får ikke kontakt/.test(p.toast())); p.$("toast").querySelector(".toast-act")!.click(); };
  p.net.on = (method) => (method === "GET" ? undefined : "gone");

  const on = p.$("chat-switch").querySelector("input")!;
  on.click();
  await said("the switch");
  assert.deepEqual([on.checked, on.disabled, chat.chatEnabled(p.db, SIS)], [true, false, true]);

  const todo = p.$("chat-todos").querySelector("input")!;
  todo.click();
  await said("a reminder");
  assert.deepEqual([todo.checked, todo.disabled], [false, false]);

  const gran = p.$("chat-contacts").children[1]!, colour = gran.querySelector("input")!, was = colour.value;
  colour.value = "#123456"; colour.fire("change");
  await said("a colour");
  assert.equal(colour.value, was);

  for (const name of ["Koble fra", "Fjern"]) {
    const b = gran.querySelectorAll("button").find((x) => x.textContent === name)!;
    b.click(); b.click();
    await said(name);
    assert.equal(b.textContent, name, "and it can be tried again");
  }
  // A refusal is not a lost network, and it is a failure too.
  p.net.on = (method) => (method === "GET" ? undefined : Response.json({ ok: false, error: "Det gikk ikke, sier serveren på norsk." }, { status: 400 }));
  on.click();
  await until("a refusal", () => /sier serveren på norsk/.test(p.toast()));
  assert.equal(on.checked, true);
});

test("a bedtime that is another one tonight is told where it is set and in the summary, and the hours stand (2026-12-29)", async (t) => {
  // From tomorrow on: with a bedtime that has begun already there is nothing for "sleep now" to do, and this would fail every evening after seven.
  const d = new Date(Date.now() + 86_400_000), hours = { from: "19:00", until: "07:00", starts: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` };
  const p = await open(t, {}, (db) => { save(db, { bedtime: hours }, SIS); pressTonight(db, SIS, "now"); });
  assert.match(p.$("sum-bed").children[1]!.textContent, / sover til 07$/);
  await p.go("hers", "setup");
  await until("the card is drawn", () => /bare denne gangen/.test(p.$("bt-status").textContent));
  assert.match(p.$("bt-status").textContent, /^Alt unntatt musikken sover nå, til klokka 07:00\. Det er satt i Home Assistant/);
  assert.deepEqual([p.$("bt-from").value, p.$("bt-until").value], ["19:00", "07:00"]);
});

test("the prepared songs are ticked one by one, a refusal says so, and the tick goes back", async (t) => {
  const p = await open(t, {}, (db) => save(db, { studioEnabled: true, studioGames: ["refreng"] }, KID));
  const on = new Set(["a"]), all = () => ({ ok: true, songs: ["a", "b", "c"].map((id) => ({ id, title: "Sang " + id, artist: "Band", on: on.has(id) })) });
  p.net.on = (method, path) => (!path.startsWith("/api/review/sang") ? undefined : method === "GET" ? Response.json(all()) : on.size > 1 ? Response.json({ ok: false, error: "Høyst så mange sanger." }, { status: 409 }) : (on.add("b"), Response.json(all())));
  await p.go("his", "setup");
  const boxes = await until("his songs are drawn", () => { const x = p.$("kset-refreng-list").querySelectorAll("input"); return x.length === 3 ? [...x] : null; });
  assert.match(p.$("kset-refreng-status").textContent, /^1 av 3 sanger vises/);
  boxes[1].click();
  await until("two of them", () => /^2 av 3/.test(p.$("kset-refreng-status").textContent));
  assert.equal(p.$("kset-refreng-list").querySelectorAll("input")[1], boxes[1], "the box he pressed is still the same one");
  boxes[2].click();
  await until("it says why not", () => /Høyst så mange/.test(p.$("kset-refreng-status").textContent));
  assert.deepEqual([boxes[2].checked, boxes[2].disabled], [false, false]);
});

test("the plan from Home Assistant: how far it reaches, that the school's own has not come, and when it is too old", async (t) => {
  const { readSkoleplan, saveSkoleplan } = await import("../store/skoleplan.ts");
  const kept = (db: Parameters<typeof saveSkoleplan>[0], pid: string, updated: string) => saveSkoleplan(db, pid, readSkoleplan(JSON.stringify({ v: 1, updated, days: [{ date: "2999-01-14", source: "timetable", lessons: [{ from: "08:30", to: "09:15", subject: "Norsk" }] }] })));
  const p = await open(t, {}, (db) => kept(db, SIS, new Date().toISOString()));
  await p.go("hers", "week");
  await until("the line is there", () => /til 14\.1\./.test(p.$("plan-sent").textContent));
  assert.match(p.$("plan-sent").textContent, /ukeplan er ikke kommet/);
  await until("and where it came from", () => /fra Home Assistant/.test(p.$("plan-sum").textContent));
  const old = await open(t, {}, (db) => kept(db, SIS, "2026-01-01T00:00:00Z"));
  await old.go("hers", "week");
  await until("too old", () => /for gammel/.test(old.$("plan-sent").textContent));
});
