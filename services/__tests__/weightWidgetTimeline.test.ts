import type { WeightSample } from "@/services/weightService";
import {
	buildWeightWidgetTimeline,
	isSameWeightWidgetTimeline,
	WIDGET_DAYS_AHEAD,
} from "@/services/weightWidgetTimeline";

jest.mock("@kingstinct/react-native-healthkit", () => ({}));

const sample = (iso: string, quantity: number) =>
	({ startDate: new Date(iso), quantity }) as WeightSample;

const NOW = new Date("2026-12-27T07:10:00");

const build = (weights: readonly WeightSample[], now = NOW) =>
	buildWeightWidgetTimeline(weights, now, "karacheki://home");

describe("buildWeightWidgetTimeline", () => {
	it("今の表示に週平均・先週比・タップ先を入れる", () => {
		const [current] = build([
			sample("2026-12-20T07:00:00", 71),
			sample("2026-12-26T07:00:00", 70),
			sample("2026-12-27T07:00:00", 70.5),
		]);

		expect(current.date).toEqual(NOW);
		expect(current.props).toMatchObject({
			averageLabel: "70.25",
			diffLabel: "−0.75",
			diffDirection: "down",
			homeUrl: "karacheki://home",
		});
	});

	it.each([
		[70.42, "+0.42", "up"],
		[70, "±0.00", "flat"],
		[70.001, "±0.00", "flat"],
	])("先週 70kg・今週 %dkg の先週比は %s", (current, label, direction) => {
		const [{ props }] = build([
			sample("2026-12-20T07:00:00", 70),
			sample("2026-12-27T07:00:00", current),
		]);

		expect(props.diffLabel).toBe(label);
		expect(props.diffDirection).toBe(direction);
	});

	it("直近7日の測定の有無を、右端を今日にして並べる", () => {
		const [{ props }] = build([
			// 7日より前と、今日より後は数えない
			sample("2026-12-20T23:59:00", 70),
			sample("2026-12-21T00:00:00", 70),
			// 同じ日に何度測っても1日
			sample("2026-12-25T07:00:00", 70),
			sample("2026-12-25T22:00:00", 70),
			sample("2026-12-27T07:00:00", 70),
		]);

		expect(props.measuredDays).toBe("1000101");
	});

	it("日付が変わる時刻ごとに、直近7日を1日ずらした値を用意する", () => {
		const timeline = build([
			sample("2026-12-21T07:00:00", 72),
			sample("2026-12-27T07:00:00", 70),
		]);

		expect(timeline).toHaveLength(WIDGET_DAYS_AHEAD + 1);
		expect(timeline[0].props.averageLabel).toBe("71.00");
		expect(timeline[0].props.measuredDays).toBe("1000001");
		expect(timeline[1].date).toEqual(new Date("2026-12-28T00:00:00"));
		expect(timeline[1].props.averageLabel).toBe("70.00");
		expect(timeline[1].props.measuredDays).toBe("0000010");
		// 7日後には今日の測定も外れる
		expect(timeline[7].props).toMatchObject({
			averageLabel: "--.--",
			diffLabel: "",
			diffDirection: "",
			measuredDays: "0000000",
		});
	});

	it("直近8週は、測定のない週を抜いて位置を残す", () => {
		const [current] = build([
			// 8週より前は入れない
			sample("2026-11-01T07:00:00", 80),
			sample("2026-11-02T07:00:00", 74),
			sample("2026-12-10T07:00:00", 72),
			sample("2026-12-27T07:00:00", 70),
		]);

		expect(current.props.points).toEqual([
			{ week: 0, average: 74 },
			{ week: 5, average: 72 },
			{ week: 7, average: 70 },
		]);
		expect(current.props.diffLabel).toBe("");
	});

	it("UserDefaults に保存できない null・undefined・無限大を含めない", () => {
		const json = JSON.stringify(build([]), (_, v) =>
			v === undefined || (typeof v === "number" && !Number.isFinite(v))
				? null
				: v,
		);

		expect(json).not.toContain("null");
	});
});

describe("isSameWeightWidgetTimeline", () => {
	const weights = [sample("2026-12-27T07:00:00", 70)];

	it("渡した時刻と項目の順番だけの違いは同じとみなす", () => {
		const later = build(weights, new Date("2026-12-27T21:00:00"));
		// UserDefaults から読み戻すと、項目の順番は保たれない
		const restored = later.map(({ date, props }) => ({
			props: Object.fromEntries(
				Object.entries(props).reverse(),
			) as typeof props,
			date,
		}));

		expect(isSameWeightWidgetTimeline(restored, build(weights, NOW))).toBe(
			true,
		);
	});

	it("体重か日付が変われば違うとみなす", () => {
		const current = build(weights);

		expect(
			isSameWeightWidgetTimeline(
				current,
				build([...weights, sample("2026-12-27T07:05:00", 71)]),
			),
		).toBe(false);
		// 先の日付ぶんを足すため、日付が変わったら渡し直す
		expect(
			isSameWeightWidgetTimeline(
				current,
				build(weights, new Date("2026-12-28T07:00:00")),
			),
		).toBe(false);
		expect(isSameWeightWidgetTimeline([], current)).toBe(false);
	});
});
