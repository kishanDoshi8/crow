import { useId } from "react";
import { haptic, setEffectOn, useEffectSetting, type EffectSetting } from "@/shared/lib/effects";
import { PlayIcon } from "lucide-react";
import { replayRecap } from "@/features/recap";
import { Button } from "@/shared/ui/button";
import { Switch } from "@/shared/ui/switch";

const ROWS: Array<{ setting: EffectSetting; title: string; description: string }> = [
	{
		setting: "resultsRecap",
		title: "Results recap",
		description: "When you open Crow, show how your picks turned out, one card at a time.",
	},
	{
		setting: "haptics",
		title: "Vibration",
		description: "A buzz when your results land. Only on phones that support it.",
	},
];

// Effects on this device: the results recap and vibration, and a way to
// watch the last week's recap again.
export function EffectsSettings() {
	return (
		<div className='divide-y rounded-xl border'>
			{ROWS.map((row) => (
				<EffectRow key={row.setting} {...row} />
			))}
			<div className='flex items-center justify-between gap-4 px-4 py-3'>
				<div className='min-w-0'>
					<span className='block text-sm font-medium'>Replay your week</span>
					<span className='block text-sm text-muted-foreground'>
						The last 7 days in your busiest room, one card at a time.
					</span>
				</div>
				<Button variant='outline' size='sm' className='shrink-0' onClick={() => replayRecap()}>
					<PlayIcon className='size-3.5' />
					Replay
				</Button>
			</div>
		</div>
	);
}

function EffectRow({ setting, title, description }: Readonly<(typeof ROWS)[number]>) {
	const id = useId();
	const on = useEffectSetting(setting);
	return (
		<div className='flex items-start justify-between gap-4 px-4 py-3'>
			<label htmlFor={id} className='min-w-0'>
				<span className='block text-sm font-medium'>{title}</span>
				<span className='block text-sm text-muted-foreground'>{description}</span>
			</label>
			<Switch
				id={id}
				checked={on}
				onCheckedChange={(checked) => {
					setEffectOn(setting, checked);
					if (checked && setting === "haptics") haptic("confirm");
				}}
				className='mt-0.5'
			/>
		</div>
	);
}
