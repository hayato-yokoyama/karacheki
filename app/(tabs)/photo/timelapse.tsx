import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigation, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
	Calendar,
	ChevronDown,
	Info,
	Pause,
	Play,
	RotateCcw,
	X,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Alert, AppState } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SizableText, Spinner, View, XStack, YStack } from "tamagui";
import {
	CHROME_ACCENT_COLOR,
	CHROME_BUTTON_COLOR,
	CHROME_HINT_COLOR,
	CHROME_ICON_BUTTON_SIZE,
	CHROME_TEXT_COLOR,
	ChromeIconButton,
} from "@/components/photo/chrome";
import { getPhotoWeight, useAllWeights } from "@/components/photo/photoWeight";
import { TimelapseRangeSheet } from "@/components/photo/timelapseRangeSheet";
import { TimelapseSeekBar } from "@/components/photo/timelapseSeekBar";
import { TimelapseStage } from "@/components/photo/timelapseStage";
import { TimelapseThumbnails } from "@/components/photo/timelapseThumbnails";
import { NumberText } from "@/components/ui";
import {
	type BodyPhoto,
	listBodyPhotos,
	setExcludedFromTimelapse,
	sortByTakenAtAsc,
} from "@/services/bodyPhotoService";
import {
	advanceTimelapse,
	getPlayablePhotos,
	getTimelapseDiffWeight,
	getTimelapseElapsedLabel,
	playTimelapse,
	resolveTimelapsePhoto,
	TIMELAPSE_PLAYABLE_COUNT,
	TIMELAPSE_SPEEDS,
	type TimelapsePlayback,
	type TimelapseSpeed,
} from "@/services/timelapse";
import {
	ALL_TIMELAPSE_RANGE,
	filterPhotosInRange,
	formatTimelapseRangeLabel,
	isSameTimelapseRangeKind,
	type TimelapseRange,
} from "@/services/timelapseRange";
import type { PhotoWeight } from "@/services/weightService";

const PHOTOS_QUERY_KEY = ["bodyPhotos"];

const SPEED_OPTIONS: TimelapseSpeed[] = [1, 2];
const SPEED_OPTION_HEIGHT = 36;

/** 期間のボタン。押せる範囲は丸いアイコンボタンと同じ高さに広げる */
const RANGE_BUTTON_HEIGHT = 36;

const PLAY_BUTTON_SIZE = 56;
/** 再生ボタンは黒地の上の白なので、中のアイコンと文字は黒にする */
const PLAY_BUTTON_ICON_COLOR = "#000000";

/** ホームバーの無い端末で、再生ボタンが画面の縁に貼り付かないようにする下限 */
const MIN_BOTTOM_PADDING = 16;

/**
 * Before/After の写真を古い順に切り替えて見せる画面（#37）
 *
 * 撮影日の期間で、再生する写真を絞り込める（#97）
 */
export default function Timelapse() {
	const isReduceMotionEnabled = useReduceMotionEnabled();
	// 写真を読み終える前に開ききることもあるので、取り逃さないようここで見張る
	const hasEntered = useHasEntered();

	const { data, error } = useQuery({
		queryKey: PHOTOS_QUERY_KEY,
		queryFn: listBodyPhotos,
	});

	const photos = useMemo(() => data && sortByTakenAtAsc(data), [data]);

	if (error || photos?.length === 0) {
		return (
			<TimelapseFrame>
				<SizableText
					padding={24}
					fontSize={14}
					lineHeight={23}
					color={CHROME_HINT_COLOR}
					textAlign="center"
				>
					{error
						? "写真を読み込めませんでした。"
						: "写真が見つかりませんでした。"}
				</SizableText>
			</TimelapseFrame>
		);
	}

	// 「視差効果を減らす」を確かめる前に出すと、自動で動き出してしまう
	if (!photos || isReduceMotionEnabled === undefined) {
		return (
			<TimelapseFrame>
				<YStack flex={1} alignItems="center" justifyContent="center">
					<Spinner size="small" color={CHROME_TEXT_COLOR} />
				</YStack>
			</TimelapseFrame>
		);
	}

	return (
		<TimelapsePlayer
			photos={photos}
			hasEntered={hasEntered}
			isReduceMotionEnabled={isReduceMotionEnabled}
		/>
	);
}

