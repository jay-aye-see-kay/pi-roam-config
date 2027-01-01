// The page side: the section in Your settings, and opening the session of a pressed notification.
import { defineFacet, Translations, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { InboxIcon, pageHold, useLinks } from "@earendil-works/pi-roam/v1/web";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect } from "react";
import { messages } from "./messages.ts";
import { NotificationsSection } from "./section.tsx";
import { OPEN_MESSAGE } from "./service-worker.ts";

export default defineFacet((_host, self) => {
	preferenceSection(self, {
		name: "notifications",
		title: messages.message("title"),
		icon: InboxIcon,
		component: NotificationsSection,
	});
	pageHold(self, OpenPressed);
	self.contribute(Translations, messages.translations);
});

/** Opens the session a pressed notification names, in this page. */
function OpenPressed() {
	const links = useLinks();
	useEffect(() => {
		// None on an address without HTTPS.
		const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
		if (workers === undefined) return;
		const pressed = ({ data }: MessageEvent) => {
			if (data?.type === OPEN_MESSAGE && typeof data.workspace === "string")
				links.open({ kind: "workspace", workspace: data.workspace as WorkspaceId });
		};
		workers.addEventListener("message", pressed);
		return () => workers.removeEventListener("message", pressed);
	}, [links]);
	return null;
}
