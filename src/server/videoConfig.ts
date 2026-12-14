/**
 * His music videos' settings (docs/plans/2026-12-13-music-videos.md), read once at boot by config.ts.
 *
 * All optional. Without Jellyfin's four keys and VIDEO_PROFILE_ID the feature is off: no worker
 * runs, no route answers anything but 404, and nothing else changes. The password is a secret:
 * it reaches only jellyfin.ts's login and is never logged or sent to a browser.
 */
export interface VideoConfig {
  jellyfin: { url: string; user: string; password: string; playlistId: string };
  /** The one profile whose kiosk gets videos (kiosk-1's). Every other profile gets 404. */
  profileId: string;
  /** The mounted folder Jellyfin reads (NFS, read-write): imports are written here. */
  videoDir: string;
  /** Local disk for converted copies and import scratch. Never on the NFS mount. */
  cacheDir: string;
  ytdlpBin: string;
  ffmpegBin: string;
}

export function videoConfig(env: Readonly<Record<string, string>>): VideoConfig | null {
  const v = (k: string, d = "") => (env[k] ?? "").trim() || d;
  const url = v("JELLYFIN_URL"), user = v("JELLYFIN_USER"), password = v("JELLYFIN_PASSWORD");
  const playlistId = v("JELLYFIN_PLAYLIST_ID"), profileId = v("VIDEO_PROFILE_ID");
  if (!url || !user || !password || !playlistId || !profileId) return null;
  if (!/^https?:\/\//i.test(url)) return null;
  return {
    jellyfin: { url, user, password, playlistId },
    profileId,
    videoDir: v("VIDEO_DIR", "/videos"),
    cacheDir: v("VIDEO_CACHE_DIR", "/data/videos"),
    ytdlpBin: v("YTDLP_BIN", "yt-dlp"),
    ffmpegBin: v("FFMPEG_BIN", "ffmpeg"),
  };
}

/** What the boot log says: never the address, the user or the password. */
export function videoConfigSummary(c: VideoConfig | null): string {
  if (!c) return "off (JELLYFIN_URL, JELLYFIN_USER, JELLYFIN_PASSWORD, JELLYFIN_PLAYLIST_ID, VIDEO_PROFILE_ID)";
  return `his music videos from a Jellyfin playlist, for profile ${c.profileId}; imports into ${c.videoDir}, converted copies in ${c.cacheDir}`;
}
