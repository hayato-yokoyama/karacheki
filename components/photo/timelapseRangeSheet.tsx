import RNDateTimePicker, {
	type DateTimePickerChangeEvent,
} from "@react-native-community/datetimepicker";
import { startOfDay } from "date-fns";
import { Info, Play, X } from "lucide-react-native";
import { type ReactNode, useEffect, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sheet, SizableText, View, XStack, YStack } from "tamagui";
import {
	CHROME_ACCENT_COLOR,
	CHROME_TEXT_COLOR,
} from "@/components/photo/chrome";
import { NumberText } from "@/components/ui";
import type { BodyPhoto } from "@/services/bodyPhotoService";
import { TIMELAPSE_PLAYABLE_COUNT } from "@/services/timelapse";
import {
	canChooseTimelapseRange,
	countPlayableInRange,
	formatCustomTimelapseRange,
	getTimelapseYears,
	isSameTimelapseRangeKind,
	normalizeTimelapseRange,
	type TimelapseRange,
} from "@/services/timelapseRange";

/**
 * シートの色
 *
 * タイムラプスは地が黒で固定の画面なので、テーマのシート（`BottomSheet`）ではなく、
 * テーマによらない暗い色で描く
 */
const SHEET_BACKGROUND = "#1A1E26";
const SHEET_OVERLAY = "rgba(0,0,0,0.62)";
const SHEET_RADIUS = 24;
const SHEET_PADDING_HORIZONTAL = 16;
const HANDLE_COLOR = "rgba(255,255,255,0.3)";

const MUTED_COLOR = "rgba(255,255,255,0.6)";
const GROUP_BACKGROUND = "rgba(255,255,255,0.06)";
const GROUP_DIVIDER = "rgba(255,255,255,0.08)";
const CHIP_BACKGROUND = "rgba(255,255,255,0.08)";
/** 押せない選択肢の不透明度 */
const DISABLED_OPACITY = 0.35;

const ROW_HEIGHT = 52;
const RADIO_SIZE = 22;
const CHIP_HEIGHT = 44;
const DATE_FIELD_MIN_HEIGHT = 56;
const APPLY_BUTTON_HEIGHT = 52;

const PRESETS: TimelapseRange[] = [
	{ kind: "all" },
	{ kind: "last3Months" },
	{ kind: "lastYear" },
];

const PRESET_LABELS = {
	all: "全期間",
	last3Months: "直近3か月",
	lastYear: "直近1年",
} as const;

type CustomDates = { start: Date | null; end: Date | null };

const toCustomDates = (range: TimelapseRange): CustomDates =>
	range.kind === "custom"
		? { start: range.start, end: range.end }
		: { start: null, end: null };

export type TimelapseRangeSheetProps = {
	open: boolean;
	onClose: () => void;
	/** 外した写真も含む、撮影時刻の古い順のすべての写真。1枚以上ある */
	photos: BodyPhoto[];
	/** 「直近」の基準 */
	now: Date;
	/** いま選んでいる期間 */
	range: TimelapseRange;
	/** 期間を選んだとき。閉じるのは呼んだ側に任せる */
	onChangeRange: (range: TimelapseRange) => void;
};

/**
 * タイムラプスで再生する期間を選ぶシート（#97）
 *
 * 全期間・直近・年はタップでそのまま決まる。期間の指定だけは日付を2つ選ぶので、
 * 「この期間で再生」で決める。再生できる枚数に満たない期間は、選ぶ前に押せなくする
 *
 * タイムラプスは fullScreenModal で開くので、ルートへ Portal で出す modal なシートだと
 * その下に隠れてしまう。画面の中に重ねる（呼ぶ側で画面全体を覆う位置に置く）
 */
