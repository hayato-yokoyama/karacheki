import type { BodyPhoto } from "@/services/bodyPhotoService";
import { formatElapsedLabel } from "@/services/elapsedLabel";
import type { PhotoWeight } from "@/services/weightService";

/**
 * タイムラプスの速度ごとの長さ（#37）
 *
 * `holdMs` は1枚を出してから次へ切り替えるまで。クロスフェードはその中に含む
 */
export const TIMELAPSE_SPEEDS = {
	1: { holdMs: 500, fadeMs: 200 },
	2: { holdMs: 250, fadeMs: 100 },
} as const;

export type TimelapseSpeed = keyof typeof TIMELAPSE_SPEEDS;

/** 再生できる最小の枚数 */
export const TIMELAPSE_PLAYABLE_COUNT = 2;

/**
 * 再生の状態
 *
 * 「最後まで見終えた」は持たない。止まっていて最後の写真が出ていればそう分かる
 */
export type TimelapsePlayback = {
	/** 出している写真。外されていることもあるので `resolveTimelapsePhoto` を通して使う */
	photoId: string;
	isPlaying: boolean;
};

/** 外していない写真だけを、渡された並び順のまま返す */
export const getPlayablePhotos = (photos: readonly BodyPhoto[]) =>
	photos.filter((photo) => !photo.isExcludedFromTimelapse);

/**
 * 実際に出す写真を決める
 *
 * 出していた写真が外されていれば次の写真、次が無ければ前の写真に移る。
 * 全部外されているときは移る先が無いので、出していた写真のままにする
 *
 * @param photos 外した写真も含む、撮影時刻の古い順の写真
 */
export const resolveTimelapsePhoto = (
	photos: readonly BodyPhoto[],
	photoId: string,
): BodyPhoto | undefined => {
	const index = photos.findIndex((photo) => photo.id === photoId);

	// 開いている間に実体ファイルが失われると、一覧から消えることがある
	if (index === -1) {
		return getPlayablePhotos(photos).at(0) ?? photos.at(0);
	}

	return (
		getPlayablePhotos(photos.slice(index)).at(0) ??
		getPlayablePhotos(photos.slice(0, index)).at(-1) ??
		photos[index]
	);
};

/** 次の写真へ進める。最後の写真なら、そこで止まる */
export const advanceTimelapse = (
	playable: readonly BodyPhoto[],
	photoId: string,
): TimelapsePlayback => {
	const index = playable.findIndex((photo) => photo.id === photoId);
	const next = index === -1 ? undefined : playable.at(index + 1);

	return next
		? { photoId: next.id, isPlaying: true }
		: { photoId, isPlaying: false };
};

/** 再生を始める。最後の写真で止まっていたら最初から見直す */
export const playTimelapse = (
	playable: readonly BodyPhoto[],
	photoId: string,
): TimelapsePlayback => ({
	photoId:
		playable.length > 0 && playable.at(-1)?.id === photoId
			? playable[0].id
			: photoId,
	isPlaying: true,
});

/** シークバーの触れた位置が、何枚目（0 始まり）にあたるかを求める */
export const getSeekIndex = ({
	x,
	width,
	count,
}: {
	x: number;
	width: number;
	count: number;
}) => {
	// レイアウト確定前は幅が 0 になるため、その場合は先頭にする
	if (width <= 0) {
		return 0;
	}

	return Math.min(Math.max(Math.floor((x / width) * count), 0), count - 1);
};

/**
 * 最初の写真からの経過期間
 *
 * 基準は外していない写真のうち一番古いもの。全部外されていれば基準が無いので null
 */
export const getTimelapseElapsedLabel = (
	playable: readonly BodyPhoto[],
	photo: BodyPhoto,
) => {
	const base = playable.at(0);

	if (!base) {
		return null;
	}

	return photo.id === base.id
		? "最初の写真"
		: formatElapsedLabel(new Date(base.takenAt), new Date(photo.takenAt));
};

/**
 * 最初の写真との体重差
 *
 * 最初の写真そのものには差が無い。どちらかに体重が無ければ求められない。どちらも null
 */
export const getTimelapseDiffWeight = (
	playable: readonly BodyPhoto[],
	photo: BodyPhoto,
	weightOf: (photo: BodyPhoto) => PhotoWeight | null | undefined,
) => {
	const base = playable.at(0);

	if (!base || base.id === photo.id) {
		return null;
	}

	const baseWeight = weightOf(base);
	const photoWeight = weightOf(photo);

	return baseWeight && photoWeight
		? photoWeight.weight - baseWeight.weight
		: null;
};

/** サムネイルの並びの1つ。写真か、年の区切り */
export type TimelapseThumbnailItem =
	| { type: "year"; key: string; year: number }
	| { type: "photo"; key: string; photo: BodyPhoto };

/**
 * サムネイルの並びを作る（#97）
 *
 * 日付は月日だけなので、先頭と年が変わるところに年の区切りを挟んで、何年の写真か分かるようにする
 *
 * @param photos 撮影時刻の古い順の写真
 */
export const buildTimelapseThumbnailItems = (
	photos: readonly BodyPhoto[],
): TimelapseThumbnailItem[] =>
	photos.flatMap((photo, index) => {
		const year = new Date(photo.takenAt).getFullYear();
		const previous = photos.at(index - 1);
		const isNewYear =
			index === 0 ||
			(previous !== undefined &&
				new Date(previous.takenAt).getFullYear() !== year);
		const item: TimelapseThumbnailItem = {
			type: "photo",
			key: photo.id,
			photo,
		};

		return isNewYear
			? [{ type: "year", key: `year-${year}`, year }, item]
			: [item];
	});
