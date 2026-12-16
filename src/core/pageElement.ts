// An element the page always has (index.html, faq.html), by its id. The start screen, the key editor and the FAQ page read them as they load;
// one missing is a broken page, so it throws as reading a property of null did before they were TypeScript (#1891).

/** The element with this id, which the page has. */
export function pageElement(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new TypeError(`The page has no #${id}`);
  return el;
}
