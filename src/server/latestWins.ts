/**
 * The latest tap wins (2026-12-03). A child who gets no sound taps again, and again. When Music
 * Assistant hangs, every tap used to become its own play command, queued in MA; when it woke up
 * it carried them all out, and forty records started and stopped in two seconds.
 *
 * Per key (a player): one job running, at most one waiting. A job that arrives while one runs
 * takes the waiting slot, and whatever waited there before resolves to `SKIPPED` without ever
 * being sent: the child chose again, and his newer choice is the one that plays.
 */
export const SKIPPED: unique symbol = Symbol("skipped");

interface Entry<T> { job: () => Promise<T>; resolve: (v: T | typeof SKIPPED) => void; reject: (e: unknown) => void }

export function latestWins() {
  const lanes = new Map<string, { running: boolean; waiting: Entry<unknown> | null }>();
  function run<T>(key: string, job: () => Promise<T>): Promise<T | typeof SKIPPED> {
    let lane = lanes.get(key);
    if (!lane) lanes.set(key, (lane = { running: false, waiting: null }));
    const l = lane;
    const start = (e: Entry<unknown>) => {
      l.running = true;
      let p: Promise<unknown>;
      try { p = Promise.resolve(e.job()); } catch (err) { p = Promise.reject(err); }
      p.then(e.resolve, e.reject).finally(() => {
        l.running = false;
        const next = l.waiting;
        l.waiting = null;
        if (next) start(next);
      });
    };
    return new Promise<T | typeof SKIPPED>((resolve, reject) => {
      const entry = { job, resolve, reject } as Entry<unknown>;
      if (!l.running) return start(entry);
      l.waiting?.resolve(SKIPPED);
      l.waiting = entry;
    });
  }
  /** Whether a newer tap waits: a long job may then stop early (speaker.ts, a list's later songs). */
  return Object.assign(run, { wanted: (key: string): boolean => !!lanes.get(key)?.waiting });
}
