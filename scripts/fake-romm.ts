/**
 * A fake RomM for the games room (PROTOTYPE): the API shapes of RomM 5.5.2 that romm.ts reads,
 * 33 invented games with generated covers, and a stand-in player at /rom/{id}/ejs that sends the
 * same headers as RomM's nginx (COEP require-corp, COOP same-origin) and reports what the browser
 * gave it: crossOriginIsolated, SharedArrayBuffer, the gamepads, and whether its session cookie came.
 *
 *   node scripts/fake-romm.ts                 port 47400
 *   FAKE_ROMM_PORT=… FAKE_ROMM_CORP=none …    without the CORP header RomM's proxy must add: the
 *                                             player is then blocked in the play page's frame
 *
 * Every title and picture is made up here. No real game, no real art, no network.
 */
import { createServer } from "node:http";

const PORT = Number(process.env.FAKE_ROMM_PORT ?? 47400);
/** RomM 5.5.2 sends none; `same-site` is what its reverse proxy must add for framing. */
const CORP = process.env.FAKE_ROMM_CORP ?? "same-site";

const PLATFORMS = [
  { id: 1, slug: "nes", name: "Nintendo Entertainment System", aspect: 0.72 },
  { id: 2, slug: "genesis", name: "Sega Mega Drive", aspect: 0.7 },
  { id: 3, slug: "sms", name: "Sega Master System", aspect: 0.7 },
  { id: 4, slug: "n64", name: "Nintendo 64", aspect: 1.37 },
  { id: 5, slug: "psx", name: "PlayStation", aspect: 1 },
] as const;

const TITLES = [
  "Moose Rocket", "Pixel Pancake Panic", "Captain Wobble", "Lava Llama", "Snowball Brothers", "Turbo Turtle Rally",
  "Ghost Garden", "Kitten Kart", "Space Waffle", "Robo Rabbit", "Dino Disco", "Bubble Castle",
  "Frog Knight", "Penguin Post", "Mega Mole", "Comet Kids", "Banana Bandits", "Cloud Hopper",
  "Owl Patrol", "Jelly Jump", "Super Sock Saga", "Volcano Valley", "Starfish Racers", "Tiny Tank",
  "Candy Caverns", "Wizard Walrus", "Rocket Raccoon Run", "Pirate Puffin", "Neon Ninja Cat", "Marble Mountain",
  "Hedgehog Hotel", "Gravity Goat", "Lighthouse Lane",
];

const games = TITLES.map((name, i) => {
  const p = PLATFORMS[i % PLATFORMS.length]!;
  return { id: 101 + i, name, platform: p, fs: `${name.replace(/\W+/g, "_")}.${p.slug === "psx" ? "chd" : "zip"}`, ts: `2026121${i % 10}` };
});

/** A deterministic little random from a number. */
const rnd = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

