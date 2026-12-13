import type { ReactNode } from "react";
import { View } from "tamagui";

/**
 * 地が黒で固定の画面（トリミング・撮影・タイムラプス）の文言とボタンの色
 *
 * テーマで色を変えない。アクセントもライトの #0057A8 では黒に沈むため、
 * ダーク側の明るい方を使う
 */
export const CHROME_TEXT_COLOR = "#FFFFFF";
export const CHROME_HINT_COLOR = "rgba(255,255,255,0.72)";
export const CHROME_ACCENT_COLOR = "#1670CF";
/** 丸ボタンや選択肢の地 */
export const CHROME_BUTTON_COLOR = "rgba(255,255,255,0.14)";

/** 丸いアイコンボタンの大きさ */
export const CHROME_ICON_BUTTON_SIZE = 44;

/** 黒地の上に置く丸いアイコンボタン */
export const ChromeIconButton = ({
	accessibilityLabel,
	disabled = false,
	onPress,
	children,
}: {
	accessibilityLabel: string;
	disabled?: boolean;
	onPress: () => void;
	children: ReactNode;
}) => (
	<View
		width={CHROME_ICON_BUTTON_SIZE}
		height={CHROME_ICON_BUTTON_SIZE}
		borderRadius={CHROME_ICON_BUTTON_SIZE / 2}
		backgroundColor={CHROME_BUTTON_COLOR}
		alignItems="center"
		justifyContent="center"
		opacity={disabled ? 0.4 : 1}
		pressStyle={{ opacity: 0.7 }}
		onPress={disabled ? undefined : onPress}
		accessible
		accessibilityRole="button"
		accessibilityLabel={accessibilityLabel}
		accessibilityState={{ disabled }}
	>
		{children}
	</View>
);
