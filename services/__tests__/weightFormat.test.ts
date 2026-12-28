import {
	formatAverage,
	formatDiff,
	getDiffDirection,
} from "@/services/weightFormat";

describe("formatAverage", () => {
	it("小数第2位まで出し、測定が無ければ --.-- にする", () => {
		expect(formatAverage(70.125)).toBe("70.13");
		expect(formatAverage(102.35)).toBe("102.35");
		expect(formatAverage(null)).toBe("--.--");
	});
});

describe("増減の表示", () => {
	it.each([
		[0.42, "+0.42", "up"],
		[-0.35, "-0.35", "down"],
		[0, "±0.00", "flat"],
		// 丸めて 0 になる増減は、増えていても減っていても「変わらない」にする
		[0.004, "±0.00", "flat"],
		[-0.004, "±0.00", "flat"],
	])("%d は %s（%s）", (diff, label, direction) => {
		expect(formatDiff(diff, 2)).toBe(label);
		expect(getDiffDirection(diff, 2)).toBe(direction);
	});
});