function cover(g: (typeof games)[number]): string {
  const r = rnd(g.id * 7919);
  const W = 600, H = Math.round(W / g.platform.aspect);
  const hue = Math.floor(r() * 360), hue2 = (hue + 40 + Math.floor(r() * 140)) % 360;
  const shapes = Array.from({ length: 7 }, () => {
    const x = r() * W, y = H * 0.25 + r() * H * 0.6, s = 30 + r() * 120;
    return r() > 0.5
      ? `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(s / 2).toFixed(0)}" fill="hsl(${(hue2 + r() * 60) | 0} 90% ${55 + r() * 25 | 0}%)" opacity=".85"/>`
      : `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${s.toFixed(0)}" height="${(s * .6).toFixed(0)}" rx="10" transform="rotate(${(r() * 50 - 25) | 0} ${x | 0} ${y | 0})" fill="hsl(${(hue + 180) % 360} 80% 60%)" opacity=".8"/>`;
  }).join("");
  // A hero: a round creature with eyes, so every box has a face to recognise.
  const hx = W * (0.35 + r() * 0.3), hy = H * 0.62, hr = Math.min(W, H) * 0.2;
  const hero = `<g><ellipse cx="${hx}" cy="${hy + hr * .9}" rx="${hr}" ry="${hr * .18}" fill="#000" opacity=".25"/>
    <circle cx="${hx}" cy="${hy}" r="${hr}" fill="hsl(${hue2} 85% 62%)" stroke="#111" stroke-width="8"/>
    <circle cx="${hx - hr * .35}" cy="${hy - hr * .2}" r="${hr * .22}" fill="#fff" stroke="#111" stroke-width="5"/><circle cx="${hx - hr * .3}" cy="${hy - hr * .18}" r="${hr * .09}" fill="#111"/>
    <circle cx="${hx + hr * .35}" cy="${hy - hr * .2}" r="${hr * .22}" fill="#fff" stroke="#111" stroke-width="5"/><circle cx="${hx + hr * .4}" cy="${hy - hr * .18}" r="${hr * .09}" fill="#111"/>
    <path d="M${hx - hr * .4} ${hy + hr * .3} q${hr * .4} ${hr * .4} ${hr * .8} 0" stroke="#111" stroke-width="7" fill="none" stroke-linecap="round"/></g>`;
  const title = `<text x="${W / 2}" y="${H * 0.2}" text-anchor="middle" font-family="Impact, Arial Black, sans-serif" font-size="${Math.min(68, 1100 / g.name.length)}" fill="#fff" stroke="#111" stroke-width="5" paint-order="stroke" letter-spacing="1">${g.name.toUpperCase()}</text>`;
  const bg = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 70% 35%)"/><stop offset="1" stop-color="hsl(${hue2} 75% 55%)"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>`;
  // Each console's box, roughly: a frame that says which shelf it came from, without a logo.
  const frame: Record<string, string> = {
    nes: `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#111" stroke-width="36"/><rect x="18" y="${H - 70}" width="${W - 36}" height="52" fill="#111"/><g fill="#c33">${Array.from({ length: 8 }, (_, k) => `<rect x="${40 + k * 22}" y="${H - 58}" width="12" height="28"/>`).join("")}</g>`,
    genesis: `<rect x="0" y="0" width="${W}" height="${H * .09}" fill="#111"/><rect x="0" y="${H * .09}" width="${W}" height="10" fill="#d22"/><g stroke="#555" stroke-width="2">${Array.from({ length: 12 }, (_, k) => `<line x1="0" y1="${4 + k * 4}" x2="${W}" y2="${4 + k * 4}"/>`).join("")}</g>`,
    sms: `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#f4f4f4" stroke-width="34"/><g stroke="#ccc" stroke-width="2">${Array.from({ length: 14 }, (_, k) => `<line x1="${k * 45}" y1="0" x2="${k * 45}" y2="${H}"/>`).join("")}</g><rect x="17" y="${H - 60}" width="${W - 34}" height="44" fill="#e11"/>`,
    n64: `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#111" stroke-width="22"/><rect x="11" y="11" width="${W * .18}" height="${H - 22}" fill="#111"/><g>${["#e22", "#2a2", "#26e", "#fc0"].map((c, k) => `<rect x="${30}" y="${30 + k * 30}" width="40" height="22" fill="${c}"/>`).join("")}</g>`,
    psx: `<rect x="0" y="0" width="${W * .08}" height="${H}" fill="#111"/><rect x="${W * .08}" y="${H - 46}" width="${W}" height="46" fill="#111"/><g transform="translate(${W * .04} ${H * .1})">${["#e22", "#fc0", "#2a2", "#26e"].map((c, k) => `<rect x="-10" y="${k * 26}" width="20" height="20" fill="${c}"/>`).join("")}</g>`,
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${bg}${shapes}${hero}${title}${frame[g.platform.slug]}</svg>`;
}

const simpleRom = (g: (typeof games)[number]) => ({
  id: g.id, name: g.name, fs_name: g.fs, slug: g.name.toLowerCase().replace(/\W+/g, "-"),
  platform_id: g.platform.id, platform_slug: g.platform.slug, platform_fs_slug: g.platform.slug,
  platform_custom_name: null, platform_display_name: g.platform.name,
  url_cover: "", missing_from_fs: false,
  path_cover_small: `/assets/romm/resources/roms/${g.platform.id}/${g.id}/cover/small.svg?ts=${g.ts}`,
  path_cover_large: `/assets/romm/resources/roms/${g.platform.id}/${g.id}/cover/big.svg?ts=${g.ts}`,
});

function player(id: number, cookie: boolean): string {
  const g = games.find((x) => x.id === id);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>fake RomM player</title>
<style>html,body{margin:0;height:100%;background:#0b0b14;color:#eee;font:15px/1.4 system-ui,sans-serif;overflow:hidden}
canvas{position:absolute;inset:0;width:100%;height:100%}
#rep{position:absolute;right:12px;bottom:12px;background:rgb(0 0 0/.7);padding:10px 14px;border-radius:8px;font:13px/1.5 ui-monospace,monospace;white-space:pre}
#bar{position:absolute;left:0;right:0;bottom:0;height:44px;background:rgb(0 0 0/.55);display:flex;gap:8px;align-items:center;padding:0 12px;font-size:13px;color:#aaa}
</style><body><canvas id="c"></canvas><div id="bar">fake EmulatorJS bar · ${g ? g.platform.name : "?"} · a stand-in for RomM's player</div><pre id="rep"></pre>
<script>
const c = document.getElementById("c"), x = c.getContext("2d");
let px = .5, py = .5, t = 0, keys = {};
addEventListener("keydown", (e) => keys[e.key] = 1); addEventListener("keyup", (e) => keys[e.key] = 0);
function report() {
  let pads = [];
  try { pads = Array.from(navigator.getGamepads()).filter(Boolean).map((p) => p.id.slice(0, 30) + " [" + p.buttons.map((b, i) => b.pressed ? i : "").filter(String).join(",") + "]"); } catch (e) { pads = ["error: " + e.name]; }
  document.getElementById("rep").textContent =
    "crossOriginIsolated  " + self.crossOriginIsolated + "\\n" +
    "SharedArrayBuffer    " + (typeof SharedArrayBuffer === "function") + "\\n" +
    "gamepads             " + (pads.length ? pads.join(" | ") : "none connected") + "\\n" +
    "session cookie       " + ${cookie} + "\\n" +
    "focus                " + document.hasFocus();
}
function frame() {
  const w = c.width = innerWidth, h = c.height = innerHeight; t++;
  const pad = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).find(Boolean);
  const ax = pad ? pad.axes[0] || 0 : 0, ay = pad ? pad.axes[1] || 0 : 0;
  px = Math.min(.95, Math.max(.05, px + (ax + (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) * .006));
  py = Math.min(.9, Math.max(.1, py + (ay + (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0)) * .006));
  x.fillStyle = "#101830"; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { x.fillStyle = "hsl(" + (i * 9 + t) % 360 + " 70% 50%)"; x.fillRect((i * 97 + t * 2) % w, h * .8 + Math.sin(i + t / 20) * 10, 40, h); }
  x.fillStyle = "#ffd23f"; x.beginPath(); x.arc(px * w, py * h, 34, 0, 7); x.fill();
  x.fillStyle = "#fff"; x.font = "bold 40px system-ui"; x.textAlign = "center"; x.fillText(${JSON.stringify(g?.name ?? "?")}, w / 2, 70);
  requestAnimationFrame(frame);
}
frame(); report(); setInterval(report, 500);
</script></body></html>`;
}

