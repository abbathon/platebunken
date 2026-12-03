/**
 * A press acts when the finger goes down (press.ts).
 *
 *   node --test src/ui/src/press.test.ts
 *
 * Node's EventTarget stands in for the DOM: no tree, so the test dispatches the window's
 * capture step by hand, in the order a browser would.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPress } from "./press.ts";

class Ev extends Event {
  button = 0; isPrimary = true; pointerType = "mouse"; detail = 1;
  constructor(type: string, over: Partial<Pick<Ev, "button" | "isPrimary" | "pointerType" | "detail">> = {}) {
    super(type);
    Object.assign(this, over);
  }
}

function setup(opts?: { scrolls?: boolean }) {
  const win = new EventTarget(), el = new EventTarget() as EventTarget & { disabled?: boolean };
  const onPress = createPress(win);
  let n = 0;
  onPress(el, () => { n++; }, opts);
  const down = (over?: ConstructorParameters<typeof Ev>[1]) => { win.dispatchEvent(new Ev("pointerdown", over)); el.dispatchEvent(new Ev("pointerdown", over)); };
  const click = (over?: ConstructorParameters<typeof Ev>[1]) => el.dispatchEvent(new Ev("click", over));
  return { win, el, down, click, count: () => n };
}

test("it acts on the way down, and the click that follows does not act again", () => {
  const p = setup();
  p.down();
  assert.equal(p.count(), 1, "before the finger is lifted, and before any redraw can lose it");
  p.click();
  assert.equal(p.count(), 1);
});

test("a press whose click never comes (the button was redrawn under the finger) still acted", () => {
  const p = setup();
  p.down();
  assert.equal(p.count(), 1);
});

test("the keyboard still works: Enter and Space arrive as a click with no pointer", () => {
  const p = setup();
  p.click({ detail: 0 });
  assert.equal(p.count(), 1);
  p.down(); p.click();
  p.click({ detail: 0 });
  assert.equal(p.count(), 3);
});

test("only the main button of the first finger: no right click, no second finger", () => {
  const p = setup();
  p.el.dispatchEvent(new Ev("pointerdown", { button: 2 }));
  p.el.dispatchEvent(new Ev("pointerdown", { isPrimary: false }));
  assert.equal(p.count(), 0);
});

test("a second finger landing elsewhere does not make the first finger's click act again", () => {
  const p = setup();
  p.down();
  p.win.dispatchEvent(new Ev("pointerdown", { isPrimary: false }));
  p.click();
  assert.equal(p.count(), 1);
});

test("a disabled control does nothing", () => {
  const p = setup();
  p.el.disabled = true;
  p.down(); p.click();
  assert.equal(p.count(), 0);
});

test("in a list that scrolls, a finger acts on the click (it may be a drag), a mouse on the way down", () => {
  const touch = setup({ scrolls: true });
  touch.down({ pointerType: "touch" });
  assert.equal(touch.count(), 0, "a finger going down on a row may be the start of a scroll");
  touch.click();
  assert.equal(touch.count(), 1);

  const mouse = setup({ scrolls: true });
  mouse.down({ pointerType: "mouse" });
  assert.equal(mouse.count(), 1);
  mouse.click();
  assert.equal(mouse.count(), 1);
});
