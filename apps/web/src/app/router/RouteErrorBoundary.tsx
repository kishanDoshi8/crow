import { AlertTriangleIcon } from "lucide-react";
import { useEffect } from "react";
import { resetFailedPages } from "@/app/router/lazyPage";
import { reportError } from "@/shared/lib/errorReporting";
import { Button } from "@/shared/ui";
import {
	isRouteErrorResponse,
	useNavigate,
	useRouteError,
} from "react-router-dom";

export function RouteErrorBoundary() {
	const navigate = useNavigate();
	const error = useRouteError();

	// A crash while rendering a page. Missing pages (404s) aren't bugs.
	useEffect(() => {
		resetFailedPages();
		if (!isRouteErrorResponse(error)) {
			reportError(error, { boundary: "route" });
		}
	}, [error]);

	const title = isRouteErrorResponse(error)
		? `${error.status} ${error.statusText}`
		: "Couldn't show this page";
	const description = isRouteErrorResponse(error)
		? "We couldn't load this page."
		: "Try again, or go back to the previous page.";

	return (
		<div className='mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center'>
			<AlertTriangleIcon className='size-6 text-destructive' />
			<h2 className='text-lg font-semibold'>{title}</h2>
			<p className='text-sm text-muted-foreground'>{description}</p>
			<Button size='sm' variant='outline' onClick={() => navigate(-1)}>
				Go back
			</Button>
			<Button
				size='sm'
				variant='secondary'
				onClick={() => window.location.reload()}
			>
				Refresh
			</Button>
		</div>
	);
}
