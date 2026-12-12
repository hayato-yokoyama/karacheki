import {
	differenceInCalendarDays,
	intervalToDuration,
	startOfDay,
} from "date-fns";

/** 年月で表さず日数のままにする間隔の上限 */
const DAYS_SHOWN_AS_DAYS = 30;

/**
 * 2枚の写真の間隔を表示用の文言にする
 *
 * 短期は日数、長期は年月で表す。1年半離れた2枚を「523日後」と言われても
 * どれくらいの期間なのか実感と結びつかないため
 */
export const formatElapsedLabel = (before: Date, after: Date) => {
	// 表示しているのは日付だけなので、時刻を落としてから間隔を求める。
	// 時刻を含めたまま数えると、同じ日付の組み合わせでもEXIFの時刻次第で
	// 「1ヶ月後」と「31日後」に割れる
	const start = startOfDay(before);
	const end = startOfDay(after);
	const days = differenceInCalendarDays(end, start);

	if (days === 0) {
		return "同じ日";
	}

	if (days < DAYS_SHOWN_AS_DAYS) {
		return `${days}日後`;
	}

	const { years = 0, months = 0 } = intervalToDuration({ start, end });

	// 30日を超えていても1ヶ月に満たないこと（1/1→1/31 など）があるため日数に戻す
	if (years === 0 && months === 0) {
		return `${days}日後`;
	}

	if (years === 0) {
		return `${months}ヶ月後`;
	}

	return months === 0 ? `${years}年後` : `${years}年${months}ヶ月後`;
};
