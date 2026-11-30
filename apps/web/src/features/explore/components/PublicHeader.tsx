import { Link } from "react-router-dom";
import { ChevronLeftIcon } from "lucide-react";
import { Button, CrowTile } from "@/shared/ui";

// The top of the signed-out pages: Crow's mark (to the landing page), or
// Back to the list, and Sign in.
export function PublicHeader({
	back,
	onSignIn,
}: Readonly<{ back?: { to: string; label: string }; onSignIn: () => void }>) {
	return (
		<header className='sticky top-0 z-10 border-b bg-background/95 backdrop-blur'>
			<div className='mx-auto flex h-14 w-full max-w-lg items-center justify-between gap-3 px-4 lg:max-w-2xl'>
				{back ? (
					<Link
						to={back.to}
						className='-ml-2 flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50'
					>
						<ChevronLeftIcon className='size-4' aria-hidden='true' />
						{back.label}
					</Link>
				) : (
					<Link
						to='/welcome'
						className='flex min-h-11 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50'
					>
						<CrowTile size={28} />
						<span className='text-lg font-bold tracking-tight'>crow</span>
					</Link>
				)}
				<Button size='sm' variant='ghost' onClick={onSignIn}>
					Sign in
				</Button>
			</div>
		</header>
	);
}
