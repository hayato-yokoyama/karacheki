import { Chart, HStack, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
	containerBackground,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	monospacedDigit,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { WeightWidgetProps } from "@/services/weightWidgetTimeline";

/**
 * 週平均のウィジェット
 *
 * "widget" を付けた関数は文字列にされ、アプリとは別の場所で実行される。
 * この関数の外にある定数や関数は参照できないので、必要なものは中に書き、
 * 計算と整形は渡す前に済ませる（`services/weightWidgetTimeline.ts`）
 */
const WeightWidget = (
	props: WeightWidgetProps,
	{ widgetFamily }: WidgetEnvironment,
) => {
	"widget";

	// theme/designTokens.ts の onHero / onHeroSubtle / HERO_GRADIENT_COLORS に合わせる
	const primary = foregroundStyle("#FFFFFF");
	const subtle = foregroundStyle("#FFFFFFD9");
	const background = containerBackground("#0A56A6", "widget");
	const fill = frame({
		maxWidth: 10000,
		maxHeight: 10000,
		alignment: "leading",
	});

	// 一度もアプリから値を渡していないとき、props は空で来る
	if (!props.averageLabel) {
		return (
			<VStack alignment="leading" modifiers={[fill, background]}>
				<Text modifiers={[font({ size: 13 }), primary]}>
					アプリを開くと週平均が表示されます
				</Text>
			</VStack>
		);
	}

	const numbers = (
		<VStack alignment="leading" spacing={2}>
			<Text modifiers={[font({ size: 12, weight: "medium" }), subtle]}>
				今週の平均
			</Text>
			<HStack alignment="firstTextBaseline" spacing={2}>
				<Text
					modifiers={[
						font({ size: 34, weight: "bold", design: "rounded" }),
						monospacedDigit(),
						lineLimit(1),
						minimumScaleFactor(0.6),
						primary,
					]}
				>
					{props.averageLabel}
				</Text>
				<Text modifiers={[font({ size: 14 }), subtle]}>kg</Text>
			</HStack>
			<Text
				modifiers={[
					font({ size: 14, weight: "semibold" }),
					monospacedDigit(),
					lineLimit(1),
					primary,
				]}
			>
				{props.diffLabel ? `先週比 ${props.diffLabel}` : "先週比 --"}
			</Text>
			<Spacer />
			<Text modifiers={[font({ size: 10 }), lineLimit(1), subtle]}>
				{props.updatedLabel}
			</Text>
		</VStack>
	);

	if (widgetFamily !== "systemMedium") {
		return (
			<HStack modifiers={[fill, background]}>
				{numbers}
				<Spacer />
			</HStack>
		);
	}

	return (
		<HStack spacing={16} modifiers={[fill, background]}>
			{numbers}
			<VStack alignment="trailing" spacing={6}>
				<Text modifiers={[font({ size: 11 }), lineLimit(1), subtle]}>
					{props.periodLabel}
				</Text>
				<Chart
					data={props.points}
					type="line"
					showGrid={false}
					animate={false}
					lineStyle={{ color: "#FFFFFF", width: 2.5, pointSize: 18 }}
				/>
				<Text modifiers={[font({ size: 10 }), lineLimit(1), subtle]}>
					直近8週の週平均
				</Text>
			</VStack>
		</HStack>
	);
};

/** 名前は app.config.ts の expo-widgets の設定とそろえる */
export const weightWidget = createWidget<WeightWidgetProps>(
	"WeightWidget",
	WeightWidget,
);
