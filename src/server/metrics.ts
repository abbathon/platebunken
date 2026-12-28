/**
 * `GET /metrics`: Prometheus text for the infra repo's monitoring, which scrapes it on the LAN
 * and owns every alert rule (Alertmanager → the owner's phone). Kiosk health is not here: the
 * kiosks export their own (node exporter, the freeze watch's textfile metrics). This is what
 * only the server knows. Counts only — no titles, no names, no secrets.
 */
import { readFileSync } from "node:fs";

export const VERSION = (() => {
  try {
    return String(JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version ?? "unknown");
  } catch {
    return "unknown";
  }
})();

export interface MetricsInput {
  review: { waiting: number; flagged: number };
  /** The last silent check of Music Assistant (maContract.ts); absent until it has run. */
  contract?: { ok: boolean; problems: string[] } | null;
  /** The disk the store is on (disk.ts); null when it cannot be asked. */
  disk?: { freeBytes: number; sizeBytes: number } | null;
  /** Each kiosk's page as the server sees it (pageSeen.ts). The laptop's name, never the child's. */
  pages?: { kiosk: string; answers: boolean; old: boolean; version: string | null }[];
}

export function metricsText({ review, contract, disk, pages = [] }: MetricsInput): string {
  const lines = [
    "# HELP platebunken_up 1 when the server answers and its store opens.",
    "# TYPE platebunken_up gauge",
    "platebunken_up 1",
    "# HELP platebunken_build_info The running release.",
    "# TYPE platebunken_build_info gauge",
    `platebunken_build_info{version="${VERSION.replace(/[^0-9A-Za-z.+-]/g, "")}"} 1`,
    "# HELP platebunken_review_queue Records waiting for the parent's decision in /admin (shared by all profiles).",
    "# TYPE platebunken_review_queue gauge",
    `platebunken_review_queue ${review.waiting}`,
    "# HELP platebunken_review_flagged Of those, records carrying at least one flag (e.g. explicit lyrics).",
    "# TYPE platebunken_review_flagged gauge",
    `platebunken_review_flagged ${review.flagged}`,
  ];
  if (contract) {
    lines.push(
      "# HELP platebunken_ma_contract_ok 1 when Music Assistant still has each profile's speaker and starts sampled records at their stored track.",
      "# TYPE platebunken_ma_contract_ok gauge",
      `platebunken_ma_contract_ok ${contract.ok ? 1 : 0}`,
      "# HELP platebunken_ma_contract_problems Problems the last Music Assistant check found (the server log says which).",
      "# TYPE platebunken_ma_contract_problems gauge",
      `platebunken_ma_contract_problems ${contract.problems.length}`,
    );
  }
  if (disk) {
    lines.push(
      "# HELP platebunken_disk_free_bytes Room left on the disk the store is on. A full disk stops both kiosks.",
      "# TYPE platebunken_disk_free_bytes gauge",
      `platebunken_disk_free_bytes ${disk.freeBytes}`,
      "# HELP platebunken_disk_size_bytes The size of that disk.",
      "# TYPE platebunken_disk_size_bytes gauge",
      `platebunken_disk_size_bytes ${disk.sizeBytes}`,
    );
  }
  // The names and versions are ours by the patterns they were let in by (kioskCommands.ts, pageSeen.ts).
  if (pages.length) {
    lines.push(
      "# HELP platebunken_kiosk_page_answers 1 when the page on this kiosk asked the server for something in the last three minutes.",
      "# TYPE platebunken_kiosk_page_answers gauge",
      ...pages.map((p) => `platebunken_kiosk_page_answers{kiosk="${p.kiosk}"} ${p.answers ? 1 : 0}`),
    );
    const on = pages.filter((p) => p.answers);
    if (on.length) {
      lines.push(
        "# HELP platebunken_kiosk_page_old 1 when that page is from another release than the server.",
        "# TYPE platebunken_kiosk_page_old gauge",
        ...on.map((p) => `platebunken_kiosk_page_old{kiosk="${p.kiosk}",version="${p.version ?? "older"}"} ${p.old ? 1 : 0}`),
      );
    }
  }
  return lines.join("\n") + "\n";
}
