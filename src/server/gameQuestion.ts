/**
 * A game question's words, made again here from the round's seed (Les opp, herRoutes.ts).
 *
 * Her speaker says only text this server holds. The games run in the page, so the page does
 * not send the question: it sends which game, which level, the round's seed and the question's
 * number, and the same seeded generator the page used makes the same round here
 * (spill/engine.ts `roundQuestions`). A page can therefore make the speaker say a question
 * the games could ask, and nothing else.
 *
 * The two files imported are the games' pure parts (no DOM). They live with the page; the
 * Dockerfile copies those two into the runtime image for this.
 */
import { ROUND, roundQuestions } from "../ui/src/veggen/spill/engine.ts";
import { GAMES } from "../ui/src/veggen/spill/games.ts";

export function questionPrompt(game: unknown, level: unknown, seed: unknown, i: unknown): string | null {
  const g = GAMES.find((x) => x.id === game);
  if (!g || typeof level !== "number" || !g.levels.includes(level)) return null;
  if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return null;
  if (typeof i !== "number" || !Number.isInteger(i) || i < 0 || i >= ROUND) return null;
  const q = roundQuestions(g, level, seed)[i];
  // The question and the line under it ("Hvilket tall mangler?"), which is often the part to read.
  return q ? [q.prompt, q.hint].filter(Boolean).join(". ") : null;
}
