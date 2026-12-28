/**
 * For what the server does by itself, with no request to answer for it: the timers in index.ts, the
 * alarm's and the sleep timer's loops, the video worker. An error there used to end the process, and
 * with it the music of both children (review B2 and B3, 2026-12-27). It is a log line now, and the
 * next round tries again.
 *
 * Some of these run every second, so the line must not fill the log: a fault is said once, again when
 * it becomes another one, and once more when it is over.
 */
const AGAIN_MS = 3_600_000;
/** Different faults said in an hour. A message with a number in it would else be new every time. */
const MANY = 10;

export interface SayOnce {
  fault(message: string): void;
  /** It works. Said only when a fault was. */
  fine(): void;
}

export function sayOnce(log: (m: string) => void, now: () => number = Date.now): SayOnce {
  const said = new Map<string, number>();
  let open = false;
  return {
    fault(message) {
      const at = now();
      for (const [m, t] of said) if (at - t >= AGAIN_MS) said.delete(m);
      if (said.has(message) || said.size >= MANY) return;
      said.set(message, at);
      open = true;
      log(message);
    },
    fine() {
      if (!open) return;
      open = false;
      log("works again");
    },
  };
}

const text = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** The job as something a timer may call: it never throws and never rejects. */
export function steady(name: string, job: () => unknown, log: (m: string) => void = (m) => console.error(m), now?: () => number): () => Promise<void> {
  const say = sayOnce((m) => log(`[${name}] ! ${m}`), now);
  return async () => {
    try {
      await job();
      say.fine();
    } catch (e) {
      say.fault(text(e));
    }
  };
}

/** Run now and then for as long as the server lives. Never what keeps the process open. */
export function every(ms: number, name: string, job: () => unknown): void {
  setInterval(steady(name, job), ms).unref();
}

export function after(ms: number, name: string, job: () => unknown): void {
  setTimeout(steady(name, job), ms).unref();
}
