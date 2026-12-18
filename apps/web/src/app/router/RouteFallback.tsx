import { CrowLoader } from "@/shared/ui";

export function RouteFallback() {
	return (
		<div className='flex min-h-[40vh] items-center justify-center p-4'>
			<CrowLoader size={48} />
		</div>
	);
}
