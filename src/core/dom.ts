/**
 * DOM adapter: the only file in src/core that knows about DOM
 * implementations. Parsers accept PDocument, so the sync engine hands them a
 * real browser document — nothing else in src/core touches DOM APIs.
 *
 * src/core must not import a DOM library statically: linkedom is Node-only
 * and crashes the browser content script when bundled. Node (Vitest) injects
 * it with setHtmlParser (see dom.test-setup.ts); the browser uses DOMParser.
 */

/** A child node: element (nodeType 1) or text (nodeType 3); comments ignored. */
export interface PChild {
  readonly nodeType: number;
  readonly textContent: string;
}

/** The tiny DOM surface the parsers use (structural, implementation-agnostic). */
export interface PElement {
  readonly tagName: string;
  readonly id: string;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  querySelectorAll(selectors: string): Iterable<PElement>;
  querySelector(selectors: string): PElement | null;
  readonly childNodes: Iterable<PChild & Partial<PElement>>;
  textContent: string;
}

export interface PDocument {
  getElementById(elementId: string): PElement | null;
  querySelectorAll(selectors: string): Iterable<PElement>;
  querySelector(selectors: string): PElement | null;
  readonly body: PElement | null;
}

export type HtmlParser = (html: string) => PDocument;

let injectedParser: HtmlParser | null = null;

/** Node/tests only: register an HTML parser (linkedom). Ignored in browsers. */
export function setHtmlParser(parser: HtmlParser): void {
  injectedParser = parser;
}

/** Parse an HTML string: the browser's DOMParser, or the injected one in Node. */
export function parseHtml(html: string): PDocument {
  if (typeof DOMParser !== 'undefined') {
    return new DOMParser().parseFromString(html, 'text/html') as unknown as PDocument;
  }
  if (!injectedParser) throw new Error('No HTML parser available: call setHtmlParser() in Node');
  return injectedParser(html);
}

/** Collapse all whitespace runs and trim. LMS markup is full of tabs/newlines. */
export function collapseSpace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Read an element's visible text, whitespace-collapsed. Empty string for null. */
export function textOf(el: PElement | null): string {
  return el ? collapseSpace(el.textContent) : '';
}
