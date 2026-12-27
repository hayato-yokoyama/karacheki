/** 数値が無いときに出すプレースホルダ */
export const NO_VALUE = "--.--";

/** 週平均の表示。小数第2位まで出す */
export const formatAverage = (average: number | null) =>
	average === null ? NO_VALUE : average.toFixed(2);

/** 増減の表示。増えていれば + 、変わらなければ ± を付ける */
export const formatDiff = (diff: number, fractionDigits: number) => {
	const value = diff.toFixed(fractionDigits);

	if (diff > 0) {
		return `+${value}`;
	}

	// -0.00 のような表示を避けるため、丸めた結果が 0 なら ± にする
	return Number(value) === 0
		? `±${Math.abs(diff).toFixed(fractionDigits)}`
		: value;
};
