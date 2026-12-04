/**
 * "Radio" in Home Assistant (0.9.25): an MQTT `select` on her wall's device whose options are
 * the stations on her radio shelf, in her wall's order, and "Av".
 *
 *   select  Radio   <station> … | Av   → platebunken/<id>/radio/set   the option, exactly
 *                                        state: platebunken/<id>/radio/state
 *
 * Choosing a station does what tapping it on her wall does: the play gate (playGate.ts, which
 * lets through only what a parent put on her shelves), on HER speaker (the one her profile is
 * set to), at the level her room is at now and never above its ceiling, in the same play lane
 * (latestWins.ts), so a parent and a child pressing at once cannot stack up commands. "Av"
 * pauses her speaker, through the same lane, and only while one of her stations is what is on:
 * turning the radio off never stops a record she chose.
 *
 * The state is the station playing on her speaker now (matched by uri), else "Av". Only an
 * option HA was given is acted on; anything else is logged and ignored. The options are the
 * shelf as Music Assistant last named it (listenShelves.ts); when the parent changes her shelf
 * (`pb profile <id> --shelf radio add|remove`), the device is announced again with the new list.
 */
import type { ListenItem } from "./listenShelves.ts";

export const RADIO_OFF = "Av";

export const radioTopics = (profileId: string) => ({
  set: `platebunken/${profileId}/radio/set`,
  state: `platebunken/${profileId}/radio/state`,
});

export interface Station { uri: string; title: string }

/**
 * The select's options, in shelf order, and the station each names. Two stations of the same
 * name get a number ("NRK P3 (2)"); an option is never "Av" (a station called that is "Av (2)").
 */
export function radioOptions(stations: readonly Pick<ListenItem, "uri" | "title">[]): { options: string[]; byOption: Map<string, Station> } {
  const byOption = new Map<string, Station>();
  for (const s of stations) {
    const base = (s.title || s.uri).trim().slice(0, 60) || s.uri;
    let name = base, n = 1;
    while (byOption.has(name) || name === RADIO_OFF) name = `${base} (${++n})`;
    byOption.set(name, { uri: s.uri, title: s.title });
  }
  return { options: [...byOption.keys(), RADIO_OFF], byOption };
}

/** The select component for her device (haBridge.ts adds it to `cmps`). */
export function radioComponent(id: string, profileId: string, options: readonly string[]): readonly [string, Record<string, unknown>] {
  const t = radioTopics(profileId);
  return [`${id}_radio`, {
    p: "select", name: "Radio", unique_id: `${id}_radio`, state_topic: t.state, command_topic: t.set,
    options: [...options], icon: "mdi:radio",
  }];
}

/** What a message on `platebunken/<id>/radio/set` asks for, or null. The option is checked by the caller against the list. */
export function parseRadioCommand(topic: string, payload: string): { profileId: string; option: string } | null {
  const m = /^platebunken\/([^/]+)\/radio\/set$/.exec(topic);
  const option = payload.trim();
  return m && option && option.length <= 80 ? { profileId: m[1], option } : null;
}

/** The option for what is on her speaker: the station's, while one of hers plays, else "Av". */
export function radioState(byOption: ReadonlyMap<string, Station>, now: { state: string; uri: string | null } | null): string {
  if (!now || now.state !== "playing" || !now.uri) return RADIO_OFF;
  for (const [name, s] of byOption) if (s.uri === now.uri) return name;
  return RADIO_OFF;
}

/** The play path, as her wall's play route uses it (index.ts wires the real one; the tests a fake). */
export interface RadioRoom {
  /** Her speaker: the player her profile is set to, or "" for none. */
  playerOf(profileId: string): string;
  /** May she start this uri? The play gate (playGate.ts). */
  mayStart(profileId: string, uri: string): Promise<boolean>;
  /** Is there a speaker to play to (MA configured and a player chosen)? */
  playable(player: string): boolean;
  /** Start the uri on the player at the room's level (speaker.ts `play`, in the play lane). */
  play(profileId: string, player: string, uri: string): Promise<void>;
  /** Pause the player (speaker.ts `pause`, in the play lane). */
  pause(player: string): Promise<void>;
  /** What is on the player now, from MA's last pushed queue: no round trip. */
  now(player: string): { state: string; uri: string | null } | null;
}

export type RadioResult = "played" | "paused" | "nothing" | "refused";

/**
 * One choice from HA. Refused when the option is not on the list, the gate says no, or there
 * is no speaker; "nothing" for "Av" while none of her stations plays.
 */
export async function chooseRadio(room: RadioRoom, profileId: string, byOption: ReadonlyMap<string, Station>, option: string): Promise<RadioResult> {
  const player = room.playerOf(profileId);
  if (option === RADIO_OFF) {
    if (!player || radioState(byOption, room.now(player)) === RADIO_OFF) return "nothing";
    await room.pause(player);
    return "paused";
  }
  const s = byOption.get(option);
  if (!s) return "refused";
  if (!(await room.mayStart(profileId, s.uri))) return "refused";
  if (!room.playable(player)) return "refused";
  await room.play(profileId, player, s.uri);
  return "played";
}
