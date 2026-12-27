import { addDays, format, startOfDay } from "date-fns";
import { formatAverage, formatDiff } from "@/services/weightFormat";
import {
	formatWeekRangeLabel,
	getWeeklyAverages,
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
	/** 先週比。`-0.35`。どちらかの週に測定がなければ空文字 */
	diffLabel: string;
	/** 今週の期間。`12/21 – 12/27` */
	periodLabel: string;
	/** ウィジェットに値を渡した時刻。`12/27 7:10 更新` */
	updatedLabel: string;
	/** 週平均の折れ線。x は週の位置、y は期間内の最小値との差（kg） */
	points: { x: number; y: number }[];
};

export type WeightWidgetEntry = { date: Date; props: WeightWidgetProps };

/** ある時点でウィジェットに出す値を求める */
const buildProps = (
	weights: readonly WeightSample[],
	at: Date,
	updatedAt: Date,
): WeightWidgetProps => {
	const weeks = getWeeklyAverages(weights, at);
	const currentWeek = weeks[weeks.length - 1];
	const prevWeek = weeks[weeks.length - 2];

	// 測定がない週は点を打たないが、x は詰めずに間隔を残す
	const measured = weeks.flatMap(({ average }, x) =>
		average === null ? [] : [{ x, average }],
	);
	// Swift Charts の縦軸は 0 を含むことがあり、70kg 台の増減が平らに潰れる。
	// 軸は出さないので、最小値との差に直してから渡す
	const min = Math.min(...measured.map(({ average }) => average));

	return {
		averageLabel: formatAverage(currentWeek.average),
		diffLabel:
			currentWeek.average !== null && prevWeek.average !== null
				? formatDiff(currentWeek.average - prevWeek.average, 2)
				: "",
		periodLabel: formatWeekRangeLabel(currentWeek),
		updatedLabel: `${format(updatedAt, "M/d H:mm")} 更新`,
		points: measured.map(({ x, average }) => ({ x, y: average - min })),
	};
};

/** 今の表示と、日付が変わるごとの表示をまとめて作る */
export const buildWeightWidgetTimeline = (
	weights: readonly WeightSample[],
	now: Date,
): WeightWidgetEntry[] => [
	{ date: now, props: buildProps(weights, now, now) },
	...Array.from({ length: WIDGET_DAYS_AHEAD }, (_, index) => {
		const date = startOfDay(addDays(now, index + 1));

		return { date, props: buildProps(weights, date, now) };
	}),
];
