/**
 * Meldinger on her wall (docs/plans/2026-12-12-kiosk-chat.md §0.1, look C from the prototype).
 *
 *   - The chip in the top bar, where the note sat: "Meldinger" with M, or "Melding fra pappa"
 *     with the one breathing dot while something is new.
 *   - A new message drops from the chip as a speech bubble with "Lest" and "Svar M". It has a place
 *     of its own over her records, and covers none; ↓ from the chip goes into it, and the arrows
 *     among her records pass it by. Esc closes it, and it stays unread in the chip. Once she has
 *     seen it ("Lest", the thread or her day opened) it folds back into the chip, and the parent
 *     sees when. Nothing is read aloud: she reads it herself (the owner, 2026-12-24).
 *   - M opens the drawer on the right, her wall still beside it: her contacts on top, the thread,
 *     her presets as the biggest thing ("Be om" solid, "Pappa får en huskelapp"), "Det jeg har
 *     skrevet" (her recent texts, starred ones stay), the text field, "Pappa kan se meldingene".
 *
 * She is never shown whether anyone read what she wrote: no ticks, counts, "seen" or "typing".
 * The server decides whether chat is on (the parent's switch and this kiosk's device secret);
 * when it is not, this is the note as it always was: Pappa's words, and nothing to
 * send. Nothing lives here: the page asks every 5 s, hidden or not, so a reload loses nothing.
 */
import * as api from "./api.ts";
import { oneAtATime } from "./logic.ts";
import "./chat.css";

export interface ChatHost {
  /** The record on her speaker, for "Hør på denne plata!", or null. */
  playing(): { artist: string; title: string } | null;
  toast(text: string): void;
  /** At bedtime, what to say instead of opening the drawer; else null. The newest message still stands on her day. */
  asleep(): string | null;
  /** The wall and dock go inert while the drawer is open, and come back after. */
  setInert(on: boolean): void;
  /** Where the chip goes: after this element in the top bar. */
  chipAfter(): HTMLElement;
  /** Something changed that the day sheet shows (the newest message from Pappa). */
  changed(): void;
  /** Her day, where the newest message stands: what the chip opens while there is no drawer. */
  openDay(): void;
}

const POLL_MS = 5_000;
const FULL_MS = 60_000;

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const ICON = {
  check: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.6 18.2 3.8 12.4l1.5-1.5 4.3 4.3L18.9 6l1.5 1.5z"/></svg>`,
  send: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg>`,
  list: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3zm1 2v1h4V5zm-2 6v2h8v-2zm0 4v2h6v-2z"/></svg>`,
  disc: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm0 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/></svg>`,
  star: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/></svg>`,
  x: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/></svg>`,
  bubble: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>`,
};