createServer((req, res) => {
  const u = new URL(req.url ?? "/", "http://localhost");
  const send = (code: number, type: string, body: string, extra: Record<string, string> = {}) => {
    res.writeHead(code, { "content-type": type, ...extra }); res.end(body);
  };
  const jsonOut = (v: unknown, code = 200) => send(code, "application/json", JSON.stringify(v));
  const authed = /^Bearer rmm_/.test(req.headers.authorization ?? "") || /romm_session=/.test(req.headers.cookie ?? "");
  const p = u.pathname;

  if (p === "/api/heartbeat") return jsonOut({ SYSTEM: { VERSION: "5.5.2-fake" }, FRONTEND: { DISABLE_USERPASS_LOGIN: false } });
  if (p.startsWith("/api/") && !authed) return jsonOut({ detail: "Not authenticated" }, 401);
  if (p === "/api/platforms") return jsonOut(PLATFORMS.map((x) => ({ id: x.id, slug: x.slug, fs_slug: x.slug, name: x.name, custom_name: null, display_name: x.name, rom_count: games.filter((g) => g.platform.id === x.id).length })));
  const coll = { id: 1, name: "Barnas spill", description: "", rom_ids: games.map((g) => g.id), rom_count: games.length, is_public: true, is_favorite: false, is_virtual: false, is_smart: false, user_id: 2, owner_username: "kids", url_cover: "", path_cover_small: null, path_cover_large: null };
  if (p === "/api/collections") return jsonOut([coll]);
  if (p === "/api/collections/1") return jsonOut(coll);
  if (p === "/api/roms") {
    const limit = Math.min(1000, Math.max(1, Number(u.searchParams.get("limit") ?? 50)));
    const offset = Math.max(0, Number(u.searchParams.get("offset") ?? 0));
    const all = u.searchParams.get("collection_id") === "1" ? games : [];
    return jsonOut({ items: all.slice(offset, offset + limit).map(simpleRom), total: all.length, limit, offset, char_index: {}, rom_id_index: [] });
  }
  const cm = /^\/assets\/romm\/resources\/roms\/\d+\/(\d+)\/cover\/(big|small)\.svg$/.exec(p);
  if (cm) {
    const g = games.find((x) => x.id === Number(cm[1]));
    // RomM's nginx sends a sandbox CSP and nosniff on resources; so does this.
    return g ? send(200, "image/svg+xml", cover(g), { "content-security-policy": "sandbox", "x-content-type-options": "nosniff", "cache-control": "max-age=3600" }) : send(404, "text/plain", "no");
  }
  if (p === "/login") {
    // Stands in for RomM's POST /api/login: a session cookie as RomM sets it (HttpOnly, SameSite=Strict).
    return send(200, "text/html", "<p>logged in as the kids' account (fake)</p>", { "set-cookie": "romm_session=fake-kids-session; Path=/; HttpOnly; SameSite=Strict" });
  }
  const pm = /^\/rom\/(\d+)\/ejs$/.exec(p);
  if (pm) {
    const h: Record<string, string> = { "cross-origin-embedder-policy": "require-corp", "cross-origin-opener-policy": "same-origin" };
    if (CORP !== "none") h["cross-origin-resource-policy"] = CORP;
    return send(200, "text/html; charset=utf-8", player(Number(pm[1]), /romm_session=/.test(req.headers.cookie ?? "")), h);
  }
  return send(404, "text/plain", "not found");
}).listen(PORT, "127.0.0.1", () => console.log(`fake RomM on http://localhost:${PORT} (CORP on the player: ${CORP})`));
