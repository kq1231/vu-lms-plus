/**
 * DOM adapter: the only file in src/core that imports a DOM implementation
 * (linkedom, for tests/Node). Parsers accept PDocument, so the sync engine
 * (M3) can hand them a real browser document instead — nothing else in
 * src/core touches DOM APIs.
 */
import { parseHTML } from 'linkedom';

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

/** Parse an HTML string with linkedom. Use in Node/tests; M3 passes its own document. */
export function parseHtml(html: string): PDocument {
  return parseHTML(html).document as unknown as PDocument;
}

/** Collapse all whitespace runs and trim. LMS markup is full of tabs/newlines. */
export function collapseSpace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Read an element's visible text, whitespace-collapsed. Empty string for null. */
export function textOf(el: PElement | null): string {
  return el ? collapseSpace(el.textContent) : '';
}
