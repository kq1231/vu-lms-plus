/**
 * Vitest setup: register linkedom as the HTML parser for Node. Never
 * imported by browser code (see src/core/dom.ts).
 */
import { parseHTML } from 'linkedom';

import { setHtmlParser, type PDocument } from './dom';

setHtmlParser((html: string) => parseHTML(html).document as unknown as PDocument);
