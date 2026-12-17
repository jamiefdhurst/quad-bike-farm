// An element the page always has (index.html, faq.html), by its id. The start screen, the key editor and the FAQ page read them as they load;
// one missing is a broken page, so it throws as reading a property of null did before they were TypeScript (#1891).

/** The element with this id, which the page has. */
export function pageElement(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new TypeError(`The page has no #${id}`);
  return el;
}

/** The element matching `selector` in `parent`, a card the code built itself with that element in it (the bench's, the rack's). */
export function elementIn(parent: ParentNode, selector: string): HTMLElement {
  const el = parent.querySelector<HTMLElement>(selector);
  if (!el) throw new TypeError(`No ${selector} in the card`);
  return el;
}

/** A canvas's 2D context, which every browser the game runs in gives; none throws, naming `what` the canvas is for, as drawing on null did. */
export function context2d(canvas: HTMLCanvasElement, what: string): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new TypeError(`${what} has no 2D canvas`);
  return ctx;
}
