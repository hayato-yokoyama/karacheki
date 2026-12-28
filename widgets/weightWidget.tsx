import {
	Circle,
	HStack,
	Image,
	Spacer,
	Text,
	VStack,
	ZStack,
} from "@expo/ui/swift-ui";
import {
	accessibilityElement,
	accessibilityLabel,
	background,
	containerBackground,
	createModifier,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	monospacedDigit,
	opacity,
	padding,
	shapes,
	strokeBorder,
	widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { WeightWidgetProps } from "@/services/weightWidgetTimeline";

/**
 * 週平均のウィジェット。小サイズの全体と、中サイズの左側
 *
 * "widget" を付けた関数は文字列にされ、アプリとは別の場所で実行される。
 * この関数の外にある定数や関数は参照できないので、必要なものは中に書き、
 * 計算と整形は渡す前に済ませる（`services/weightWidgetTimeline.ts`）。
 *
 * 中サイズの折れ線と、一度もアプリを開いていないときの案内は
 * `widgets/ios/WeightWidgetExtras.swift` にある
 */
const WeightWidget = (
	props: WeightWidgetProps,
	{ colorScheme }: WidgetEnvironment,
) => {
	"widget";

	const primary = foregroundStyle("#FFFFFF");
	// 白 88%
	const subtle = foregroundStyle("#FFFFFFE0");
	// 色合い調整で選ばれた色を乗せるもの。WeightWidgetExtras.swift で登録している
	const accentable = createModifier("widgetAccentable");
	const caption = font({ size: 11, weight: "semibold" });

	const days = props.measuredDays.split("");
	const measuredCount = days.filter((day) => day === "1").length;
	const isTodayMeasured = days[days.length - 1] === "1";
	const diffIcon =
		props.diffDirection === "up"
			? "arrow.up"
			: props.diffDirection === "down"
				? "arrow.down"
				: "equal";

	return (
		<VStack
			alignment="leading"
			spacing={0}
			modifiers={[
				frame({ maxWidth: 10000, maxHeight: 10000, alignment: "leading" }),
				containerBackground(
					{
						type: "linearGradient",
						colors:
							colorScheme === "dark"
								? ["#0A4E96", "#083F7C", "#06325F"]
								: ["#0D5FB5", "#0A56A6", "#084C93"],
						startPoint: { x: 0.41, y: 0 },
						endPoint: { x: 0.59, y: 1 },
					},
					"widget",
				),
				widgetURL(props.homeUrl),
			]}
		>
			<Text modifiers={[font({ size: 13, weight: "semibold" }), subtle]}>
				今週の平均
			</Text>
			<HStack
				spacing={5}
				modifiers={[
					padding({ top: 6 }),
					accessibilityElement("ignore"),
					accessibilityLabel(`直近7日のうち${measuredCount}日分を測定`),
				]}
			>
				{days.map((day, index) =>
					day === "1" ? (
						<ZStack
							// biome-ignore lint/suspicious/noArrayIndexKey: 7 日の位置そのものが項目を表す
							key={index}
							modifiers={[frame({ width: 7, height: 7 })]}
						>
							<Circle
								modifiers={[
									frame({ width: 7, height: 7 }),
									primary,
									accentable,
								]}
							/>
							{index === days.length - 1 && (
								<Circle
									modifiers={[
										foregroundStyle("#FFFFFF00"),
										strokeBorder({
											content: "#FFFFFF",
											style: { lineWidth: 1.5 },
											shape: "circle",
										}),
										frame({ width: 14, height: 14 }),
										accentable,
									]}
								/>
							)}
						</ZStack>
					) : (
						<Circle
							// biome-ignore lint/suspicious/noArrayIndexKey: 7 日の位置そのものが項目を表す
							key={index}
							modifiers={[
								foregroundStyle("#FFFFFF00"),
								strokeBorder({
									content: "#FFFFFFE0",
									style: { lineWidth: 1.5 },
									shape: "circle",
								}),
								frame({ width: 7, height: 7 }),
								opacity(0.7),
							]}
						/>
					),
				)}
				<Text
					modifiers={[
						caption,
						monospacedDigit(),
						lineLimit(1),
						subtle,
						// 今日の輪のぶんだけ離す
						padding({ leading: isTodayMeasured ? 6 : 3 }),
					]}
				>
					{`${measuredCount}日分`}
				</Text>
			</HStack>
			<Spacer minLength={0} />
			<HStack alignment="firstTextBaseline" spacing={3}>
				<Text
					modifiers={[
						font({ size: 34, weight: "bold" }),
						monospacedDigit(),
						lineLimit(1),
						minimumScaleFactor(0.85),
						primary,
						accentable,
					]}
				>
					{props.averageLabel}
				</Text>
				<Text modifiers={[font({ size: 14, weight: "semibold" }), subtle]}>
					kg
				</Text>
			</HStack>
			<HStack spacing={6} modifiers={[padding({ top: 4 })]}>
				{props.diffLabel === "" ? (
					// Text に直接 background を付けると、地が二重に描かれる
					<HStack
						modifiers={[
							padding({ horizontal: 10 }),
							frame({ height: 24 }),
							background("#FFFFFF29", shapes.capsule()),
						]}
					>
						<Text
							modifiers={[
								font({ size: 13, weight: "semibold" }),
								primary,
								accentable,
							]}
						>
							--
						</Text>
					</HStack>
				) : (
					<HStack
						spacing={3}
						modifiers={[
							padding({ leading: 6, trailing: 8 }),
							frame({ height: 24 }),
							background("#FFFFFF29", shapes.capsule()),
						]}
					>
						<Image
							systemName={diffIcon}
							modifiers={[
								font({ size: 11, weight: "bold" }),
								primary,
								accentable,
							]}
						/>
						<Text
							modifiers={[
								font({ size: 13, weight: "semibold" }),
								monospacedDigit(),
								lineLimit(1),
								primary,
								accentable,
							]}
						>
							{props.diffLabel}
						</Text>
						<Text modifiers={[caption, primary, accentable]}>kg</Text>
					</HStack>
				)}
				<Text modifiers={[caption, lineLimit(1), subtle]}>先週比</Text>
			</HStack>
		</VStack>
	);
};

/** 名前は app.config.ts の expo-widgets の設定とそろえる */
export const weightWidget = createWidget<WeightWidgetProps>(
	"WeightWidget",
	WeightWidget,
);
