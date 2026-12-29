/**
 * A small MQTT 3.1.1 client over plain TCP, for the Home Assistant bridge (haBridge.ts).
 *
 * Why not a library: the server has no runtime dependency (ARCHITECTURE §store), and the
 * bridge needs only a sliver of the protocol: connect with a login and a last will, publish
 * at QoS 0 (retained or not), subscribe at QoS 0, and keep the line alive. The broker is
 * HA's Mosquitto on the LAN, without TLS (infra, 2026-11-30). Mosquitto speaks 3.1.1 to
 * clients even though HA itself connects with 5.
 *
 * It never throws into the server: a broker that is down is a log line and a reconnect with
 * back-off. The alarm rings whether or not HA hears about it (plan §6).
 */
import { createConnection, type Socket } from "node:net";

// ── Packets (pure) ───────────────────────────────────────────────────────────────────────────

const CONNECT = 1, CONNACK = 2, PUBLISH = 3, PUBACK = 4, SUBSCRIBE = 8, SUBACK = 9, PINGREQ = 12, PINGRESP = 13;

function utf8(s: string): Buffer {
  const b = Buffer.from(s, "utf8");
  const len = Buffer.alloc(2);
  len.writeUInt16BE(b.length);
  return Buffer.concat([len, b]);
}

/** The variable-length "remaining length" of the fixed header (1–4 bytes). */
export function encodeLength(n: number): Buffer {
  const out: number[] = [];
  do {
    let byte = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) byte |= 0x80;
    out.push(byte);
  } while (n > 0);
  return Buffer.from(out);
}

function packet(first: number, body: Buffer): Buffer {
  return Buffer.concat([Buffer.from([first]), encodeLength(body.length), body]);
}

export interface ConnectOptions {
  clientId: string;
  username?: string;
  password?: string;
  keepaliveS: number;
  will?: { topic: string; payload: string; retain: boolean };
}

export function encodeConnect(o: ConnectOptions): Buffer {
  let flags = 0x02; // clean session
  if (o.will) flags |= 0x04 | (o.will.retain ? 0x20 : 0); // will flag, QoS 0
  if (o.username) flags |= 0x80;
  if (o.username && o.password) flags |= 0x40;
  const keep = Buffer.alloc(2);
  keep.writeUInt16BE(o.keepaliveS);
  const parts = [utf8("MQTT"), Buffer.from([4, flags]), keep, utf8(o.clientId)];
  if (o.will) parts.push(utf8(o.will.topic), utf8(o.will.payload));
  if (o.username) parts.push(utf8(o.username));
  if (o.username && o.password) parts.push(utf8(o.password));
  return packet(CONNECT << 4, Buffer.concat(parts));
}

/** QoS 0 only: no packet id. */
export function encodePublish(topic: string, payload: string, retain: boolean): Buffer {
  return packet((PUBLISH << 4) | (retain ? 1 : 0), Buffer.concat([utf8(topic), Buffer.from(payload, "utf8")]));
}

export function encodeSubscribe(packetId: number, filters: string[]): Buffer {
  const id = Buffer.alloc(2);
  id.writeUInt16BE(packetId);
  return packet((SUBSCRIBE << 4) | 0x02, Buffer.concat([id, ...filters.map((f) => Buffer.concat([utf8(f), Buffer.from([0])]))]));
}

export const PINGREQ_PACKET = Buffer.from([PINGREQ << 4, 0]);

export interface Packet { type: number; flags: number; body: Buffer }

/** Whole packets off the front of `buf`; `rest` is an incomplete tail to keep for the next read. */
export function readPackets(buf: Buffer): { packets: Packet[]; rest: Buffer } {
  const packets: Packet[] = [];
  let i = 0;
  for (;;) {
    if (buf.length - i < 2) break;
    let len = 0, mul = 1, j = i + 1, done = false;
    for (let k = 0; k < 4 && j < buf.length; k++, j++) {
      len += (buf[j] & 0x7f) * mul;
      mul *= 128;
      if ((buf[j] & 0x80) === 0) { done = true; j++; break; }
    }
    if (!done || buf.length - j < len) break;
    packets.push({ type: buf[i] >> 4, flags: buf[i] & 0x0f, body: buf.subarray(j, j + len) });
    i = j + len;
  }
  return { packets, rest: buf.subarray(i) };
}

/** A PUBLISH's topic and payload; `packetId` only when QoS > 0 (it must then be acknowledged). */
export function parsePublish(p: Packet): { topic: string; payload: string; packetId: number | null } {
  const tlen = p.body.readUInt16BE(0);
  const topic = p.body.subarray(2, 2 + tlen).toString("utf8");
  const qos = (p.flags >> 1) & 0x03;
  let at = 2 + tlen;
  let packetId: number | null = null;
  if (qos > 0) { packetId = p.body.readUInt16BE(at); at += 2; }
  return { topic, payload: p.body.subarray(at).toString("utf8"), packetId };
}

