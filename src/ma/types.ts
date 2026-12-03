/** Minimal shapes for what this app touches. MA's full models live at /api-docs/schemas.json. */

export type PlaybackState = "idle" | "playing" | "paused" | "unknown";

export interface Player {
  player_id: string;
  name: string;
  /** The MA provider backing this player: "sonos", "slimproto", "airplay", "chromecast"… */
  provider: string;
  /** "player" or "group". Groups are not output targets the parent should be offered. */
  type: string;
  available: boolean;
  /** Absent on some providers. `model` is what distinguishes a Play:1 from a laptop. */
  device_info?: { model?: string | null; manufacturer?: string | null } | null;
  powered: boolean | null;
  playback_state: PlaybackState;
  volume_level: number | null;
  /** Non-null means this speaker is a passive member of another player's group. */
  synced_to: string | null;
  active_group: string | null;
  group_members: string[];
  /** The player's own queue_id when MA owns it; an external source id otherwise. */
  active_source: string | null;
}

/**
 * One image MA knows about. `path` is the provider's own URL and may embed credentials
 * and point at a host the kiosk cannot reach — never render it. Always go through
 * `/imageproxy/<proxy_id>`, which is the canonical form from API schema 31 onward.
 */
export interface MediaImage {
  type: "thumb" | "fanart" | "banner" | "logo" | "cutout" | "other" | string;
  path: string;
  provider: string;
  remotely_accessible: boolean;
  proxy_id: string;
}

export interface MediaMetadata {
  images?: MediaImage[] | null;
  /** Qobuz parental_warning surfaces here. Absent means unknown, NOT clean. */
  explicit?: boolean | null;
  genres?: string[] | null;
  label?: string | null;
  release_date?: string | null;
  description?: string | null;
}

export interface Album {
  item_id: string;
  provider: string;
  uri: string;
  name: string;
  version: string;
  year?: number;
  album_type?: string;
  favorite?: boolean;
  artists: { item_id: string; name: string; uri?: string }[];
  metadata: MediaMetadata;
}

export interface Track {
  item_id: string;
  uri: string;
  name: string;
  /** Position within the album. This is the numeral the child sees. */
  track_number?: number;
  /** Which disc of the album. MA writes 0 when it does not know (models: `disc_number: int = 0`). */
  disc_number?: number;
  duration?: number;
  /** Present on a Track resolved inside a QueueItem; absent on album_tracks results. */
  album?: { item_id: string; name: string; uri?: string } | null;
  artists?: { item_id: string; name: string; uri?: string }[];
  metadata: MediaMetadata;
}

export interface ServerInfo {
  server_id: string;
  server_version: string;
  schema_version: number;
  min_supported_schema_version: number;
  base_url: string;
}

/**
 * Verified live against Music Assistant **2.9.9, API schema 31** by reading that server's
 * own `/api-docs/commands.json` — not a GitHub branch. Every command and argument name
 * this client uses was confirmed present there.
 *
 * Note for future readers: the research in docs/research/01 was written against the `dev`
 * branch at schema 77, which is far ahead of any released version. When the two disagree,
 * the running server's published spec wins. Re-check with:
 *
 *   curl -s http://<ma-host>:8095/api-docs/commands.json | jq -r '.[].command'
 */
export const CLIENT_MIN_SERVER_SCHEMA = 31;

/**
 * One entry in a player's queue.
 *
 * Verified live against this household's Music Assistant **2.9.9, API schema 31** by reading
 * `/api-docs/schemas.json` and by observing a real `queue_updated` payload on the wire.
 *
 * `media_item` is the resolved Track and is where every fact worth logging lives — its `uri`,
 * its `track_number`, and its `album.uri`. `name` is a display string ("Artist - Title") and
 * is NOT a parseable identity: an artist with a hyphen in the name splits wrong. Never derive
 * identity from it.
 */
export interface QueueItem {
  queue_item_id: string;
  name: string;
  duration?: number | null;
  index?: number;
  available?: boolean;
  media_item?: Track | null;
}

/**
 * A player's queue, as MA reports it.
 *
 * **The event payload is this entire object, not a delta.** Both `queue_updated` and
 * `queue_items_updated` carry every field below, with `object_id` set to the queue_id —
 * confirmed on the wire, not read off a branch. So a subscriber never merges; it replaces.
 *
 * `elapsed_time` is SECONDS and is a snapshot taken at `elapsed_time_last_updated` (a unix
 * timestamp, also seconds). It does not tick on its own. Anything that needs the true
 * position must add the wall-clock time since that stamp — and anything that needs to know
 * how much of a track was actually heard is better off doing its own arithmetic between
 * transitions, because this field resets when the track changes.
 *
 * NOTE: a `queue_id` is a *player_id* for a player's own queue. They are the same string.
 */
export interface PlayerQueue {
  queue_id: string;
  display_name: string;
  active: boolean;
  available: boolean;
  /** Number of items in the queue, NOT an index. */
  items: number;
  state: PlaybackState;
  current_index: number | null;
  index_in_buffer: number | null;
  /** Seconds into `current_item`, as of `elapsed_time_last_updated`. Does not tick. */
  elapsed_time: number;
  /** Unix seconds. */
  elapsed_time_last_updated: number;
  current_item: QueueItem | null;
  next_item: QueueItem | null;
  /** One continuous stream rather than discrete tracks. Track transitions still fire. */
  flow_mode: boolean;
  shuffle_enabled: boolean;
  repeat_mode: string;
  /**
   * MA 2.10: the queue played to its end and is parked on its last item; pressing play starts
   * it over from the first (controllers/player_queues `mark_ended`). Absent on 2.9, which
   * cleared the queue at its end instead.
   */
  ended?: boolean;
}