const TimelapsePlayer = ({
	photos,
	hasEntered,
	isReduceMotionEnabled,
}: {
	/** 外した写真も含む、撮影時刻の古い順の写真。1枚以上ある */
	photos: BodyPhoto[];
	/** 画面が開ききったかどうか */
	hasEntered: boolean;
	isReduceMotionEnabled: boolean;
}) => {
	/** 「直近」の基準。開いている間に日付をまたいでも、期間の中身が変わらないよう固定する */
	const [now] = useState(() => new Date());

	/**
	 * 再生する期間（#97）
	 *
	 * 「今これが見たい」に近いので覚えない。開くたびに全期間から始める
	 */
	const [range, setRange] = useState<TimelapseRange>(ALL_TIMELAPSE_RANGE);
	const [isRangeSheetOpen, setIsRangeSheetOpen] = useState(false);

	/**
	 * 期間に入る写真。外した写真も含む
	 *
	 * 開いている間に写真が消えて期間が空になったら、全期間に戻して見せる
	 */
	const rangePhotos = useMemo(() => {
		const inRange = filterPhotosInRange(photos, range, now);

		return inRange.length > 0 ? inRange : photos;
	}, [now, photos, range]);

	/** 再生する写真。期間に入っていて、外していないもの。経過期間と体重差もこの先頭を基準にする */
	const playable = useMemo(() => getPlayablePhotos(rangePhotos), [rangePhotos]);
	const canPlay = playable.length >= TIMELAPSE_PLAYABLE_COUNT;

	const [playback, setPlayback] = useState<TimelapsePlayback>(() => ({
		photoId: (playable.at(0) ?? rangePhotos[0]).id,
		isPlaying: !isReduceMotionEnabled,
	}));
	const [speed, setSpeed] = useState<TimelapseSpeed>(1);
	const { holdMs, fadeMs } = TIMELAPSE_SPEEDS[speed];

	// 期間に入る写真は 1 枚以上あるので必ず決まる
	const photo =
		resolveTimelapsePhoto(rangePhotos, playback.photoId) ?? rangePhotos[0];
	const index = playable.findIndex((item) => item.id === photo.id);
	const isPlaying = playback.isPlaying && canPlay;
	const isAtEnd = !isPlaying && canPlay && index === playable.length - 1;

	// 画面が開ききるまでは進めない。せり上がっている間に最初の写真が過ぎてしまう
	const isRunning = hasEntered && isPlaying;

	const pause = useCallback(
		() => setPlayback((current) => ({ ...current, isPlaying: false })),
		[],
	);

	useEffect(() => {
		if (!isRunning) {
			return;
		}

		// 写真が変わるたびに掛け直すと、描画にかかったぶんだけ1枚が長く出てしまうので、
		// 再生している間は同じタイマーで刻み続ける
		const intervalId = setInterval(
			() =>
				setPlayback(({ photoId }) =>
					advanceTimelapse(
						playable,
						resolveTimelapsePhoto(rangePhotos, photoId)?.id ?? photoId,
					),
				),
			holdMs,
		);

		return () => clearInterval(intervalId);
	}, [holdMs, isRunning, rangePhotos, playable]);

	// アプリを離れたら止める。戻ってきても自動では再開しない
	useEffect(() => {
		const subscription = AppState.addEventListener("change", (nextAppState) => {
			if (nextAppState !== "active") {
				pause();
			}
		});

		return () => subscription.remove();
	}, [pause]);

	const toggleExcluded = useToggleExcluded();

	const handleToggle = useCallback(
		(target: BodyPhoto) => {
			const isExcluded = !target.isExcludedFromTimelapse;

			if (isExcluded) {
				// 続けて外したときに何枚も前の写真を基準に移らないよう、
				// いま見えている写真に合わせてから外す
				setPlayback(({ photoId }) => ({
					photoId: resolveTimelapsePhoto(rangePhotos, photoId)?.id ?? photoId,
					isPlaying: false,
				}));
			}

			toggleExcluded({ id: target.id, isExcluded });
		},
		[rangePhotos, toggleExcluded],
	);

	const handleChangeRange = (next: TimelapseRange) => {
		setIsRangeSheetOpen(false);

		// 同じ選択肢を選び直しただけなら、見ている位置を変えない
		if (
			next.kind !== "custom" &&
			range.kind !== "custom" &&
			isSameTimelapseRangeKind(next, range)
		) {
			return;
		}

		const nextPhotos = filterPhotosInRange(photos, next, now);
		const first = getPlayablePhotos(nextPhotos).at(0) ?? nextPhotos.at(0);

		setRange(next);

		// 期間を変えたら、その期間の最初から流す。動きを減らしたい人には止めたまま見せる
		if (first) {
			setPlayback({ photoId: first.id, isPlaying: !isReduceMotionEnabled });
		}
	};

	const openRangeSheet = () => setIsRangeSheetOpen(true);

	const weights = useAllWeights();

	/** 写真の体重。全期間の記録から探すので、切り替えるたびに探し直さないよう覚えておく */
	const weightOf = useMemo(() => {
		const found = new Map<string, PhotoWeight | null>();

		return (target: BodyPhoto) => {
			if (!weights) {
				return undefined;
			}

			const cached = found.get(target.id);

			if (cached !== undefined) {
				return cached;
			}

			const weight = getPhotoWeight(weights, target);
			found.set(target.id, weight);

			return weight;
		};
	}, [weights]);

	return (
		<TimelapseFrame
			right={<SpeedControl speed={speed} onChangeSpeed={setSpeed} />}
			overlay={
				<TimelapseRangeSheet
					open={isRangeSheetOpen}
					onClose={() => setIsRangeSheetOpen(false)}
					photos={photos}
					now={now}
					range={range}
					onChangeRange={handleChangeRange}
				/>
			}
		>
			<TimelapseStage
				photo={photo}
				upcomingPhotos={playable.slice(index + 1)}
				isPlaying={isPlaying}
				fadeMs={isPlaying && !isReduceMotionEnabled ? fadeMs : 0}
				photoWeight={weightOf(photo)}
				elapsedLabel={getTimelapseElapsedLabel(playable, photo)}
				diffWeight={getTimelapseDiffWeight(playable, photo, weightOf)}
			/>

			<YStack paddingBottom={14}>
				{!canPlay && (
					<NotPlayableNotice
						onChangeRange={range.kind === "all" ? undefined : openRangeSheet}
					/>
				)}
				<XStack
					paddingLeft={16}
					paddingRight={20}
					alignItems="center"
					justifyContent="space-between"
				>
					<RangeButton range={range} onPress={openRangeSheet} />
					<PlayableCount count={playable.length} total={rangePhotos.length} />
				</XStack>
				<TimelapseThumbnails
					photos={rangePhotos}
					currentId={photo.id}
					isPlaying={isPlaying}
					isScrollAnimated={!isReduceMotionEnabled}
					onToggle={handleToggle}
				/>
			</YStack>

			<XStack
				height={PLAY_BUTTON_SIZE}
				paddingHorizontal={20}
				gap={14}
				alignItems="center"
			>
				<PlayButton
					state={isPlaying ? "playing" : isAtEnd ? "ended" : "paused"}
					disabled={!canPlay}
					onPress={() =>
						isPlaying ? pause() : setPlayback(playTimelapse(playable, photo.id))
					}
				/>
				<TimelapseSeekBar
					index={Math.max(index, 0)}
					count={playable.length}
					isRunning={isRunning}
					holdMs={holdMs}
					disabled={!canPlay}
					onSeek={(nextIndex) =>
						setPlayback({ photoId: playable[nextIndex].id, isPlaying: false })
					}
				/>
				<NumberText
					minWidth={40}
					fontSize={16}
					color={canPlay ? CHROME_TEXT_COLOR : "rgba(255,255,255,0.4)"}
					textAlign="right"
				>
					{index + 1}
					<NumberText fontSize={16} color="rgba(255,255,255,0.6)">
						{` / ${playable.length}`}
					</NumberText>
				</NumberText>
			</XStack>
		</TimelapseFrame>
	);
};

