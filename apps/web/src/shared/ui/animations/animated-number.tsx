import { animate, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

interface AnimatedNumberProps {
	value: number;
	format?: (value: number) => string;
	className?: string;
}

// Changes from one number to the next with a short, quick count, e.g. a pick
// amount as it's adjusted. Lands straight on the value when it first shows
// (a sheet opening with a stake already set) and with "reduce motion" on.
export function AnimatedNumber({
	value,
	format = (n) => Math.round(n).toLocaleString(),
	className,
}: Readonly<AnimatedNumberProps>) {
	const ref = useRef<HTMLSpanElement>(null);
	const motionValue = useMotionValue(value);
	const mountedAt = useRef(performance.now());
	const reduceMotion = useReducedMotion();
	const formatRef = useRef(format);
	formatRef.current = format;

	useEffect(
		() =>
			motionValue.on("change", (latest) => {
				if (ref.current) ref.current.textContent = formatRef.current(Math.round(latest));
			}),
		[motionValue],
	);

	useEffect(() => {
		// Values set while the sheet is still opening aren't a change to show.
		if (reduceMotion || performance.now() - mountedAt.current < 250) {
			motionValue.jump(value);
			if (ref.current) ref.current.textContent = formatRef.current(value);
			return;
		}
		const controls = animate(motionValue, value, {
			type: "spring",
			stiffness: 260,
			damping: 32,
			restDelta: 0.5,
		});
		return () => controls.stop();
	}, [motionValue, reduceMotion, value]);

	return (
		<span ref={ref} className={className}>
			{format(value)}
		</span>
	);
}
