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
