import { LinearGradient } from "@tamagui/linear-gradient";
import { format } from "date-fns";
import { useState } from "react";
import { Image, type LayoutChangeEvent, StyleSheet } from "react-native";
import Animated from "react-native-reanimated";
import { SizableText, View, XStack, YStack } from "tamagui";
import { PhotoWeightValue } from "@/components/photo/photoWeight";
import { NumberText } from "@/components/ui";
import type { BodyPhoto } from "@/services/bodyPhotoService";
import { getBodyPhotoUri } from "@/services/bodyPhotoService";
import { formatDiffWeight } from "@/services/graphWindow";
import type { PhotoWeight } from "@/services/weightService";
import { radius } from "@/theme/designTokens";

/** 写真を出す枠の縦横比。トリミングの枠と同じ縦 3:4 */
const STAGE_ASPECT_RATIO = 3 / 4;
/** 画像が読み込まれるまでの下地。地が黒なのでテーマによらず暗い色にする */
export const PHOTO_PLACEHOLDER_COLOR = "#2A3444";

/** 日付と体重を読めるようにするため、写真の下端に敷く黒へのグラデーション */
const SCRIM_HEIGHT = 132;
const SCRIM_COLORS: string[] = ["rgba(0,0,0,0)", "rgba(0,0,0,0.66)"];

/** 経過期間のピル。写真の上なので、地はテーマによらず白の半透明 */
const ELAPSED_PILL_HEIGHT = 24;
const ELAPSED_PILL_COLOR = "rgba(255,255,255,0.22)";

/**
 * 先に読み込んでおく枚数
 *
 * 読み込みが切り替えに間に合わないと、クロスフェードせずに途中から写真が現れる
 */
const PRELOAD_COUNT = 2;

/**
 * 写真の重なりの中での役割
 *
 * - current: 出している写真。いちばん上
 * - previous: 直前に出していた写真。current が透けている間と読み込み中に下から見せる
 * - upcoming: これから出す写真。読み込むだけで見せない
 */
type LayerRole = "current" | "previous" | "upcoming";

const LAYER_Z_INDEX: Record<LayerRole, number> = {
	upcoming: 0,
	previous: 1,
	current: 2,
};

export type TimelapseStageProps = {
	photo: BodyPhoto;
	/** この後に出す写真。先頭の `PRELOAD_COUNT` 枚を先に読み込む */
	upcomingPhotos: readonly BodyPhoto[];
	isPlaying: boolean;
	/** クロスフェードの長さ。0 ならフェードなしで切り替える */
	fadeMs: number;
	/** 撮影日の体重。読み込み中や取得に失敗したときは undefined で、体重の欄ごと出さない */
	photoWeight: PhotoWeight | null | undefined;
	elapsedLabel: string | null;
	diffWeight: number | null;
};

