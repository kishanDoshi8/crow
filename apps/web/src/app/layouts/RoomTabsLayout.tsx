import { Suspense } from "react";
import { Outlet, useOutletContext } from "react-router-dom";
import { RouteFallback } from "@/app/router/RouteFallback";
import { RoomBottomNavigation } from "@/features/rooms/components";
import type { RoomOutletContext } from "@/shared/lib/roomContext";

export default function RoomTabsLayout() {
	const context = useOutletContext<RoomOutletContext>();

	return (
		<div className='flex-1 flex flex-col'>
			<div className='flex-1 pb-24 lg:pb-8'>
				{/* Stays mounted across tabs, so switching keeps the current page
				    up until the next one has loaded (navigations are transitions). */}
				<Suspense fallback={<RouteFallback />}>
					<Outlet context={context} />
				</Suspense>
			</div>
			<RoomBottomNavigation />
		</div>
	);
}