/**
 * OS の「視差効果を減らす」がオンかどうか。確かめ終わるまでは undefined
 *
 * Reanimated の `useReducedMotion` はアプリの起動時の値しか返さず、
 * 起動した後に切り替えても反映されない
 */
const useReduceMotionEnabled = () => {
	const [isEnabled, setIsEnabled] = useState<boolean>();

	useEffect(() => {
		AccessibilityInfo.isReduceMotionEnabled().then(setIsEnabled, (error) => {
			// 確かめられないときは、動かさない側に倒す
			console.error(error);
			setIsEnabled(true);
		});

		const subscription = AccessibilityInfo.addEventListener(
			"reduceMotionChanged",
			setIsEnabled,
		);

		return () => subscription.remove();
	}, []);

	return isEnabled;
};

/** モーダルが開ききったかどうか */
const useHasEntered = () => {
	const navigation = useNavigation();
	const [hasEntered, setHasEntered] = useState(false);

	useEffect(
		() =>
			// 型は画面のスタックを知らないので、Native Stack のイベントとして受け取る
			navigation.addListener("transitionEnd" as never, () =>
				setHasEntered(true),
			),
		[navigation],
	);

	return hasEntered;
};

/** 写真を外す・戻す。先に画面へ反映してから書き込む */
const useToggleExcluded = () => {
	const queryClient = useQueryClient();

	const { mutate } = useMutation({
		mutationFn: ({ id, isExcluded }: { id: string; isExcluded: boolean }) =>
			setExcludedFromTimelapse(id, isExcluded),
		// 読み出して書き戻すので、続けてタップされても1件ずつ順に書き込む。
		// 重なると、先の変更が後の書き込みで消える
		scope: { id: "bodyPhotos" },
		onMutate: ({ id, isExcluded }) => {
			// 読み込みの途中だと、後から届いた変更前の値で上書きされてしまう
			queryClient.cancelQueries({ queryKey: PHOTOS_QUERY_KEY });
			queryClient.setQueryData<BodyPhoto[]>(PHOTOS_QUERY_KEY, (photos) =>
				photos?.map((photo) =>
					photo.id === id
						? { ...photo, isExcludedFromTimelapse: isExcluded }
						: photo,
				),
			);
		},
		onError: (error, { isExcluded }) => {
			console.error(error);
			queryClient.invalidateQueries({ queryKey: PHOTOS_QUERY_KEY });
			Alert.alert(
				"エラー",
				isExcluded ? "写真を外せませんでした" : "写真を戻せませんでした",
			);
		},
	});

	return mutate;
};

