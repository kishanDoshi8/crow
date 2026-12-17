import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

// Counts from 0 up (or down) to a value once, for a result landing.
export function CountTo({
	value,
	format,
	delay = 0,
	duration = 0.9,
	className,
}: Readonly<{
	value: number;
	format: (value: number) => string;
	delay?: number;
	duration?: number;
	className?: string;
}>) {
	const ref = useRef<HTMLSpanElement>(null);
	const reduceMotion = useReducedMotion();
	const formatRef = useRef(format);
	formatRef.current = format;

	useEffect(() => {
		const node = ref.current;
		if (!node) return;
		if (reduceMotion) {
			node.textContent = formatRef.current(value);
			return;
		}
		node.textContent = formatRef.current(0);
		const controls = animate(0, value, {
			duration,
			delay,
			ease: [0.16, 1, 0.3, 1],
			onUpdate: (latest) => {
				node.textContent = formatRef.current(Math.round(latest));
			},
		});
		return () => controls.stop();
	}, [value, delay, duration, reduceMotion]);

	return (
		<span ref={ref} className={className}>
			{format(value)}
		</span>
	);
}
