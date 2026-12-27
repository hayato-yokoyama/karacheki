import type { WeightSample } from "@/services/weightService";
import {
	buildWeightWidgetTimeline,
	WIDGET_DAYS_AHEAD,
} from "@/services/weightWidgetTimeline";

jest.mock("@kingstinct/react-native-healthkit", () => ({}));

const sample = (iso: string, quantity: number) =>
	({ startDate: new Date(iso), quantity }) as WeightSample;

const NOW = new Date("2026-12-27T07:10:00");

describe("buildWeightWidgetTimeline", () => {
	it("今の表示に週平均・先週比・期間・更新時刻を入れる", () => {
		const [current] = buildWeightWidgetTimeline(
			[
				sample("2026-12-20T07:00:00", 71),
				sample("2026-12-26T07:00:00", 70),
				sample("2026-12-27T07:00:00", 70.5),
			],
			NOW,
		);

		expect(current.date).toEqual(NOW);
		expect(current.props).toMatchObject({
			averageLabel: "70.25",
			diffLabel: "-0.75",
			periodLabel: "12/21 – 12/27",
			updatedLabel: "12/27 7:10 更新",
		});
	});

	it("日付が変わる時刻ごとに、7日間から外れた測定を除いた値を用意する", () => {
		const timeline = buildWeightWidgetTimeline(
			[sample("2026-12-21T07:00:00", 72), sample("2026-12-27T07:00:00", 70)],
			NOW,
		);

		expect(timeline).toHaveLength(WIDGET_DAYS_AHEAD + 1);
		expect(timeline[0].props.averageLabel).toBe("71.00");
		expect(timeline[1].date).toEqual(new Date("2026-12-28T00:00:00"));
		expect(timeline[1].props.averageLabel).toBe("70.00");
		// 値を渡した時刻は先の日付の表示でも変えない
		expect(timeline[1].props.updatedLabel).toBe("12/27 7:10 更新");
		// 7日後には今日の測定も外れる
		expect(timeline[7].props.averageLabel).toBe("--.--");
	});

	it("測定のない週は点を打たず、横の間隔は残す", () => {
		const [current] = buildWeightWidgetTimeline(
			[sample("2026-12-10T07:00:00", 72), sample("2026-12-27T07:00:00", 70)],
			NOW,
		);

		expect(current.props.points).toEqual([
			{ x: 5, y: 2 },
			{ x: 7, y: 0 },
		]);
		expect(current.props.diffLabel).toBe("");
	});

	it("UserDefaults に保存できない null・undefined・無限大を含めない", () => {
		const json = JSON.stringify(buildWeightWidgetTimeline([], NOW), (_, v) =>
			v === undefined || (typeof v === "number" && !Number.isFinite(v))
				? null
				: v,
		);

		expect(json).not.toContain("null");
	});
});