/** 黒い地と、閉じるボタン・見出しの行 */
const TimelapseFrame = ({
	right,
	overlay,
	children,
}: {
	/** 見出しの右に置くもの */
	right?: ReactNode;
	/** 画面全体に重ねるもの（シート）。セーフエリアの余白の外まで覆えるよう、余白の外側に置く */
	overlay?: ReactNode;
	children: ReactNode;
}) => {
	const router = useRouter();
	const insets = useSafeAreaInsets();

	return (
		<View flex={1} backgroundColor="black">
			<YStack
				flex={1}
				paddingTop={insets.top}
				paddingBottom={Math.max(insets.bottom, MIN_BOTTOM_PADDING)}
			>
				<StatusBar style="light" />
				<XStack
					height={CHROME_ICON_BUTTON_SIZE}
					paddingHorizontal={16}
					alignItems="center"
					justifyContent="space-between"
				>
					<ChromeIconButton
						accessibilityLabel="閉じる"
						onPress={() => router.back()}
					>
						<X color={CHROME_TEXT_COLOR} size={22} strokeWidth={2} />
					</ChromeIconButton>
					<SizableText
						fontSize={16}
						fontWeight="800"
						color={CHROME_TEXT_COLOR}
						accessibilityRole="header"
					>
						タイムラプス
					</SizableText>
					{/* 速度の切り替えが無いときも、見出しが右端に寄らないようにする */}
					{right ?? <View width={CHROME_ICON_BUTTON_SIZE} />}
				</XStack>
				{children}
			</YStack>
			{overlay}
		</View>
	);
};