/** Does `topic` match a subscription filter with `+` and `#`? */
export function topicMatches(filter: string, topic: string): boolean {
  const f = filter.split("/"), t = topic.split("/");
  for (let i = 0; i < f.length; i++) {
    if (f[i] === "#") return true;
    if (i >= t.length) return false;
    if (f[i] !== "+" && f[i] !== t[i]) return false;
  }
  return f.length === t.length;
}

// ── The client ───────────────────────────────────────────────────────────────────────────────

export interface MqttOptions {
  host: string;
  port: number;
  username?: string;
  password?: string;
  clientId: string;
  /** Published retained as "offline" by the broker when the line drops; "online" on connect. */
  statusTopic: string;
  subscriptions: string[];
  onConnect(): void;
  /** `retained`: the broker kept it from before, so nobody did anything now. */
  onMessage(topic: string, payload: string, retained: boolean): void;
  log?(line: string): void;
}

export interface MqttClient {
  publish(topic: string, payload: string, retain?: boolean): void;
  readonly connected: boolean;
  close(): void;
}

const KEEPALIVE_S = 60;
const CONNACK_CODES = ["accepted", "bad protocol", "client id refused", "server unavailable", "bad username or password", "not authorised"];

export function connectMqtt(o: MqttOptions): MqttClient {
  const log = o.log ?? ((l: string) => console.log(`[mqtt] ${l}`));
  let socket: Socket | null = null;
  let ready = false;
  let closed = false;
  let backoff = 2_000;
  let ping: NodeJS.Timeout | null = null;
  let lastHeard = 0;
  let wasUp = false;

  function open(): void {
    if (closed) return;
    let buf = Buffer.alloc(0);
    const s = createConnection({ host: o.host, port: o.port });
    socket = s;
    s.setNoDelay(true);
    s.on("connect", () => {
      lastHeard = Date.now();
      s.write(encodeConnect({
        clientId: o.clientId, username: o.username, password: o.password, keepaliveS: KEEPALIVE_S,
        will: { topic: o.statusTopic, payload: "offline", retain: true },
      }));
    });
    s.on("data", (chunk) => {
      lastHeard = Date.now();
      const r = readPackets(Buffer.concat([buf, chunk]));
      buf = Buffer.from(r.rest);
      for (const p of r.packets) handle(s, p);
    });
    s.on("error", (e) => { if (wasUp || backoff <= 2_000) log(`${o.host}:${o.port}: ${e.message}`); });
    s.on("close", () => {
      if (ping) clearInterval(ping);
      ping = null;
      if (ready) log("connection closed");
      ready = false;
      socket = null;
      if (closed) return;
      setTimeout(open, backoff).unref();
      backoff = Math.min(backoff * 2, 60_000);
    });
  }

  function handle(s: Socket, p: Packet): void {
    switch (p.type) {
      case CONNACK: {
        const rc = p.body[1] ?? 255;
        if (rc !== 0) {
          log(`refused: ${CONNACK_CODES[rc] ?? rc}`);
          backoff = 60_000; // a wrong password does not get better by hammering
          s.destroy();
          return;
        }
        ready = true;
        wasUp = true;
        backoff = 2_000;
        log(`connected to ${o.host}:${o.port}`);
        s.write(encodePublish(o.statusTopic, "online", true));
        if (o.subscriptions.length) s.write(encodeSubscribe(1, o.subscriptions));
        ping = setInterval(() => {
          if (Date.now() - lastHeard > KEEPALIVE_S * 1500) { log("no answer from the broker; reconnecting"); s.destroy(); return; }
          s.write(PINGREQ_PACKET);
        }, (KEEPALIVE_S / 2) * 1000);
        ping.unref();
        try { o.onConnect(); } catch (e) { log(`onConnect: ${(e as Error).message}`); }
        break;
      }
      case PUBLISH: {
        const m = parsePublish(p);
        if (m.packetId !== null) s.write(Buffer.from([PUBACK << 4, 2, m.packetId >> 8, m.packetId & 0xff]));
        try { o.onMessage(m.topic, m.payload, (p.flags & 1) === 1); } catch (e) { log(`message on ${m.topic}: ${(e as Error).message}`); }
        break;
      }
      case SUBACK:
        if (p.body.subarray(2).includes(0x80)) log("the broker refused a subscription (check the user's ACL)");
        break;
      case PINGRESP:
        break;
    }
  }

  open();
  return {
    publish(topic, payload, retain = false) {
      if (ready && socket) socket.write(encodePublish(topic, payload, retain));
    },
    get connected() { return ready; },
    close() {
      closed = true;
      if (ready && socket) socket.write(encodePublish(o.statusTopic, "offline", true));
      socket?.end();
    },
  };
}
