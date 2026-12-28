/** 数値が無いときに出すプレースホルダ */
export const NO_VALUE = "--.--";

/** 週平均の表示。小数第2位まで出す */
export const formatAverage = (average: number | null) =>
	average === null ? NO_VALUE : average.toFixed(2);

export type DiffDirection = "up" | "down" | "flat";

/**
 * 増減の向き
 *
 * 表示する桁に丸めてから決める。丸める前の値で決めると、
 * `+0.00` や、`±0.00` なのに矢印が上を向く表示になる
 */
export const getDiffDirection = (
	diff: number,
	fractionDigits: number,
): DiffDirection => {
	const rounded = Number(diff.toFixed(fractionDigits));

	if (rounded === 0) {
		return "flat";
	}

	return rounded > 0 ? "up" : "down";
};

/** 増減の表示。増えていれば + 、変わらなければ ± を付ける */
export const formatDiff = (diff: number, fractionDigits: number) => {
	const sign = { up: "+", down: "-", flat: "±" }[
		getDiffDirection(diff, fractionDigits)
	];

	return `${sign}${Math.abs(diff).toFixed(fractionDigits)}`;
};
