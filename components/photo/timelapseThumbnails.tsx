import { LinearGradient } from "@tamagui/linear-gradient";
import { format } from "date-fns";
import { Check } from "lucide-react-native";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Image } from "react-native";
import { View, YStack } from "tamagui";
import {
	CHROME_ACCENT_COLOR,
	CHROME_TEXT_COLOR,
} from "@/components/photo/chrome";
import { PHOTO_PLACEHOLDER_COLOR } from "@/components/photo/timelapseStage";
import { NumberText } from "@/components/ui";
import type { BodyPhoto } from "@/services/bodyPhotoService";
import { getBodyPhotoUri } from "@/services/bodyPhotoService";
import {
	buildTimelapseThumbnailItems,
	type TimelapseThumbnailItem,
} from "@/services/timelapse";

const THUMBNAIL_WIDTH = 48;
const THUMBNAIL_HEIGHT = 64;
const THUMBNAIL_RADIUS = 10;
const THUMBNAIL_GAP = 8;
const LIST_PADDING_HORIZONTAL = 20;
/** 出している写真を囲む枠。サムネとの間に、枠の太さと同じだけ地の黒をのぞかせる */
const RING_WIDTH = 2;
const RING_OFFSET = RING_WIDTH * 2;

/** 年の区切り（#97）。縦線の下に年を出す */
const YEAR_DIVIDER_WIDTH = 30;
const YEAR_DIVIDER_LINE_WIDTH = 2;

/** 再生の対象かどうかを示す丸 */
const BADGE_SIZE = 16;

/** 横に続きがあることを示すフェード */
const FADE_WIDTH = 28;
const FADE_COLORS: string[] = ["rgba(0,0,0,0)", "#000000"];

export type TimelapseThumbnailsProps = {
	/** 外した写真も含む、撮影時刻の古い順の写真。期間で絞り込んであれば、期間に入る写真だけ */
	photos: BodyPhoto[];
	currentId: string;
	isPlaying: boolean;
	/** 出している写真へ動かすときに、滑らかに動かすかどうか */
	isScrollAnimated: boolean;
	onToggle: (photo: BodyPhoto) => void;
};

/**
 * タップで再生の対象から外す・戻すためのサムネイル（#37）
 *
 * 日付は月日だけなので、先頭と年が変わるところに年の区切りを挟む（#97）
 */
export const TimelapseThumbnails = ({
	photos,
	currentId,
	isPlaying,
	isScrollAnimated,
	onToggle,
}: TimelapseThumbnailsProps) => {
	const listRef = useRef<FlatList<TimelapseThumbnailItem>>(null);
	const [isScrolled, setIsScrolled] = useState(false);

	/**
	 * 出している写真を追いかけるかどうか
	 *
	 * 再生中に外したい写真を探して動かしている最中に、次の写真へ切り替わるたび
	 * 引き戻すと探せない。触ったら追いかけるのをやめ、再生し直したら戻す
	 */
	const isFollowingRef = useRef(true);

	useEffect(() => {
		if (isPlaying) {
			isFollowingRef.current = true;
		}
	}, [isPlaying]);

	const items = useMemo(() => buildTimelapseThumbnailItems(photos), [photos]);

	/** 並びの各項目の左端の位置。年の区切りは写真より幅が狭いので、順に足して求める */
	const offsets = useMemo(
		() =>
			items.reduce<number[]>(
				(result, item, index) => {
					result.push(
						(result[index] ?? 0) + getItemWidth(item) + THUMBNAIL_GAP,
					);
					return result;
				},
				[LIST_PADDING_HORIZONTAL],
			),
		[items],
	);

	const currentIndex = items.findIndex(
		(item) => item.type === "photo" && item.photo.id === currentId,
	);

	useEffect(() => {
		if (currentIndex !== -1 && isFollowingRef.current) {
			listRef.current?.scrollToIndex({
				index: currentIndex,
				viewPosition: 0.5,
				animated: isScrollAnimated,
			});
		}
	}, [currentIndex, isScrollAnimated]);

	const renderItem = useCallback(
		({ item }: { item: TimelapseThumbnailItem }) =>
			item.type === "year" ? (
				<YearDivider year={item.year} />
			) : (
				<Thumbnail
					photo={item.photo}
					isCurrent={item.photo.id === currentId}
					onToggle={onToggle}
				/>
			),
		[currentId, onToggle],
	);

	return (
		<View>
			<FlatList
				ref={listRef}
				horizontal
				data={items}
				keyExtractor={(item) => item.key}
				renderItem={renderItem}
				getItemLayout={(data, index) => ({
					length: data?.[index] ? getItemWidth(data[index]) + THUMBNAIL_GAP : 0,
					offset: offsets[index] ?? 0,
					index,
				})}
				showsHorizontalScrollIndicator={false}
				onScrollBeginDrag={() => {
					isFollowingRef.current = false;
				}}
				onScroll={(event) =>
					setIsScrolled(event.nativeEvent.contentOffset.x > 0)
				}
				scrollEventThrottle={16}
				contentContainerStyle={{
					gap: THUMBNAIL_GAP,
					paddingHorizontal: LIST_PADDING_HORIZONTAL,
					// 枠がはみ出すので、その分だけ上に余白を取る
					paddingTop: RING_OFFSET,
					paddingBottom: 2,
				}}
			/>
			{isScrolled && <EdgeFade side="left" />}
			<EdgeFade side="right" />
		</View>
	);
};

