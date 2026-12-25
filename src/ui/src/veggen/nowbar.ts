/**
 * What plays, and how loud, under every room that lies over her wall (main.ts, `nowBar`).
 *
 * The dock at the bottom of the wall is covered and inert while a room, a sheet or the search is
 * open, so in Platebutikken or a game she could not see what was on, stop it with the trackpad or
 * turn it down (owner, 2026-12-25: on every surface). A room gives the bar its own strip at the
 * bottom of the screen: nothing of the room is behind it. `html[data-now]` says that it is up.
 */
export const NOW_BAR = 64;

/** How tall a room is: the screen, less the strip while it is up. */
export const roomHeight = (): number => innerHeight - (document.documentElement.hasAttribute("data-now") ? NOW_BAR : 0);