const SpeedControl = ({
	speed,
	onChangeSpeed,
}: {
	speed: TimelapseSpeed;
	onChangeSpeed: (speed: TimelapseSpeed) => void;
}) => (
	<XStack
		height={CHROME_ICON_BUTTON_SIZE}
		padding={4}
		gap={2}
		borderRadius={CHROME_ICON_BUTTON_SIZE / 2}
		backgroundColor={CHROME_BUTTON_COLOR}
	>
		{SPEED_OPTIONS.map((option) => {
			const isSelected = option === speed;
			const color = isSelected ? CHROME_TEXT_COLOR : CHROME_HINT_COLOR;

			return (
				<XStack
					key={option}
					minWidth={44}
					height={SPEED_OPTION_HEIGHT}
					paddingHorizontal={10}
					gap={1}
					alignItems="center"
					justifyContent="center"
					borderRadius={SPEED_OPTION_HEIGHT / 2}
					backgroundColor={isSelected ? CHROME_ACCENT_COLOR : "transparent"}
					pressStyle={{ opacity: 0.7 }}
					hitSlop={{ top: 4, bottom: 4 }}
					accessible
					accessibilityRole="button"
					accessibilityLabel={`${option}倍の速さ`}
					accessibilityState={{ selected: isSelected }}
					onPress={() => onChangeSpeed(option)}
				>
					<NumberText fontSize={17} lineHeight={20} color={color}>
						{option}
					</NumberText>
					<SizableText
						fontSize={12}
						lineHeight={20}
						fontWeight="700"
						color={color}
					>
						倍
					</SizableText>
				</XStack>
			);
		})}
	</XStack>
);

/**
 * 再生する期間を選ぶボタン（#97）
 *
 * 全期間以外を選んでいるときは、絞り込んでいると分かるようアクセントの色にする
 */
const RangeButton = ({
	range,
	onPress,
}: {
	range: TimelapseRange;
	onPress: () => void;
}) => {
	const label = formatTimelapseRangeLabel(range);

	return (
		<XStack
			height={CHROME_ICON_BUTTON_SIZE}
			alignItems="center"
			pressStyle={{ opacity: 0.7 }}
			accessible
			accessibilityRole="button"
			accessibilityLabel={`再生する期間: ${label}`}
			onPress={onPress}
		>
			<XStack
				height={RANGE_BUTTON_HEIGHT}
				paddingLeft={12}
				paddingRight={10}
				gap={6}
				alignItems="center"
				borderRadius={RANGE_BUTTON_HEIGHT / 2}
				backgroundColor={
					range.kind === "all" ? CHROME_BUTTON_COLOR : CHROME_ACCENT_COLOR
				}
			>
				<Calendar color={CHROME_TEXT_COLOR} size={16} strokeWidth={2} />
				<RangeLabel range={range} />
				<ChevronDown color={CHROME_TEXT_COLOR} size={16} strokeWidth={2.4} />
			</XStack>
		</XStack>
	);
};

/** 期間の名前。数字は数値の書体、日本語は日本語の書体で出す */
const RangeLabel = ({ range }: { range: TimelapseRange }) => {
	if (range.kind === "year") {
		return (
			<XStack alignItems="baseline">
				<NumberText fontSize={15} color={CHROME_TEXT_COLOR}>
					{range.year}
				</NumberText>
				<SizableText fontSize={13} fontWeight="700" color={CHROME_TEXT_COLOR}>
					年
				</SizableText>
			</XStack>
		);
	}

	const label = formatTimelapseRangeLabel(range);

	return range.kind === "custom" ? (
		<NumberText fontSize={15} color={CHROME_TEXT_COLOR}>
			{label}
		</NumberText>
	) : (
		<SizableText fontSize={13} fontWeight="700" color={CHROME_TEXT_COLOR}>
			{label}
		</SizableText>
	);
};

/** サムネイルの上に出す、対象の枚数 */
const PlayableCount = ({ count, total }: { count: number; total: number }) => (
	<XStack alignItems="baseline">
		<NumberText fontSize={15} color={CHROME_TEXT_COLOR}>
			{count}
		</NumberText>
		<NumberText weight="600" fontSize={15} color={CHROME_HINT_COLOR}>
			{` / ${total}`}
		</NumberText>
		<SizableText fontSize={12} fontWeight="600" color={CHROME_HINT_COLOR}>
			枚を再生
		</SizableText>
	</XStack>
);

