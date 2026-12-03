/**
 * A control that acts when the finger goes down.
 *
 * His controls acted on `click`, which the browser sends when the button is let go again, to
 * the element that was pressed. But `render()` rebuilds the whole stage (a poll that sees the
 * track change, a crate that changed, any other press), and a button replaced between the
 * finger going down and coming up never gets its click: the press was lost, with nothing on
 * screen to say so. Half his presses already miss (PRODUCT.md); the ones that land must count.
 *
 * So: act on `pointerdown`. The click that follows is then ignored, unless it has no pointer
 * behind it (Enter or Space on a focused button, or `.click()` from the settings keypad): the
 * keyboard keeps working exactly as before.
 *
 * `scrolls` is for controls inside a list that scrolls (the number line). There a finger
 * going down may be the start of a drag, so a touch acts on the click as it always did; a
 * mouse or trackpad cannot drag-scroll, and acts on the way down.
 *
 * `root` is the window: one capturing listener there clears the "this press was handled" mark
 * as each new press begins, before any control sees it.
 */
interface PressEvent { button?: number; isPrimary?: boolean; pointerType?: string; detail?: number }
type Target = Pick<EventTarget, "addEventListener">;

export function createPress(root: Target) {
  let handled = false;
  root.addEventListener("pointerdown", (e) => {
    if ((e as PressEvent).isPrimary !== false) handled = false;
  }, { capture: true });

  return function onPress(el: Target & { disabled?: boolean }, act: () => void, opts: { scrolls?: boolean } = {}): void {
    el.addEventListener("pointerdown", (ev) => {
      const e = ev as PressEvent;
      if (el.disabled || (e.button ?? 0) !== 0 || e.isPrimary === false) return;
      if (opts.scrolls && e.pointerType !== "mouse") return;
      handled = true;
      act();
    });
    el.addEventListener("click", (ev) => {
      if (el.disabled) return;
      if ((ev as PressEvent).detail === 0 || !handled) act();
    });
  };
}
