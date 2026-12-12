import { type ComponentProps, useMemo, useRef, useState } from "react";
import type { AccessibilityActionEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { type CSSAnimationKeyframes } from "react-native-reanimated";
import { View } from "tamagui";
import { getSeekIndex } from "@/services/timelapse";
import { layout } from "@/theme/designTokens";

const TRACK_HEIGHT = 4;
const TRACK_GAP = 4;
/** 1枚ぶんの線の最小の幅。これより細くなる枚数では、区切らず1本の線にする */
const TRACK_MIN_WIDTH = 4;
const TRACK_COLOR = "rgba(255,255,255,0.26)";
const TRACK_DISABLED_COLOR = "rgba(255,255,255,0.18)";
const KNOB_SIZE = 14;

export type TimelapseSeekBarProps = {
	/** 出している写真が何枚目か（0 始まり） */
	index: number;
	count: number;
	/** 進んでいるかどうか。false なら今の写真のぶんまで塗って止めておく */
	isRunning: boolean;
	/** 1枚ぶんを塗り終えるまでの長さ */
	holdMs: number;
	disabled: boolean;
	/** 触れた位置の写真が変わるたびに呼ぶ。触れた瞬間にも呼ぶ */
	onSeek: (index: number) => void;
};

/** 写真1枚を線1本で表すシークバー（#37） */
export const TimelapseSeekBar = ({
	index,
	count,
	isRunning,
	holdMs,
	disabled,
	onSeek,
}: TimelapseSeekBarProps) => {
	const [width, setWidth] = useState(0);

	// ジェスチャーのコールバックから常に最新値を読めるようにする
	const seekRef = useRef({ width, count, disabled, onSeek });
	seekRef.current = { width, count, disabled, onSeek };

	const gesture = useMemo(() => {
		const seek = (x: number) => {
			const current = seekRef.current;

			if (!current.disabled) {
				current.onSeek(
					getSeekIndex({ x, width: current.width, count: current.count }),
				);
			}
		};

		return (
			Gesture.Pan()
				// 再生位置を React の state で持つため、コールバックは JS スレッドで動かす
				.runOnJS(true)
				.onBegin((event) => seek(event.x))
				.onUpdate((event) => seek(event.x))
		);
	}, []);

	const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
		const next =
			event.nativeEvent.actionName === "increment" ? index + 1 : index - 1;

		if (!disabled && next >= 0 && next < count) {
			onSeek(next);
		}
	};

	const canSplit =
		count * TRACK_MIN_WIDTH + (count - 1) * TRACK_GAP <= width || width === 0;
	const trackCount = canSplit ? Math.max(count, 1) : 1;
	const trackWidth = (width - (trackCount - 1) * TRACK_GAP) / trackCount;

	/** 1枚ぶんを塗り終えるまでの動き。止まっているときは動かさず、塗り終えた姿を出す */
	const getFillAnimation = (from: CSSAnimationKeyframes["from"]) =>
		isRunning && {
			animationName: { from },
			animationDuration: holdMs,
			animationTimingFunction: "linear" as const,
		};

	/** 今の写真を塗り始める位置と塗り終える位置。線の本数を単位にした小数 */
	const filledFrom = count > 0 ? (index * trackCount) / count : 0;
	const filledTo = count > 0 ? ((index + 1) * trackCount) / count : 0;

	const currentTrackIndex = Math.ceil(filledTo) - 1;
	const getKnobTransform = (filled: number) => [
		{
			translateX:
				filled * trackWidth + currentTrackIndex * TRACK_GAP - KNOB_SIZE / 2,
		},
	];

	return (
		<GestureDetector gesture={gesture}>
			<View
				flex={1}
				height={layout.touchTargetHeight}
				flexDirection="row"
				gap={TRACK_GAP}
				alignItems="center"
				opacity={disabled ? 0.5 : 1}
				onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
				accessible
				accessibilityRole="adjustable"
				accessibilityLabel="再生位置"
				accessibilityState={{ disabled }}
				accessibilityValue={{ text: `${count}枚中${index + 1}枚目` }}
				accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
				onAccessibilityAction={handleAccessibilityAction}
			>
				{Array.from({ length: trackCount }, (_, trackIndex) => (
					<Track
						// biome-ignore lint/suspicious/noArrayIndexKey: 線は位置だけで決まり、並び替わらない
						key={trackIndex}
						fillStyle={[
							{ width: toFillWidth(filledTo - trackIndex) },
							trackIndex === currentTrackIndex &&
								getFillAnimation({
									width: toFillWidth(filledFrom - trackIndex),
								}),
						]}
						disabled={disabled}
					/>
				))}
				{!disabled && width > 0 && (
					<Animated.View
						pointerEvents="none"
						style={[
							{
								position: "absolute",
								left: 0,
								top: (layout.touchTargetHeight - KNOB_SIZE) / 2,
								width: KNOB_SIZE,
								height: KNOB_SIZE,
								borderRadius: KNOB_SIZE / 2,
								backgroundColor: "#FFFFFF",
								shadowColor: "#000000",
								shadowOpacity: 0.5,
								shadowRadius: 2,
								shadowOffset: { width: 0, height: 1 },
								transform: getKnobTransform(filledTo),
							},
							getFillAnimation({ transform: getKnobTransform(filledFrom) }),
						]}
					/>
				)}
			</View>
		</GestureDetector>
	);
};

const toFillWidth = (filled: number): `${number}%` =>
	`${Math.min(Math.max(filled, 0), 1) * 100}%`;

const Track = ({
	fillStyle,
	disabled,
}: {
	fillStyle: ComponentProps<typeof Animated.View>["style"];
	disabled: boolean;
}) => (
	<View
		flex={1}
		height={TRACK_HEIGHT}
		borderRadius={TRACK_HEIGHT / 2}
		overflow="hidden"
		backgroundColor={disabled ? TRACK_DISABLED_COLOR : TRACK_COLOR}
	>
		{!disabled && (
			<Animated.View
				style={[{ height: "100%", backgroundColor: "#FFFFFF" }, fillStyle]}
			/>
		)}
	</View>
);
