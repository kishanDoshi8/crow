import { useId } from "react";
import { haptic, setEffectOn, useEffectSetting, type EffectSetting } from "@/shared/lib/effects";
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

// Effects on this device: the results recap and vibration.
export function EffectsSettings() {
	return (
		<div className='divide-y rounded-xl border'>
			{ROWS.map((row) => (
				<EffectRow key={row.setting} {...row} />
			))}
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
