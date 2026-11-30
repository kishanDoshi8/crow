import { CheckIcon } from "lucide-react";
import { toast } from "sonner";
import { useGlobalPreferences, useSetTheme } from "@/features/preferences/hooks/preferences";
import { THEMES, isThemeId, readCachedTheme, type ThemeId } from "@/shared/lib/theme";
import { cn } from "@/shared/lib/utils";

// Settings > Theme: the colour themes as cards, each previewed in its
// own colours. Picking one paints it at once and saves it to the account.
export function ThemePicker() {
	const { data: preferences } = useGlobalPreferences();
	const { mutate: saveTheme } = useSetTheme();
	const selected: ThemeId = isThemeId(preferences?.theme)
		? preferences.theme
		: readCachedTheme();

	const handleSelect = (theme: ThemeId) => {
		if (theme === selected) return;
		saveTheme(theme, {
			onError: () => {
				toast.error("Couldn't save your theme. Try again.", {
					position: "top-center",
				});
			},
		});
	};

	return (
		<div
			role='radiogroup'
			aria-label='Theme'
			className='grid grid-cols-2 gap-3 md:grid-cols-3'
		>
			{THEMES.map((theme) => {
				const isSelected = theme.id === selected;
				return (
					<button
						key={theme.id}
						type='button'
						role='radio'
						aria-checked={isSelected}
						onClick={() => handleSelect(theme.id)}
						className={cn(
							"group flex flex-col gap-2 rounded-xl border bg-card p-2 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
							isSelected
								? "border-primary ring-1 ring-primary"
								: "hover:border-foreground/25",
						)}
					>
						<ThemePreview theme={theme.id} />
						<span className='flex items-start justify-between gap-2 px-1 pb-0.5'>
							<span className='min-w-0'>
								<span className='block text-sm font-semibold'>
									{theme.name}
								</span>
								<span className='block text-xs text-muted-foreground'>
									{theme.description}
								</span>
							</span>
							{isSelected ? (
								<CheckIcon
									className='mt-0.5 size-4 shrink-0 text-primary'
									aria-hidden='true'
								/>
							) : null}
						</span>
					</button>
				);
			})}
		</div>
	);
}

// A tiny room screen drawn in the theme's own tokens: the `.dark` wrapper
// (plus data-theme) scopes every colour inside it to that theme.
function ThemePreview({ theme }: Readonly<{ theme: ThemeId }>) {
	return (
		<span
			aria-hidden='true'
			className='dark block overflow-hidden rounded-lg border border-border bg-background p-2'
			data-theme={theme === "classic" ? undefined : theme}
		>
			<span className='block space-y-1.5 rounded-md bg-card p-2'>
				<span className='flex items-center justify-between gap-2'>
					<span className='h-1.5 w-10 rounded-full bg-foreground/80' />
					<span className='h-1.5 w-6 rounded-full bg-accent' />
				</span>
				<span className='block h-1 w-14 rounded-full bg-muted-foreground/50' />
				<span className='flex gap-1 pt-0.5'>
					<span className='h-1 flex-1 rounded-full bg-win' />
					<span className='h-1 w-1/4 rounded-full bg-loss' />
				</span>
				<span className='block h-4 rounded-md bg-linear-to-r from-action-from to-action-to' />
			</span>
		</span>
	);
}
