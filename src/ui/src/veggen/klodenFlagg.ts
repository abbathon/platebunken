/**
 * Every country's flag (flag-icons, MIT) as a file of its own, fetched when it is first shown: some are
 * 80 kB of drawing, and none of them belongs in the script. Loaded with kloden.ts and never without it.
 */
const FILES = import.meta.glob<string>("../../../../node_modules/flag-icons/flags/4x3/??.svg", { eager: true, query: "?url&no-inline", import: "default" });
const BY = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(-6, -4), url]));
/** Where a country's flag is; empty where there is none. */
export const flagUrl = (cc: string | null | undefined): string => (cc ? BY.get(cc) ?? "" : "");