/** "I dag", "I går", "torsdag", "12. mars", "12. mars 2025": how a day reads for her. */
export function dayLabel(d: Date, now = new Date()): string {
  const a = new Date(now); a.setHours(0, 0, 0, 0);
  const b = new Date(d); b.setHours(0, 0, 0, 0);
  const days = Math.round((a.getTime() - b.getTime()) / 864e5);
  if (days === 0) return "I dag";
  if (days === 1) return "I går";
  if (days > 1 && days < 7) return d.toLocaleDateString("nb", { weekday: "long" }).replace(/^./, (c) => c.toUpperCase());
  return d.toLocaleDateString("nb", { day: "numeric", month: "long", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}
const hm = (d: Date) => d.toLocaleTimeString("nb", { hour: "2-digit", minute: "2-digit" });

export function startChat(host: ChatHost) {
  let data: api.Chat | null = null;
  let latest = 0;
  /** Threads as fetched, by contact; the poll appends to them. */
  const threads = new Map<string, api.ChatMessage[]>();
  let open = false;
  let who = "";
  let draft = "";
  /** Heard while the drawer is open: "Ny" stays on it until she closes (the note's rule). */
  const justHeard = new Set<number>();
  let sending = false;

  const byId = (id: string) => data?.contacts.find((c) => c.id === id) ?? null;
  const on = () => !!data?.chat;

  /* ── the chip and the bubble ──────────────────────────────────────── */
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "vg-today vg-chatchip";
  chip.dataset.nav = ""; chip.dataset.key = "chat"; chip.dataset.chatOpen = "";
  chip.hidden = true;
  host.chipAfter().after(chip);
  const bubble = document.createElement("div");
  bubble.className = "vg-chatbubble";
  bubble.hidden = true;
  // In the wall itself, before her records: they make room, it scrolls with them, and a page or a room covers it.
  document.getElementById("vg-grid")!.before(bubble);
  let bubbleFor = 0;

  function newest(): api.ChatMessage | null {
    const n = data?.newest ?? null;
    return n && !n.heard ? n : null;
  }

  function paintWall(): void {
    const n = newest();
    const from = n ? byId(n.contactId) : null;
    chip.hidden = !on() && !n;
    chip.toggleAttribute("data-note", !!n);
    chip.innerHTML = n
      ? `<span class="vg-today__dot" aria-hidden="true"></span><span>Melding fra ${esc((from?.label ?? "").toLocaleLowerCase("nb"))}</span>${on() ? "<kbd>M</kbd>" : ""}`
      : `<span class="vg-chatchip__icon" aria-hidden="true">${ICON.bubble}</span><span>Meldinger</span><kbd>M</kbd>`;
    chip.setAttribute("aria-label", n ? `Melding fra ${from?.label ?? ""}` : "Meldinger");
    const show = !!n && !open && bubbleFor !== -n.id;
    bubble.hidden = !show;
    if (show && bubbleFor !== n!.id) {
      bubbleFor = n!.id;
      const c = from ?? { label: "", colour: "#3d6fd6" };
      bubble.style.setProperty("--c", c.colour);
      bubble.innerHTML = `<p class="vg-chatbubble__from"><span class="vg-chatav" aria-hidden="true">${esc(c.label.slice(0, 1))}</span><b>${esc(c.label)}</b><span>${hm(new Date(n!.at))}</span></p>
        <p class="vg-chatbubble__text">${esc(n!.text)}</p>
        <div class="vg-chatbubble__row"><button type="button" class="vg-chatbubble__seen" data-chat-seen>${ICON.check}<span>Lest</span></button>
        ${on() ? `<button type="button" class="vg-chatbubble__reply" data-chat-open>Svar <kbd>M</kbd></button>` : ""}</div>`;
    }
    // Its tail points at the chip.
    if (show) bubble.style.marginLeft = `${Math.max(0, Math.round(chip.getBoundingClientRect().left - bubble.parentElement!.getBoundingClientRect().left - parseFloat(getComputedStyle(bubble.parentElement!).paddingLeft)))}px`;
  }

  /* ── the server ───────────────────────────────────────────────────── */
  async function refresh(): Promise<void> {
    const got = await api.chat();
    if (!got) return;
    const flipped = !!data && data.chat !== got.chat;
    data = got;
    latest = Math.max(latest, got.latest);
    if (flipped) { threads.clear(); if (open) close(); }
    if (open) paintDrawer();
    paintWall();
    host.changed();
  }

  async function poll(): Promise<void> {
    const got = await api.chatSince(latest);
    if (!got) return;
    if (data && got.chat !== data.chat) return void refresh();
    latest = Math.max(latest, got.latest);
    if (!got.messages.length) return;
    for (const m of got.messages) {
      const t = threads.get(m.contactId);
      if (t && !t.some((x) => x.id === m.id)) t.push(m);
      if (!m.mine && data) data.newest = m;
    }
    // Arriving into the thread she has open: she is looking at it, so it is heard.
    const n = data?.newest;
    if (open && n && !n.heard && n.contactId === who) { justHeard.add(n.id); n.heard = true; void api.chatHeard(who, n.id); }
    if (open) paintDrawer();
    paintWall();
    host.changed();
  }

  /* ── seen ─────────────────────────────────────────────────────────── */
  function markHeard(m: api.ChatMessage): void {
    m.heard = true;
    if (data?.newest?.id === m.id) data.newest.heard = true;
    for (const t of threads.values()) for (const x of t) if (x.id === m.id) x.heard = true;
    paintWall();
    host.changed();
  }

  /** "Lest" on the bubble, or her day opened with the message in it: seen, and the parent is told when. */
  function seen(): void {
    const n = newest();
    if (!n) return;
    const had = bubble.contains(document.activeElement);
    markHeard(n);
    if (had) chip.focus();
    void api.chatHeard(n.contactId, n.id);
  }

  /* ── the drawer ───────────────────────────────────────────────────── */
  const drawerHost = document.createElement("div");
  drawerHost.className = "vg-chat-host";
  document.getElementById("vg")!.append(drawerHost);

  function threadHtml(list: api.ChatMessage[] | undefined, c: api.ChatContact): string {
    if (!list) return `<p class="vg-chat__empty">Henter …</p>`;
    if (!list.length) return `<p class="vg-chat__empty">Ingen meldinger ennå. Skriv noe til ${esc(c.label)}!</p>`;
    let last = "";
    return list.map((m) => {
      const day = dayLabel(new Date(m.at));
      const sep = day !== last ? `<p class="vg-chat__day">${esc(day)}</p>` : "";
      last = day;
      const isNew = !m.mine && (!m.heard || justHeard.has(m.id));
      return `${sep}<div class="vg-chat__msg ${m.mine ? "is-mine" : "is-theirs"}${isNew ? " is-new" : ""}">
        <p class="vg-chat__text">${esc(m.text)}</p>
        <span class="vg-chat__meta">${isNew ? `<b class="vg-chat__ny">Ny</b>` : ""}<time>${hm(new Date(m.at))}</time></span>
      </div>`;
    }).join("");
  }

  function presetBtn(p: api.ChatPreset, rec: { artist: string; title: string } | null): string {
    const extra = p.request
      ? `<small class="vg-chat__req">${ICON.list}Pappa får en huskelapp</small>`
      : p.music && rec ? `<small class="vg-chat__mus">${ICON.disc}${esc(rec.artist)} – ${esc(rec.title)}</small>` : "";
    return `<button type="button" class="vg-chat__btn${p.request ? " is-req" : ""}${p.music ? " is-mus" : ""}" data-cn data-chat-preset="${p.id}"><b>${esc(p.text)}</b>${extra}</button>`;
  }

  function paintDrawer(keep = true): void {
    // Closed while an answer was on its way (Esc right after Enter): nothing to draw, and nobody to close it.
    if (!data || !open) return;
    const c = byId(who);
    if (!c) return;
    const was = keep ? focusKey() : null;
    const typing = was === "[data-chat-field]" ? document.activeElement as HTMLTextAreaElement : null;
    const caret = typing && [typing.selectionStart, typing.selectionEnd] as const;
    const t0 = drawerHost.querySelector<HTMLElement>("[data-chat-thread]");
    const atBottom = !t0 || t0.scrollTop + t0.clientHeight > t0.scrollHeight - 40;
    const rec = host.playing();
    // No control that does nothing: the music preset shows only while a record is on.
    const ps = data.presets.filter((p) => (p.contactId === null || p.contactId === who) && (!p.music || rec));
    drawerHost.innerHTML = `<div class="vg-scrim vg-chat__scrim" data-chat-close></div>
    <aside class="vg-chat" role="dialog" aria-label="Meldinger" style="--c:${c.colour}">
      <header class="vg-chat__top">
        <nav class="vg-chat__people">${data.contacts.map((k) => {
          const hasNew = data!.newest && !data!.newest.heard && data!.newest.contactId === k.id;
          return `<button type="button" class="vg-chat__person${k.id === who ? " is-on" : ""}" data-cn data-chat-who="${esc(k.id)}" style="--c:${k.colour}" aria-pressed="${k.id === who}">
            <span class="vg-chat__av" aria-hidden="true">${esc(k.label.slice(0, 1))}</span><b>${esc(k.label)}</b>${hasNew ? `<i class="vg-chat__dot" aria-label="ny"></i>` : ""}</button>`;
        }).join("")}</nav>
        <button class="vg-sheet__x" type="button" data-cn data-chat-close aria-label="Lukk">${ICON.x}</button>
      </header>
      <section class="vg-chat__thread" data-chat-thread>${threadHtml(threads.get(who), c)}</section>
      <section class="vg-chat__say">
        <h3 class="vg-chat__h">Si til ${esc(c.label)}</h3>
        <div class="vg-chat__big">${ps.map((p) => presetBtn(p, rec)).join("")}</div>
        ${data.recents.length ? `<h3 class="vg-chat__h vg-chat__h--small">Det jeg har skrevet</h3>
        <div class="vg-chat__mine">${data.recents.map((r) => `<span class="vg-chat__rec${r.starred ? " is-star" : ""}"><button type="button" class="vg-chat__recsay" data-cn data-chat-recent="${esc(r.text)}">${esc(r.text)}</button><button type="button" class="vg-chat__recstar" data-cn data-chat-star="${esc(r.text)}" aria-pressed="${r.starred}" aria-label="${r.starred ? "Ta bort stjernen" : "Behold den"}">${ICON.star}</button></span>`).join("")}</div>` : ""}
        <div class="vg-chat__compose">
          <textarea class="vg-chat__field" rows="1" data-cn data-chat-field placeholder="Skriv til ${esc(c.label)} …" aria-label="Skriv selv">${esc(draft)}</textarea>
          <button type="button" class="vg-chat__send" data-cn data-chat-send>${ICON.send}<span>Send</span></button>
        </div>
        <p class="vg-chat__watched">${ICON.eye}Pappa kan se meldingene</p>
      </section>
    </aside>`;
    const t = drawerHost.querySelector<HTMLElement>("[data-chat-thread]")!;
    if (atBottom) t.scrollTop = t.scrollHeight; else t.scrollTop = t0!.scrollTop;
    grow();
    if (was) drawerHost.querySelector<HTMLElement>(was)?.focus({ preventScroll: true });
    // A new field starts with the cursor at its front: she types on where she was.
    if (caret) drawerHost.querySelector<HTMLTextAreaElement>("[data-chat-field]")?.setSelectionRange(...caret);
  }

  function focusKey(): string | null {
    const a = document.activeElement as HTMLElement | null;
    if (!a || !drawerHost.contains(a)) return null;
    for (const k of ["chatWho", "chatPreset", "chatRecent", "chatStar", "chatRead"]) {
      const v = a.dataset[k];
      if (v !== undefined) return `[data-${k.replace(/[A-Z]/g, (x) => `-${x.toLowerCase()}`)}="${CSS.escape(v)}"]`;
    }
    if (a.dataset.chatField !== undefined) return "[data-chat-field]";
    if (a.dataset.chatSend !== undefined) return "[data-chat-send]";
    return null;
  }

  function grow(): void {
    const f = drawerHost.querySelector<HTMLTextAreaElement>("[data-chat-field]");
    if (!f) return;
    f.style.height = "auto";
    f.style.height = `${Math.min(f.scrollHeight, 200)}px`;
  }

  async function pick(id: string): Promise<void> {
    who = id;
    hearThread();
    paintDrawer(false);
    drawerHost.querySelector<HTMLElement>(`[data-chat-who="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    if (!threads.has(id)) {
      const got = await api.chatThread(id);
      if (got) threads.set(id, got);
      if (open && who === id) { paintDrawer(); hearThread(); }
    }
  }

  /** Opening a thread is hearing it (the note's rule), but "Ny" stays until the drawer closes. */
  function hearThread(): void {
    const n = data?.newest;
    if (n && !n.heard && n.contactId === who) { justHeard.add(n.id); markHeard(n); void api.chatHeard(who, n.id); }
    for (const m of threads.get(who) ?? []) if (!m.mine && !m.heard) { justHeard.add(m.id); m.heard = true; }
  }

  function openDrawer(contactId?: string): boolean {
    if (!on() || !data?.contacts.length) return false;
    const sleeps = host.asleep();
    if (sleeps) return host.toast(sleeps), true;
    const n = newest();
    who = contactId ?? (n && byId(n.contactId) ? n.contactId : who && byId(who) ? who : data.contacts[0].id);
    open = true;
    host.setInert(true);
    paintWall();
    void pick(who).then(() => {
      const first = drawerHost.querySelector<HTMLElement>(draft ? "[data-chat-field]" : ".vg-chat__btn, [data-chat-field]");
      first?.focus({ preventScroll: true });
    });
    return true;
  }

  function close(): void {
    if (!open) return;
    open = false;
    justHeard.clear();
    drawerHost.innerHTML = "";
    host.setInert(false);
    paintWall();
    chip.focus({ preventScroll: true });
  }

  async function send(text: string, preset?: api.ChatPreset): Promise<void> {
    if (sending || !data) return;
    const words = text.trim();
    if (!preset && !words) return;
    sending = true;
    let out: Awaited<ReturnType<typeof api.chatSend>>;
    try {
      out = await api.chatSend(preset ? { contactId: who, presetId: preset.id, playing: preset.music ? host.playing() : null } : { contactId: who, text: words });
    } finally { setTimeout(() => { sending = false; }, 600); } // a double tap is one message
    const c = byId(who);
    if (!out) { host.toast("Det gikk ikke akkurat nå. Prøv igjen litt senere."); return; }
    const t = threads.get(who);
    if (t && !t.some((x) => x.id === out.message.id)) t.push(out.message);
    if (!preset) {
      draft = "";
      const i = data.recents.findIndex((r) => r.text === words);
      const star = i >= 0 && data.recents[i].starred;
      if (i >= 0) data.recents.splice(i, 1);
      if (words.length <= 200 && !words.includes("\n")) data.recents.splice(star ? 0 : data.recents.filter((r) => r.starred).length, 0, { text: words, starred: star });
    }
    host.toast(out.request ? `Sendt til ${(c?.label ?? "").toLocaleLowerCase("nb")}. Pappa får en huskelapp.` : `Sendt til ${(c?.label ?? "").toLocaleLowerCase("nb")}`);
    paintDrawer();
    const th = drawerHost.querySelector<HTMLElement>("[data-chat-thread]");
    th?.scrollTo({ top: th.scrollHeight, behavior: "smooth" });
    if (!preset) void refresh(); // the server's trim of her recent texts
  }

  /* ── pointer ──────────────────────────────────────────────────────── */
  document.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-chat-open],[data-chat-close],[data-chat-who],[data-chat-preset],[data-chat-recent],[data-chat-star],[data-chat-seen],[data-chat-send]");
    if (!t) return;
    e.stopPropagation();
    if (t.dataset.chatOpen !== undefined) { if (!openDrawer() && newest()) host.openDay(); return; }
    if (t.dataset.chatClose !== undefined) return close();
    if (t.dataset.chatWho) return void pick(t.dataset.chatWho);
    if (t.dataset.chatPreset) { const p = data?.presets.find((x) => x.id === Number(t.dataset.chatPreset)); if (p) void send(p.text, p); return; }
    if (t.dataset.chatRecent !== undefined) return void send(t.dataset.chatRecent);
    if (t.dataset.chatStar !== undefined) {
      const r = data?.recents.find((x) => x.text === t.dataset.chatStar);
      if (r) { r.starred = !r.starred; void api.chatStar(r.text, r.starred); paintDrawer(); }
      return;
    }
    if (t.dataset.chatSeen !== undefined) return seen();
    if (t.dataset.chatSend !== undefined) return void send(draft);
  }, true);
  document.addEventListener("input", (e) => {
    const f = e.target as HTMLTextAreaElement;
    if (f.dataset?.chatField === undefined) return;
    draft = f.value;
    grow();
  });

  /* ── keys, while the drawer is open (main.ts hands them over) ─────── */
  type Dir = "up" | "down" | "left" | "right";
  function nearest(dir: Dir, from: HTMLElement): HTMLElement | null {
    const a = from.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best: HTMLElement | null = null, bd = Infinity;
    for (const el of Array.from(drawerHost.querySelectorAll<HTMLElement>("[data-cn]"))) {
      if (el === from || !el.getClientRects().length) continue;
      const b = el.getBoundingClientRect();
      const ok = dir === "up" ? b.bottom <= a.top + 4 : dir === "down" ? b.top >= a.bottom - 4 : dir === "left" ? b.right <= a.left + 4 : b.left >= a.right - 4;
      if (!ok) continue;
      const dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
      const d = dir === "up" || dir === "down" ? Math.abs(dy) + Math.abs(dx) * 2.2 : Math.abs(dx) + Math.abs(dy) * 2.2;
      if (d < bd) { bd = d; best = el; }
    }
    return best;
  }

  function key(e: KeyboardEvent): void {
    const a = document.activeElement as HTMLElement | null;
    const inField = a?.dataset.chatField !== undefined;
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (inField && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(draft); return; }
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const t = drawerHost.querySelector<HTMLElement>("[data-chat-thread]");
      t?.scrollBy({ top: (e.key === "PageUp" ? -1 : 1) * t.clientHeight * 0.8, behavior: "smooth" });
      return;
    }
    const dir = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as Record<string, Dir>)[e.key];
    if (dir && a && drawerHost.contains(a)) {
      if (inField) {
        const f = a as HTMLTextAreaElement;
        const atStart = f.selectionStart === 0 && f.selectionEnd === 0, atEnd = f.selectionStart === f.value.length;
        if (!((dir === "up" || dir === "left") && atStart) && !((dir === "down" || dir === "right") && atEnd)) return;
      }
      const n = nearest(dir, a);
      if (n) { e.preventDefault(); n.focus({ preventScroll: true }); n.scrollIntoView({ block: "nearest" }); }
      return;
    }
    // A tap on the drawer itself left her on nothing: the arrows start on the first thing in it.
    if (dir) { e.preventDefault(); drawerHost.querySelector<HTMLElement>(".vg-chat__btn, [data-chat-field]")?.focus({ preventScroll: true }); return; }
    if (e.key === "Enter" && a?.tagName === "BUTTON") return; // the browser clicks it
    // Just start typing: a letter goes to the field.
    if (!inField && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== " ") {
      drawerHost.querySelector<HTMLTextAreaElement>("[data-chat-field]")?.focus();
    }
  }

  /** The arrows between the chip and the bubble under it; false when the wall should move her. */
  function arrow(dir: Dir): boolean {
    const a = document.activeElement as HTMLElement | null;
    if (bubble.hidden) return false;
    const inside = Array.from(bubble.querySelectorAll<HTMLElement>("button")), i = a ? inside.indexOf(a as HTMLButtonElement) : -1;
    if (i < 0) { if (a !== chip || dir !== "down") return false; inside[0]?.focus(); return true; }
    if (dir === "down") return false;
    (dir === "up" ? chip : inside[i + (dir === "right" ? 1 : -1)] ?? a)?.focus();
    return true;
  }

  /** The day sheet's note place: the newest message from Pappa. */
  function dayBlock(): string {
    const n = data?.newest;
    if (!n) return "";
    const c = byId(n.contactId);
    return `<h3 class="vg-day__h">Fra ${esc(c?.label ?? "")}</h3>
      <section class="vg-note${n.heard ? "" : " is-new"}" aria-label="Melding">
        <p class="vg-note__text">${esc(n.text)}</p>
      </section>`;
  }

  void refresh();
  // Like the alarm's poll, it keeps going while the page is hidden: nothing is lost behind a blank screen.
  // A slow answer is not asked again over itself (logic.ts oneAtATime).
  const pollTick = oneAtATime(poll);
  setInterval(() => void pollTick(), POLL_MS);
  setInterval(() => void refresh(), FULL_MS);
  addEventListener("resize", () => { if (!bubble.hidden) { bubbleFor = 0; paintWall(); } });

  return {
    isOpen: () => open,
    /** M on her wall. False when chat is off (then M does nothing). */
    open: () => openDrawer(),
    close,
    key,
    arrow,
    dayBlock,
    /** Her day opened with the message in it. */
    dayOpened: seen,
    /** Esc on the wall closes the bubble; the message stays unread, in the chip. */
    hideBubble: () => {
      const n = newest();
      if (!n || bubble.hidden) return false;
      const had = bubble.contains(document.activeElement);
      bubbleFor = -n.id; paintWall();
      if (had) chip.focus();
      return true;
    },
    hasNewest: () => !!data?.newest,
  };
}

export type ChatApi = ReturnType<typeof startChat>;
