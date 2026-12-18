import { Loader2Icon } from "lucide-react";
import { cn } from "@/shared/lib/utils";

// A small inline spinner, for buttons and rows. Whole pages and sheets use
// PageLoader / CrowLoader (shared/ui/crow-loader.tsx).
function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
	return (
		<Loader2Icon
			role='status'
			aria-label='Loading'
			className={cn("size-4 animate-spin", className)}
			{...props}
		/>
	);
}

export { Spinner };
