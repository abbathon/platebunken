/**
 * The latest tap wins (2026-12-03). A child who gets no sound taps again, and again. When Music
 * Assistant hangs, every tap used to become its own play command, queued in MA; when it woke up
 * it carried them all out, and forty records started and stopped in two seconds.
 *
 * Per key (a player): one job running, at most one waiting. A job that arrives while one runs
 * takes the waiting slot, and whatever waited there before resolves to `SKIPPED` without ever
 * being sent: the child chose again, and his newer choice is the one that plays.
 *
 * `behind` is for what is not a tap (the later songs of a list, speaker.ts): sent when no tap runs
 * or waits, one between each, and never in a tap's place.
 */
export const SKIPPED: unique symbol = Symbol("skipped");

interface Entry<T> { job: () => Promise<T>; resolve: (v: T | typeof SKIPPED) => void; reject: (e: unknown) => void }

export function latestWins() {
  interface Lane { running: boolean; waiting: Entry<unknown> | null; behind: Entry<unknown>[] }
  const lanes = new Map<string, Lane>();
  const laneOf = (key: string): Lane => {
    let lane = lanes.get(key);
    if (!lane) lanes.set(key, (lane = { running: false, waiting: null, behind: [] }));
    return lane;
  };
  const start = (l: Lane, e: Entry<unknown>) => {
    l.running = true;
    let p: Promise<unknown>;
    try { p = Promise.resolve(e.job()); } catch (err) { p = Promise.reject(err); }
    p.then(e.resolve, e.reject).finally(() => {
      l.running = false;
      const next = l.waiting ?? l.behind.shift();
      l.waiting = null;
      if (next) start(l, next);
    });
  };
  function run<T>(key: string, job: () => Promise<T>): Promise<T | typeof SKIPPED> {
    const l = laneOf(key);
    return new Promise<T | typeof SKIPPED>((resolve, reject) => {
      const entry = { job, resolve, reject } as Entry<unknown>;
      if (!l.running) return start(l, entry);
      l.waiting?.resolve(SKIPPED);
      l.waiting = entry;
    });
  }
  function behind<T>(key: string, job: () => Promise<T>): Promise<T> {
    const l = laneOf(key);
    return new Promise<T>((resolve, reject) => {
      const entry = { job, resolve, reject } as Entry<unknown>;
      if (l.running) l.behind.push(entry); else start(l, entry);
    });
  }
  return Object.assign(run, { behind });
}