const getItemWidth = (item: TimelapseThumbnailItem) =>
	item.type === "year" ? YEAR_DIVIDER_WIDTH : THUMBNAIL_WIDTH;

/** 年の区切り。読み上げでは各写真の日付に年が入っているので、飛ばす */
const YearDivider = ({ year }: { year: number }) => (
	<YStack
		width={YEAR_DIVIDER_WIDTH}
		gap={6}
		alignItems="center"
		accessibilityElementsHidden
		importantForAccessibility="no-hide-descendants"
	>
		<View
			width={YEAR_DIVIDER_LINE_WIDTH}
			height={THUMBNAIL_HEIGHT}
			borderRadius={YEAR_DIVIDER_LINE_WIDTH / 2}
			backgroundColor="rgba(255,255,255,0.5)"
		/>
		<NumberText fontSize={13} lineHeight={14} color={CHROME_TEXT_COLOR}>
			{year}
		</NumberText>
	</YStack>
);

const EdgeFade = ({ side }: { side: "left" | "right" }) => (
	<LinearGradient
		colors={FADE_COLORS}
		start={{ x: side === "left" ? 1 : 0, y: 0 }}
		end={{ x: side === "left" ? 0 : 1, y: 0 }}
		position="absolute"
		top={0}
		bottom={0}
		{...(side === "left" ? { left: 0 } : { right: 0 })}
		width={FADE_WIDTH}
		pointerEvents="none"
	/>
);

const Thumbnail = memo(
	({
		photo,
		isCurrent,
		onToggle,
	}: {
		photo: BodyPhoto;
		isCurrent: boolean;
		onToggle: (photo: BodyPhoto) => void;
	}) => {
		const takenAt = new Date(photo.takenAt);
		const isIncluded = !photo.isExcludedFromTimelapse;

		return (
			<YStack
				width={THUMBNAIL_WIDTH}
				gap={6}
				alignItems="center"
				// Tamagui は tabIndex が 0 のときしか accessible を補わないので自分で付ける
				accessible
				accessibilityRole="button"
				accessibilityLabel={`${format(takenAt, "yyyy年M月d日")}の写真を再生${isIncluded ? "から外す" : "に戻す"}`}
				accessibilityState={{ selected: isIncluded }}
				pressStyle={{ opacity: 0.85 }}
				onPress={() => onToggle(photo)}
			>
				<View width={THUMBNAIL_WIDTH} height={THUMBNAIL_HEIGHT}>
					<View
						width={THUMBNAIL_WIDTH}
						height={THUMBNAIL_HEIGHT}
						borderRadius={THUMBNAIL_RADIUS}
						overflow="hidden"
						backgroundColor={PHOTO_PLACEHOLDER_COLOR}
						opacity={isIncluded ? 1 : 0.35}
					>
						<Image
							source={{ uri: getBodyPhotoUri(photo) }}
							style={{ width: THUMBNAIL_WIDTH, height: THUMBNAIL_HEIGHT }}
							resizeMode="cover"
						/>
					</View>
					{isCurrent && (
						<View
							pointerEvents="none"
							position="absolute"
							top={-RING_OFFSET}
							left={-RING_OFFSET}
							right={-RING_OFFSET}
							bottom={-RING_OFFSET}
							borderWidth={RING_WIDTH}
							borderColor={CHROME_TEXT_COLOR}
							borderRadius={THUMBNAIL_RADIUS + RING_OFFSET}
						/>
					)}
					<View
						position="absolute"
						right={3}
						top={3}
						width={BADGE_SIZE}
						height={BADGE_SIZE}
						borderRadius={BADGE_SIZE / 2}
						borderWidth={1.5}
						borderColor={
							isIncluded ? CHROME_TEXT_COLOR : "rgba(255,255,255,0.9)"
						}
						backgroundColor={
							isIncluded ? CHROME_ACCENT_COLOR : "rgba(0,0,0,0.35)"
						}
						alignItems="center"
						justifyContent="center"
					>
						{isIncluded && (
							<Check color={CHROME_TEXT_COLOR} size={9} strokeWidth={4} />
						)}
					</View>
				</View>
				<NumberText
					weight={isCurrent ? "700" : "600"}
					fontSize={13}
					lineHeight={14}
					color={
						isCurrent
							? CHROME_TEXT_COLOR
							: isIncluded
								? "rgba(255,255,255,0.7)"
								: "rgba(255,255,255,0.4)"
					}
					textDecorationLine={isIncluded ? "none" : "line-through"}
				>
					{format(takenAt, "M/d")}
				</NumberText>
			</YStack>
		);
	},
);