/**
 * 対象が足りず再生できないときの案内
 *
 * 期間で絞り込んでいるときは、写真を戻すほかに期間を広げる手もあるので、
 * 期間を選び直すボタンを添える（#97）
 *
 * @param onChangeRange 期間を選び直すとき。全期間なら広げようがないので渡さない
 */
const NotPlayableNotice = ({
	onChangeRange,
}: {
	onChangeRange?: () => void;
}) => (
	<XStack
		marginHorizontal={16}
		marginBottom={6}
		paddingVertical={10}
		paddingLeft={12}
		paddingRight={onChangeRange ? 10 : 12}
		gap={10}
		alignItems="center"
		borderRadius={14}
		backgroundColor={CHROME_BUTTON_COLOR}
		accessibilityLiveRegion="polite"
	>
		<Info color={CHROME_TEXT_COLOR} size={20} strokeWidth={2} />
		<YStack flex={1} gap={1}>
			<SizableText
				fontSize={14}
				lineHeight={20}
				fontWeight="800"
				color={CHROME_TEXT_COLOR}
			>
				{TIMELAPSE_PLAYABLE_COUNT}枚以上選んでください
			</SizableText>
			<SizableText fontSize={12} lineHeight={17} color={CHROME_HINT_COLOR}>
				{onChangeRange
					? "写真を戻すか、\n期間を広げてください"
					: "下の写真をタップすると、再生に戻せます"}
			</SizableText>
		</YStack>
		{onChangeRange && (
			<XStack
				height={CHROME_ICON_BUTTON_SIZE}
				paddingHorizontal={14}
				alignItems="center"
				borderRadius={CHROME_ICON_BUTTON_SIZE / 2}
				backgroundColor={CHROME_TEXT_COLOR}
				pressStyle={{ opacity: 0.7 }}
				accessible
				accessibilityRole="button"
				accessibilityLabel="期間を変更"
				onPress={onChangeRange}
			>
				<SizableText fontSize={13} fontWeight="800" color="#000000">
					期間を変更
				</SizableText>
			</XStack>
		)}
	</XStack>
);

const PLAY_BUTTON_LABEL = {
	playing: "一時停止",
	paused: "再生",
	ended: "最初から再生",
} as const;

/** 再生・一時停止ボタン。最後まで見終えたら「最初から」に変わる */
const PlayButton = ({
	state,
	disabled,
	onPress,
}: {
	state: keyof typeof PLAY_BUTTON_LABEL;
	disabled: boolean;
	onPress: () => void;
}) => (
	<XStack
		height={PLAY_BUTTON_SIZE}
		borderRadius={PLAY_BUTTON_SIZE / 2}
		backgroundColor={CHROME_TEXT_COLOR}
		alignItems="center"
		justifyContent="center"
		opacity={disabled ? 0.32 : 1}
		pressStyle={{ opacity: disabled ? 0.32 : 0.7 }}
		{...(state === "ended"
			? { paddingLeft: 16, paddingRight: 18, gap: 6 }
			: { width: PLAY_BUTTON_SIZE })}
		accessible
		accessibilityRole="button"
		accessibilityLabel={PLAY_BUTTON_LABEL[state]}
		accessibilityState={{ disabled }}
		onPress={disabled ? undefined : onPress}
	>
		{state === "playing" && (
			<Pause
				color={PLAY_BUTTON_ICON_COLOR}
				fill={PLAY_BUTTON_ICON_COLOR}
				size={24}
				strokeWidth={0}
			/>
		)}
		{state === "paused" && (
			// 三角は重心が左に寄るので、丸の中で真ん中に見えるようにずらす
			<View marginLeft={3}>
				<Play
					color={PLAY_BUTTON_ICON_COLOR}
					fill={PLAY_BUTTON_ICON_COLOR}
					size={24}
					strokeWidth={1.5}
				/>
			</View>
		)}
		{state === "ended" && (
			<>
				<RotateCcw color={PLAY_BUTTON_ICON_COLOR} size={22} strokeWidth={2.4} />
				<SizableText
					fontSize={15}
					fontWeight="800"
					color={PLAY_BUTTON_ICON_COLOR}
				>
					最初から
				</SizableText>
			</>
		)}
	</XStack>
);
