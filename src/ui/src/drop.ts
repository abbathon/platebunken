/**
 * Let go of an answer nobody reads.
 *
 * Chromium keeps a 2 MB shared-memory buffer, and so an open file, for a response whose body is
 * neither read nor cancelled. The renderer may hold 1024 of them: two polls a minute answered
 * 404 killed kiosk-1's page about every eight hours (2026-12-18 to 12-22). So a fetch without an
 * abort signal ends in a body that is read, or in this.
 */
export function drop(r: Response): void {
  // Rejects when somebody already reads the body: then there is nothing to let go of.
  void r.body?.cancel().catch(() => {});
}
