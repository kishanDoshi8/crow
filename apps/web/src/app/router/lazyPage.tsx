import { lazy, type ComponentType } from "react";
import { loadQuietly, recoverMissingCode } from "@/shared/lib/appUpdate";

const RETRY_DELAY_MS = 1000;

type PageModule = { default: ComponentType };

const failedPages = new Set<() => void>();

// React.lazy for route pages, except that a failed download isn't final: it's
// tried again once, and after an error screen the next visit starts afresh.
export function lazyPage(load: () => Promise<PageModule>): ComponentType {
	const create = () =>
		lazy(async () => {
			try {
				return await loadQuietly(load).catch(async () => {
					await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
					return loadQuietly(load);
				});
			} catch (error) {
				failedPages.add(renew);
				recoverMissingCode();
				throw error;
			}
		});
	let Page = create();
	const renew = () => {
		Page = create();
	};
	return function LazyPage() {
		return <Page />;
	};
}

// React.lazy remembers a failure for good. Called once the error screen is
// up, not on the failure itself, or the page would retry forever.
export function resetFailedPages() {
	for (const renew of failedPages) renew();
	failedPages.clear();
}
