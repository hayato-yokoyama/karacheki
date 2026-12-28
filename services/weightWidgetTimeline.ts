import { addDays, differenceInCalendarDays, startOfDay } from "date-fns";
import {
	formatAverage,
	formatDiff,
	getDiffDirection,
} from "@/services/weightFormat";
import {
	getWeeklyAverages,
	type WeekRange,
	type WeightSample,
} from "@/services/weightService";

/**
 * 先の日付の表示を何日ぶん渡しておくか
 *
 * 週平均は「今日までの 7 日間」なので、測らなくても日付が変わると値が変わる。
 * 新しい体重が入れば、その時点で先の日付ぶんも作り直す
 */
export const WIDGET_DAYS_AHEAD = 7;

/**
 * ウィジェットに渡す値
 *
 * iOS 側で UserDefaults に保存される。UserDefaults は null を入れると落ちるので、
 * 値が無いときは null ではなく空文字・空配列にする
 */
export type WeightWidgetProps = {
	/** 今週の平均。`70.12` */
	averageLabel: string;
	/** 先週比。`−0.35`。どちらかの週に測定がなければ空文字 */
	diffLabel: string;
	/** 先週比の向き。先週比が無ければ空文字 */
	diffDirection: "up" | "down" | "flat" | "";
	/** 直近 7 日の測定の有無。古い順で右端が今日。測った日は 1（`1101111`） */
	measuredDays: string;
	/** 週平均のある週だけを古い順に並べたもの。week は 0 が 7 週前、7 が今週 */
	points: { week: number; average: number }[];
	/** タップで開く URL */
	homeUrl: string;
};

export type WeightWidgetEntry = { date: Date; props: WeightWidgetProps };

/** 期間の 7 日それぞれに測定があるか */
const getMeasuredDays = (
	weights: readonly WeightSample[],
	{ startMs, endMs }: WeekRange,
) => {
	const days = Array.from({ length: 7 }, () => "0");

	for (const { startDate } of weights) {
		if (startDate.getTime() >= startMs && startDate.getTime() <= endMs) {
			days[differenceInCalendarDays(startDate, startMs)] = "1";
		}
	}

	return days.join("");
};

/** ある時点でウィジェットに出す値を求める */
const buildProps = (
	weights: readonly WeightSample[],
	at: Date,
	homeUrl: string,
): WeightWidgetProps => {
	const weeks = getWeeklyAverages(weights, at);
	const currentWeek = weeks[weeks.length - 1];
	const prevWeek = weeks[weeks.length - 2];
	const diff =
		currentWeek.average !== null && prevWeek.average !== null
			? currentWeek.average - prevWeek.average
			: null;

	return {
		averageLabel: formatAverage(currentWeek.average),
		// 数字と幅のそろうマイナス記号にする
		diffLabel: diff === null ? "" : formatDiff(diff, 2).replace("-", "−"),
		diffDirection: diff === null ? "" : getDiffDirection(diff, 2),
		measuredDays: getMeasuredDays(weights, currentWeek),
		points: weeks.flatMap(({ average }, week) =>
			average === null ? [] : [{ week, average }],
		),
		homeUrl,
	};
};

/** 今の表示と、日付が変わるごとの表示をまとめて作る */
export const buildWeightWidgetTimeline = (
	weights: readonly WeightSample[],
	now: Date,
	homeUrl: string,
): WeightWidgetEntry[] => [
	{ date: now, props: buildProps(weights, now, homeUrl) },
	...Array.from({ length: WIDGET_DAYS_AHEAD }, (_, index) => {
		const date = startOfDay(addDays(now, index + 1));

		return { date, props: buildProps(weights, date, homeUrl) };
	}),
];

/**
 * 比べるときに見る項目
 *
 * JSON.stringify に渡すと、この順に並べ替えてくれる。
 * UserDefaults から読み戻すと項目の順番が変わるため、そのままでは比べられない
 */
const COMPARED_KEYS = [
	"day",
	"props",
	"averageLabel",
	"diffLabel",
	"diffDirection",
	"measuredDays",
	"points",
	"week",
	"average",
	"homeUrl",
];

const toComparable = (timeline: readonly WeightWidgetEntry[]) =>
	JSON.stringify(
		// 先頭の日時は渡した時刻なので、日付までにそろえて比べる
		timeline.map(({ date, props }) => ({
			day: startOfDay(date).getTime(),
			props,
		})),
		COMPARED_KEYS,
	);

/** 表示の中身が同じか。渡した時刻の違いは無視する */
export const isSameWeightWidgetTimeline = (
	a: readonly WeightWidgetEntry[],
	b: readonly WeightWidgetEntry[],
) => toComparable(a) === toComparable(b);
