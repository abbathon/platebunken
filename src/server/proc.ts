/**
 * Running an outside program (yt-dlp, ffmpeg) the one safe way: an argument array, never a shell
 * string, with a timeout and a cap on what is kept of its output.
 *
 * A YouTube title or a file name is not this project's string to trust, and a shell would read
 * `$(…)` or `;` in it. `spawn` with `shell: false` hands each argument to the program as it is.
 * Never throws: a program that is missing, crashes or runs too long is an answer with a reason.
 */
import { spawn } from "node:child_process";
import { constants, setPriority } from "node:os";

export interface ProcResult {
  /** The exit code; null when it was killed (a timeout) or never started. */
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  /** Set when the program could not be started at all (ENOENT: not installed). */
  spawnError: string | null;
}

export interface ProcOptions {
  timeoutMs: number;
  /** Bytes of stdout kept; more is dropped (yt-dlp -J for a long playlist is large, but not this). */
  maxStdout?: number;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  /** Work nobody waits for: it gets only the processor time everything else leaves. */
  lowPriority?: boolean;
}

export type RunProc = (bin: string, args: readonly string[], o: ProcOptions) => Promise<ProcResult>;

export const runProc: RunProc = (bin, args, o) => new Promise((resolve) => {
  const maxOut = o.maxStdout ?? 32 * 1024 * 1024;
  const maxErr = 64 * 1024;
  let stdout = "", stderr = "", timedOut = false, settled = false;
  const done = (r: Omit<ProcResult, "stdout" | "stderr" | "timedOut">) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    resolve({ ...r, stdout, stderr, timedOut });
  };
  let child: ReturnType<typeof spawn>;
  try {
    child = spawn(bin, [...args], { shell: false, cwd: o.cwd, env: o.env ?? process.env, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    resolve({ code: null, stdout: "", stderr: "", timedOut: false, spawnError: (e as Error).message });
    return;
  }
  if (o.lowPriority && child.pid !== undefined) {
    try { setPriority(child.pid, constants.priority.PRIORITY_LOW); } catch { /* gone already, or not allowed: it runs as it is */ }
  }
  const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, o.timeoutMs);
  child.stdout!.setEncoding("utf8");
  child.stderr!.setEncoding("utf8");
  child.stdout!.on("data", (c: string) => { if (stdout.length < maxOut) stdout += c; });
  // The tail of stderr is the part that says why.
  child.stderr!.on("data", (c: string) => { stderr = (stderr + c).slice(-maxErr); });
  child.on("error", (e) => done({ code: null, spawnError: e.message }));
  child.on("close", (code) => done({ code, spawnError: null }));
});

/** The last meaningful line of a failed run, for a parent to read: "ERROR: …" if there is one. */
export function whyFailed(r: ProcResult, what: string): string {
  if (r.spawnError) return `${what} kunne ikke startes (${r.spawnError})`;
  if (r.timedOut) return `${what} brukte for lang tid`;
  const lines = r.stderr.split("\n").map((l) => l.trim()).filter(Boolean);
  const err = [...lines].reverse().find((l) => /^ERROR\b/i.test(l)) ?? lines[lines.length - 1] ?? `exit ${r.code}`;
  return `${what}: ${err.replace(/^ERROR:\s*/i, "").slice(0, 300)}`;
}