export const TimelapseRangeSheet = ({
	open,
	onClose,
	photos,
	now,
	range,
	onChangeRange,
}: TimelapseRangeSheetProps) => {
	const insets = useSafeAreaInsets();

	const [isCustomSelected, setIsCustomSelected] = useState(
		range.kind === "custom",
	);
	const [customDates, setCustomDates] = useState(() => toCustomDates(range));

	// 閉じている間に、いまの期間へ戻しておく。決めずに閉じた入力を次に持ち越さない
	useEffect(() => {
		if (!open) {
			setIsCustomSelected(range.kind === "custom");
			setCustomDates(toCustomDates(range));
		}
	}, [open, range]);

	const count = (target: TimelapseRange) =>
		countPlayableInRange(photos, target, now);
	const canChoose = (target: TimelapseRange) =>
		canChooseTimelapseRange(photos, target, now);
	const isChecked = (target: TimelapseRange) =>
		!isCustomSelected && isSameTimelapseRangeKind(range, target);

	const customRange: TimelapseRange = { kind: "custom", ...customDates };
	const customCount = count(customRange);

	return (
		<Sheet
			open={open}
			onOpenChange={(next: boolean) => {
				if (!next) {
					onClose();
				}
			}}
			snapPointsMode="fit"
			dismissOnSnapToBottom
			// fullScreenModal の上に出すため、Portal を使わない
			modal={false}
		>
			<Sheet.Overlay backgroundColor={SHEET_OVERLAY} />
			<Sheet.Frame
				accessibilityViewIsModal
				backgroundColor={SHEET_BACKGROUND}
				borderTopLeftRadius={SHEET_RADIUS}
				borderTopRightRadius={SHEET_RADIUS}
				paddingHorizontal={SHEET_PADDING_HORIZONTAL}
				paddingBottom={Math.max(insets.bottom, SHEET_PADDING_HORIZONTAL)}
			>
				<View
					alignSelf="center"
					width={36}
					height={5}
					marginTop={8}
					marginBottom={12}
					borderRadius={3}
					backgroundColor={HANDLE_COLOR}
				/>
				<XStack
					paddingHorizontal={4}
					paddingBottom={12}
					alignItems="baseline"
					justifyContent="space-between"
				>
					<SizableText
						fontSize={18}
						fontWeight="800"
						color={CHROME_TEXT_COLOR}
						accessibilityRole="header"
					>
						再生する期間
					</SizableText>
					<SizableText fontSize={12} color={MUTED_COLOR}>
						撮影日で絞り込みます
					</SizableText>
				</XStack>

				<OptionGroup>
					{PRESETS.map((preset, index) => (
						<RadioRow
							key={preset.kind}
							label={PRESET_LABELS[preset.kind as keyof typeof PRESET_LABELS]}
							checked={isChecked(preset)}
							disabled={!canChoose(preset)}
							hasDivider={index < PRESETS.length - 1}
							right={<PhotoCount count={count(preset)} />}
							onPress={() => onChangeRange(preset)}
						/>
					))}
				</OptionGroup>

				<SectionLabel>年ごと</SectionLabel>
				<XStack flexWrap="wrap" gap={8}>
					{getTimelapseYears(photos).map((year) => {
						const yearRange: TimelapseRange = { kind: "year", year };

						return (
							<YearChip
								key={year}
								year={year}
								count={count(yearRange)}
								checked={isChecked(yearRange)}
								disabled={!canChoose(yearRange)}
								onPress={() => onChangeRange(yearRange)}
							/>
						);
					})}
				</XStack>

				<SectionLabel>期間を指定</SectionLabel>
				<OptionGroup>
					<RadioRow
						label="期間を指定"
						checked={isCustomSelected}
						right={
							isCustomSelected ? undefined : (
								<SizableText fontSize={13} color="rgba(255,255,255,0.5)">
									開始日・終了日
								</SizableText>
							)
						}
						onPress={() => setIsCustomSelected(true)}
					/>
					{isCustomSelected && (
						<CustomRangeFields
							photos={photos}
							dates={customDates}
							count={customCount}
							onChange={setCustomDates}
						/>
					)}
				</OptionGroup>

				{isCustomSelected && (
					<ApplyButton
						disabled={customCount < TIMELAPSE_PLAYABLE_COUNT}
						onPress={() => onChangeRange(normalizeTimelapseRange(customRange))}
					/>
				)}
			</Sheet.Frame>
		</Sheet>
	);
};

const OptionGroup = ({ children }: { children: ReactNode }) => (
	<YStack
		borderRadius={16}
		backgroundColor={GROUP_BACKGROUND}
		overflow="hidden"
		accessibilityRole="radiogroup"
	>
		{children}
	</YStack>
);

const SectionLabel = ({ children }: { children: string }) => (
	<SizableText
		paddingTop={16}
		paddingHorizontal={4}
		paddingBottom={8}
		fontSize={12}
		fontWeight="700"
		color={MUTED_COLOR}
	>
		{children}
	</SizableText>
);

/** 「12枚」。数字は数値の書体で、単位は日本語の書体で出す */
const PhotoCount = ({ count }: { count: number }) => (
	<XStack alignItems="baseline">
		<NumberText weight="600" fontSize={15} color={MUTED_COLOR}>
			{count}
		</NumberText>
		<SizableText fontSize={12} fontWeight="600" color={MUTED_COLOR}>
			枚
		</SizableText>
	</XStack>
);

