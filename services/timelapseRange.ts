import {
	endOfDay,
	endOfYear,
	format,
	isSameYear,
	startOfDay,
	startOfYear,
	subMonths,
	subYears,
} from "date-fns";
import type { BodyPhoto } from "@/services/bodyPhotoService";
import {
	getPlayablePhotos,
	TIMELAPSE_PLAYABLE_COUNT,
} from "@/services/timelapse";

/**
 * タイムラプスで再生する期間（#97）
 *
 * 1枚ずつの除外とは別に持つ。期間の外の写真を除外にすると、自分で外した写真と
 * 区別できず、全期間に戻せなくなる。開くたびに全期間へ戻すので、保存しない
 *
 * - custom: 日付だけを見る。開始日・終了日のどちらも、その日を含む。片方だけでもよい
 */
export type TimelapseRange =
	| { kind: "all" }
	| { kind: "last3Months" }
	| { kind: "lastYear" }
	| { kind: "year"; year: number }
	| { kind: "custom"; start: Date | null; end: Date | null };

export const ALL_TIMELAPSE_RANGE: TimelapseRange = { kind: "all" };

/** 撮影日時で比べるための、期間の両端。null はその側に区切りが無い */
export type TimelapseRangeInterval = {
	start: Date | null;
	end: Date | null;
};

/**
 * 期間を撮影日時の範囲に直す
 *
 * @param now 「直近」の基準。開いている間に日付をまたいでも数が変わらないよう、開いたときの時刻を渡す
 */
export const getTimelapseRangeInterval = (
	range: TimelapseRange,
	now: Date,
): TimelapseRangeInterval => {
	switch (range.kind) {
		case "all":
			return { start: null, end: null };
		case "last3Months":
			return { start: startOfDay(subMonths(now, 3)), end: null };
		case "lastYear":
			return { start: startOfDay(subYears(now, 1)), end: null };
		case "year": {
			const date = new Date(range.year, 0, 1);

			return { start: startOfYear(date), end: endOfYear(date) };
		}
		case "custom":
			return {
				start: range.start && startOfDay(range.start),
				end: range.end && endOfDay(range.end),
			};
	}
};

/** 期間に入る写真を、渡された並び順のまま返す。外した写真も含む */
export const filterPhotosInRange = (
	photos: readonly BodyPhoto[],
	range: TimelapseRange,
	now: Date,
) => {
	const { start, end } = getTimelapseRangeInterval(range, now);

	if (!start && !end) {
		return [...photos];
	}

	return photos.filter((photo) => {
		const takenAt = new Date(photo.takenAt).getTime();

		return (
			(!start || takenAt >= start.getTime()) &&
			(!end || takenAt <= end.getTime())
		);
	});
};

/** 期間に入っていて、外していない写真の枚数。期間を選ぶシートに出す */
export const countPlayableInRange = (
	photos: readonly BodyPhoto[],
	range: TimelapseRange,
	now: Date,
) => getPlayablePhotos(filterPhotosInRange(photos, range, now)).length;

/**
 * その期間を選べるかどうか
 *
 * 再生できる枚数に満たない期間は、選ぶ前に押せなくしておく。
 * 全期間だけは、外した写真を戻す先として常に選べる
 */
export const canChooseTimelapseRange = (
	photos: readonly BodyPhoto[],
	range: TimelapseRange,
	now: Date,
) =>
	range.kind === "all" ||
	countPlayableInRange(photos, range, now) >= TIMELAPSE_PLAYABLE_COUNT;

/** 写真を撮った年。新しい年から並べる */
export const getTimelapseYears = (photos: readonly BodyPhoto[]) =>
	[
		...new Set(photos.map((photo) => new Date(photo.takenAt).getFullYear())),
	].sort((a, b) => b - a);

/** 開始日も終了日も無い期間指定は、全期間と同じ */
export const normalizeTimelapseRange = (
	range: TimelapseRange,
): TimelapseRange =>
	range.kind === "custom" && !range.start && !range.end
		? ALL_TIMELAPSE_RANGE
		: range;

/** 同じ期間かどうか。期間指定は中身を問わず同じとみなす（シートの選択肢として比べる） */
export const isSameTimelapseRangeKind = (
	a: TimelapseRange,
	b: TimelapseRange,
) =>
	a.kind === b.kind &&
	(a.kind !== "year" || b.kind !== "year" || a.year === b.year);

const formatDate = (date: Date) => format(date, "yyyy/M/d");

/**
 * 期間指定の範囲の書き方
 *
 * - 両方: 2026/11/1〜11/30。終了日が同じ年なら、年を省く
 * - 開始日だけ: 2025/6/1〜（`withWords` なら 2025/6/1 以降）
 * - 終了日だけ: 〜2025/6/1（`withWords` なら 2025/6/1 まで）
 * - どちらも無い: null
 *
 * @param withWords 文の中で使うときに、片側だけの期間を言葉で表す
 */
export const formatCustomTimelapseRange = (
	{ start, end }: { start: Date | null; end: Date | null },
	{ withWords = false }: { withWords?: boolean } = {},
) => {
	if (start && end) {
		return `${formatDate(start)}〜${format(end, isSameYear(start, end) ? "M/d" : "yyyy/M/d")}`;
	}

	if (start) {
		return withWords ? `${formatDate(start)} 以降` : `${formatDate(start)}〜`;
	}

	if (end) {
		return withWords ? `${formatDate(end)} まで` : `〜${formatDate(end)}`;
	}

	return null;
};

/** 期間のボタンに出す名前 */
export const formatTimelapseRangeLabel = (range: TimelapseRange) => {
	switch (range.kind) {
		case "all":
			return "全期間";
		case "last3Months":
			return "直近3か月";
		case "lastYear":
			return "直近1年";
		case "year":
			return `${range.year}年`;
		case "custom":
			return formatCustomTimelapseRange(range) ?? "全期間";
	}
};
