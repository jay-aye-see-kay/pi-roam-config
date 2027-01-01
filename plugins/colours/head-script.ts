// The script in every page's head that recolours the logo and the tab's icon. The page's CSP refuses a `<style>` tag but
// allows `adoptedStyleSheets` and `data:` images.
import { PALETTE } from "./palette.ts";

const { top, left, foot, accent } = PALETTE;

// The small logo (Pi Roam's `pi-mark.ts`) has its fills in the SVG, so they are matched by value; Home's large one takes
// the tokens, which the themes set with more specific selectors than `:root`.
const CSS = `
:root {
	--semantic-color-logo-symbol-1: ${left} !important;
	--semantic-color-logo-symbol-2: ${top} !important;
	--semantic-color-logo-symbol-3: ${foot} !important;
	--semantic-color-logo-symbol-4: ${accent} !important;
}
svg rect[fill="rgb(228 138 122)"] { fill: ${top}; }
svg rect[fill="rgb(79 142 179)"] { fill: ${left}; }
svg rect[fill="rgb(234 182 93)"] { fill: ${foot}; }
`;

// Pi Roam's own favicon.svg in these colours.
const ICON = `data:image/svg+xml,${encodeURIComponent(
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4" shape-rendering="crispEdges"><path fill="${top}" d="M0 0h3v2h-1v-1h-2z"/><path fill="${left}" d="M0 1h1v1h1v1h-1v1h-1z"/><path fill="${foot}" d="M3 2h1v2h-1z"/></svg>`,
)}`;

// The icon's `<link>` comes after the head's scripts, so it is there once the document is read.
export const HEAD_SCRIPT = `(() => {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(${JSON.stringify(CSS)});
	document.adoptedStyleSheets.push(sheet);
	document.addEventListener("DOMContentLoaded", () => {
		for (const link of document.querySelectorAll('link[rel="icon"]')) link.href = ${JSON.stringify(ICON)};
	}, { once: true });
})();`;