const RadioRow = ({
	label,
	checked,
	disabled = false,
	hasDivider = false,
	right,
	onPress,
}: {
	label: string;
	checked: boolean;
	disabled?: boolean;
	hasDivider?: boolean;
	right?: ReactNode;
	onPress: () => void;
}) => (
	<XStack
		minHeight={ROW_HEIGHT}
		paddingHorizontal={16}
		gap={12}
		alignItems="center"
		borderBottomWidth={hasDivider ? 1 : 0}
		borderBottomColor={GROUP_DIVIDER}
		opacity={disabled ? DISABLED_OPACITY : 1}
		pressStyle={disabled ? undefined : { opacity: 0.7 }}
		accessible
		accessibilityRole="radio"
		accessibilityLabel={label}
		accessibilityState={{ checked, disabled }}
		onPress={disabled ? undefined : onPress}
	>
		<View
			width={RADIO_SIZE}
			height={RADIO_SIZE}
			borderRadius={RADIO_SIZE / 2}
			alignItems="center"
			justifyContent="center"
			{...(checked
				? { backgroundColor: CHROME_ACCENT_COLOR }
				: { borderWidth: 2, borderColor: "rgba(255,255,255,0.45)" })}
		>
			{checked && (
				<View
					width={8}
					height={8}
					borderRadius={4}
					backgroundColor={CHROME_TEXT_COLOR}
				/>
			)}
		</View>
		<SizableText
			flex={1}
			fontSize={16}
			fontWeight={checked ? "800" : "500"}
			color={CHROME_TEXT_COLOR}
		>
			{label}
		</SizableText>
		{right}
	</XStack>
);

const YearChip = ({
	year,
	count,
	checked,
	disabled,
	onPress,
}: {
	year: number;
	count: number;
	checked: boolean;
	disabled: boolean;
	onPress: () => void;
}) => (
	<XStack
		height={CHIP_HEIGHT}
		paddingHorizontal={14}
		gap={6}
		alignItems="center"
		borderRadius={CHIP_HEIGHT / 2}
		backgroundColor={checked ? CHROME_ACCENT_COLOR : CHIP_BACKGROUND}
		opacity={disabled ? DISABLED_OPACITY : 1}
		pressStyle={disabled ? undefined : { opacity: 0.7 }}
		accessible
		accessibilityRole="radio"
		accessibilityLabel={`${year}年、${count}枚`}
		accessibilityState={{ checked, disabled }}
		onPress={disabled ? undefined : onPress}
	>
		<XStack alignItems="baseline">
			<NumberText fontSize={17} color={CHROME_TEXT_COLOR}>
				{year}
			</NumberText>
			<SizableText fontSize={13} fontWeight="700" color={CHROME_TEXT_COLOR}>
				年
			</SizableText>
		</XStack>
		<PhotoCount count={count} />
	</XStack>
);

/** 開始日・終了日の欄と、その期間に入る枚数 */
const CustomRangeFields = ({
	photos,
	dates,
	count,
	onChange,
}: {
	photos: BodyPhoto[];
	dates: CustomDates;
	count: number;
	onChange: (dates: CustomDates) => void;
}) => {
	const { start, end } = dates;
	const oldest = startOfDay(new Date(photos[0].takenAt));
	const newest = startOfDay(new Date(photos[photos.length - 1].takenAt));
	const summary = formatCustomTimelapseRange(dates, { withWords: true });

	return (
		<YStack>
			<XStack
				paddingTop={12}
				paddingHorizontal={16}
				paddingBottom={14}
				gap={8}
				alignItems="center"
			>
				<DateField
					label="開始日"
					value={start}
					maximumDate={end ?? undefined}
					// 空の欄を開いたら、まず一番古い写真の日を入れる。入れても枚数は変わらない
					onFill={() =>
						onChange({ start: end && end < oldest ? end : oldest, end })
					}
					onChange={(next) => onChange({ start: next, end })}
					onClear={() => onChange({ start: null, end })}
				/>
				<SizableText fontSize={14} color="rgba(255,255,255,0.5)">
					〜
				</SizableText>
				<DateField
					label="終了日"
					value={end}
					minimumDate={start ?? undefined}
					onFill={() =>
						onChange({ start, end: start && start > newest ? start : newest })
					}
					onChange={(next) => onChange({ start, end: next })}
					onClear={() => onChange({ start, end: null })}
				/>
			</XStack>

			{count < TIMELAPSE_PLAYABLE_COUNT ? (
				<XStack
					paddingHorizontal={16}
					paddingBottom={14}
					gap={8}
					alignItems="flex-start"
					accessibilityLiveRegion="polite"
				>
					<Info color={CHROME_TEXT_COLOR} size={18} strokeWidth={2} />
					<YStack flex={1} gap={1}>
						<SizableText
							fontSize={13}
							fontWeight="800"
							color={CHROME_TEXT_COLOR}
						>
							この期間の写真は{count}枚です
						</SizableText>
						<SizableText fontSize={12} color="rgba(255,255,255,0.65)">
							{TIMELAPSE_PLAYABLE_COUNT}
							枚以上入るように、期間を広げてください
						</SizableText>
					</YStack>
				</XStack>
			) : (
				<XStack
					paddingHorizontal={16}
					paddingBottom={14}
					alignItems="baseline"
					flexWrap="wrap"
				>
					<SizableText
						fontSize={summary ? 15 : 13}
						fontWeight={summary ? "700" : "400"}
						color={summary ? CHROME_TEXT_COLOR : "rgba(255,255,255,0.75)"}
					>
						{summary ?? "すべて"}
					</SizableText>
					<SizableText fontSize={13} color="rgba(255,255,255,0.75)">
						{" の写真 "}
					</SizableText>
					<NumberText fontSize={15} color={CHROME_TEXT_COLOR}>
						{count}
					</NumberText>
					<SizableText fontSize={13} color="rgba(255,255,255,0.75)">
						枚
					</SizableText>
				</XStack>
			)}
		</YStack>
	);
};

