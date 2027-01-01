// The meter on the page: a row in the coding app's sidebar, the last one, after Archive (90); `bars.module.css` holds it at the bottom.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { messages } from "./messages.ts";
import { RailMeter } from "./meter-view.tsx";
import { usagePlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	self.contribute(CodingRailSections, [
		{ slot: "body", part: usagePlugin.id("meter"), order: 100, component: RailMeter },
	]);
	self.contribute(Translations, messages.translations);
});