/** タイムラプスの写真と、その上に重ねる撮影日・体重・最初の写真からの変化（#37） */
export const TimelapseStage = ({
	photo,
	upcomingPhotos,
	isPlaying,
	fadeMs,
	photoWeight,
	elapsedLabel,
	diffWeight,
}: TimelapseStageProps) => {
	/** 枠を置ける領域。端末ごとに上下の操作の高さが違うので測ってから決める */
	const [area, setArea] = useState({ width: 0, height: 0 });

	const handleLayout = (event: LayoutChangeEvent) => {
		const { width, height } = event.nativeEvent.layout;
		setArea({ width, height });
	};

	const width = Math.min(area.width, area.height * STAGE_ASPECT_RATIO);
	const height = width / STAGE_ASPECT_RATIO;

	const layers = usePhotoLayers({ photo, upcomingPhotos, isPlaying });
	// 下に見せる写真がないときに透かすと、下地が見えてしまう
	const hasPrevious = layers.some((layer) => layer.role === "previous");

	return (
		<View
			flex={1}
			marginHorizontal={16}
			marginVertical={12}
			alignItems="center"
			justifyContent="center"
			onLayout={handleLayout}
		>
			{width > 0 && (
				<View
					width={width}
					height={height}
					borderRadius={radius.card}
					overflow="hidden"
					backgroundColor={PHOTO_PLACEHOLDER_COLOR}
				>
					{/* 重なりの順番は写真の中だけに閉じて、上に載せる文字には影響させない */}
					<View
						position="absolute"
						top={0}
						right={0}
						bottom={0}
						left={0}
						zIndex={0}
					>
						{layers.map((layer) => (
							<PhotoLayer
								key={layer.photo.id}
								photo={layer.photo}
								role={layer.role}
								fadeMs={hasPrevious ? fadeMs : 0}
							/>
						))}
					</View>
					<LinearGradient
						colors={SCRIM_COLORS}
						position="absolute"
						left={0}
						right={0}
						bottom={0}
						height={SCRIM_HEIGHT}
						pointerEvents="none"
					/>
					<XStack
						position="absolute"
						left={16}
						right={14}
						bottom={14}
						alignItems="flex-end"
						justifyContent="space-between"
					>
						<YStack>
							<NumberText
								fontSize={17}
								lineHeight={20}
								color="$onHero"
								opacity={0.92}
							>
								{format(new Date(photo.takenAt), "yyyy/M/d")}
							</NumberText>
							{photoWeight !== undefined && (
								<PhotoWeightValue
									photoWeight={photoWeight}
									fontSize={40}
									lineHeight={42}
									unitFontSize={13}
								/>
							)}
						</YStack>
						<YStack gap={4} paddingBottom={4} alignItems="flex-end">
							{elapsedLabel !== null && (
								<View
									height={ELAPSED_PILL_HEIGHT}
									paddingHorizontal={10}
									borderRadius={ELAPSED_PILL_HEIGHT / 2}
									backgroundColor={ELAPSED_PILL_COLOR}
									justifyContent="center"
								>
									<SizableText
										fontSize={12}
										lineHeight={16}
										fontWeight="700"
										color="$onHero"
									>
										{elapsedLabel}
									</SizableText>
								</View>
							)}
							{diffWeight !== null && (
								<XStack gap={3} alignItems="baseline">
									<NumberText fontSize={24} lineHeight={26} color="$onHero">
										{formatDiffWeight(diffWeight)}
									</NumberText>
									<SizableText
										fontSize={12}
										fontWeight="600"
										color="$onHero"
										opacity={0.9}
									>
										kg
									</SizableText>
								</XStack>
							)}
						</YStack>
					</XStack>
				</View>
			)}
		</View>
	);
};

/** 重ねて置く写真と、それぞれの役割を決める */
const usePhotoLayers = ({
	photo,
	upcomingPhotos,
	isPlaying,
}: Pick<TimelapseStageProps, "photo" | "upcomingPhotos" | "isPlaying">) => {
	const [shown, setShown] = useState<{
		photo: BodyPhoto;
		isPlaying: boolean;
		previous: BodyPhoto | null;
	}>({ photo, isPlaying, previous: null });

	if (shown.photo.id !== photo.id) {
		setShown({ photo, isPlaying, previous: shown.photo });
	} else if (shown.isPlaying !== isPlaying) {
		// シークで1枚戻した後は、直前の写真がそのまま次の写真でもある。
		// previous のまま見せていると再生してもフェードしないので、始めるときに手放す
		setShown({
			photo,
			isPlaying,
			previous: isPlaying ? null : shown.previous,
		});
	}

	const layers: { photo: BodyPhoto; role: LayerRole }[] = [
		{ photo, role: "current" },
	];

	if (shown.previous && shown.previous.id !== photo.id) {
		layers.push({ photo: shown.previous, role: "previous" });
	}

	for (const upcoming of upcomingPhotos.slice(0, PRELOAD_COUNT)) {
		if (!layers.some((layer) => layer.photo.id === upcoming.id)) {
			layers.push({ photo: upcoming, role: "upcoming" });
		}
	}

	return layers;
};

const PhotoLayer = ({
	photo,
	role,
	fadeMs,
}: {
	photo: BodyPhoto;
	role: LayerRole;
	fadeMs: number;
}) => {
	return (
		<Animated.View
			style={[
				StyleSheet.absoluteFill,
				{ zIndex: LAYER_Z_INDEX[role], opacity: role === "upcoming" ? 0 : 1 },
				// useAnimatedStyle は使わない。動き終わった値を Reanimated だけが持つ間にアプリを離れると、
				// その値が失われ、戻ったときに写真が消える。止まった後の見た目は上の style だけで決まるようにする
				role === "current" &&
					fadeMs > 0 && {
						animationName: { from: { opacity: 0 } },
						animationDuration: fadeMs,
						animationTimingFunction: "ease-in-out",
					},
			]}
		>
			<Image
				source={{ uri: getBodyPhotoUri(photo) }}
				style={{ width: "100%", height: "100%" }}
				// 縦横比の違う写真でも表示の大きさを揃え、体の変化だけを追えるようにする
				resizeMode="cover"
			/>
		</Animated.View>
	);
};