/**
 * 開始日・終了日の欄
 *
 * 日付の選び方は OS に委ねる（`photo/add.tsx` と同じ）。指定なしの欄はタップで日付を入れ、
 * 入っている欄は × で指定なしに戻す。片方だけの期間（「2024年以降」）を作れるようにするため
 */
const DateField = ({
	label,
	value,
	minimumDate,
	maximumDate,
	onFill,
	onChange,
	onClear,
}: {
	label: string;
	value: Date | null;
	minimumDate?: Date;
	maximumDate?: Date;
	onFill: () => void;
	onChange: (date: Date) => void;
	onClear: () => void;
}) => {
	const frame = {
		flex: 1,
		minHeight: DATE_FIELD_MIN_HEIGHT,
		paddingVertical: 6,
		paddingHorizontal: 12,
		borderRadius: 14,
		backgroundColor: "rgba(255,255,255,0.04)",
		justifyContent: "center",
		gap: 2,
	} as const;

	if (!value) {
		return (
			<YStack
				{...frame}
				borderWidth={1}
				borderColor="rgba(255,255,255,0.16)"
				pressStyle={{ opacity: 0.7 }}
				accessible
				accessibilityRole="button"
				accessibilityLabel={`${label}、指定なし`}
				accessibilityHint="日付を入れます"
				onPress={onFill}
			>
				<FieldLabel>{label}</FieldLabel>
				<SizableText
					fontSize={14}
					fontWeight="600"
					color="rgba(255,255,255,0.45)"
				>
					指定なし
				</SizableText>
			</YStack>
		);
	}

	return (
		<YStack {...frame} borderWidth={1.5} borderColor={CHROME_ACCENT_COLOR}>
			<XStack alignItems="center" justifyContent="space-between">
				<FieldLabel>{label}</FieldLabel>
				<View
					width={20}
					height={20}
					borderRadius={10}
					alignItems="center"
					justifyContent="center"
					backgroundColor="rgba(255,255,255,0.14)"
					hitSlop={12}
					pressStyle={{ opacity: 0.7 }}
					accessible
					accessibilityRole="button"
					accessibilityLabel={`${label}を指定なしにする`}
					onPress={onClear}
				>
					<X color={CHROME_TEXT_COLOR} size={12} strokeWidth={2.6} />
				</View>
			</XStack>
			<XStack>
				<RNDateTimePicker
					value={value}
					mode="date"
					display="compact"
					locale="ja-JP"
					themeVariant="dark"
					accentColor={CHROME_ACCENT_COLOR}
					minimumDate={minimumDate}
					maximumDate={maximumDate}
					accessibilityLabel={label}
					onValueChange={(_event: DateTimePickerChangeEvent, date: Date) =>
						onChange(date)
					}
				/>
			</XStack>
		</YStack>
	);
};

const FieldLabel = ({ children }: { children: string }) => (
	<SizableText fontSize={11} fontWeight="700" color={MUTED_COLOR}>
		{children}
	</SizableText>
);

const ApplyButton = ({
	disabled,
	onPress,
}: {
	disabled: boolean;
	onPress: () => void;
}) => {
	const color = disabled ? "rgba(255,255,255,0.4)" : CHROME_TEXT_COLOR;

	return (
		<XStack
			height={APPLY_BUTTON_HEIGHT}
			marginTop={16}
			gap={8}
			alignItems="center"
			justifyContent="center"
			borderRadius={APPLY_BUTTON_HEIGHT / 2}
			backgroundColor={
				disabled ? "rgba(255,255,255,0.12)" : CHROME_ACCENT_COLOR
			}
			pressStyle={disabled ? undefined : { opacity: 0.85 }}
			accessible
			accessibilityRole="button"
			accessibilityLabel="この期間で再生"
			accessibilityState={{ disabled }}
			onPress={disabled ? undefined : onPress}
		>
			<Play color={color} fill={color} size={18} strokeWidth={1.5} />
			<SizableText fontSize={16} fontWeight="800" color={color}>
				この期間で再生
			</SizableText>
		</XStack>
	);
};
