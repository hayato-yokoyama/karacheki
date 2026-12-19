import type { BodyPhoto } from "@/services/bodyPhotoService";
import {
	canChooseTimelapseRange,
	countPlayableInRange,
	filterPhotosInRange,
	formatCustomTimelapseRange,
	formatTimelapseRangeLabel,
	getTimelapseRangeInterval,
	getTimelapseYears,
	isSameTimelapseRangeKind,
	normalizeTimelapseRange,
	type TimelapseRange,
} from "@/services/timelapseRange";

/** テストは Asia/Tokyo で動く（jest.globalSetup.js） */
const at = (dateTime: string) => new Date(`${dateTime}+09:00`);

const photo = (
	id: string,
	dateTime: string,
	isExcludedFromTimelapse?: boolean,
): BodyPhoto => ({
	id,
	fileName: `${id}.jpg`,
	takenAt: at(dateTime).toISOString(),
	createdAt: at("2026-12-14T00:00:00").toISOString(),
	isExcludedFromTimelapse,
});

const NOW = at("2026-12-14T15:00:00");

const interval = (range: TimelapseRange, now = NOW) => {
	const { start, end } = getTimelapseRangeInterval(range, now);

	return {
		start: start?.toISOString() ?? null,
		end: end?.toISOString() ?? null,
	};
};

const iso = (dateTime: string) => at(dateTime).toISOString();

describe("getTimelapseRangeInterval", () => {
	test("全期間は両端とも区切らない", () => {
		expect(interval({ kind: "all" })).toEqual({ start: null, end: null });
	});

	test("直近3か月は、3か月前の同じ日の始まりから", () => {
		expect(interval({ kind: "last3Months" })).toEqual({
			start: iso("2026-09-14T00:00:00"),
			end: null,
		});
	});

	test("3か月前に同じ日が無ければ、その月の末日から", () => {
		expect(
			interval({ kind: "last3Months" }, at("2026-05-31T09:00:00")),
		).toEqual({ start: iso("2026-02-28T00:00:00"), end: null });
	});

	test("直近1年は、1年前の同じ日の始まりから", () => {
		expect(interval({ kind: "lastYear" })).toEqual({
			start: iso("2025-12-14T00:00:00"),
			end: null,
		});
	});

	test("年ごとは、1月1日の始まりから12月31日の終わりまで", () => {
		expect(interval({ kind: "year", year: 2025 })).toEqual({
			start: iso("2025-01-01T00:00:00"),
			end: iso("2025-12-31T23:59:59.999"),
		});
	});

	test("期間指定は、開始日の始まりから終了日の終わりまで", () => {
		expect(
			interval({
				kind: "custom",
				start: at("2026-11-01T18:30:00"),
				end: at("2026-11-30T08:00:00"),
			}),
		).toEqual({
			start: iso("2026-11-01T00:00:00"),
			end: iso("2026-11-30T23:59:59.999"),
		});
	});

	test("期間指定は、開始日だけ・終了日だけでもよい", () => {
		expect(
			interval({ kind: "custom", start: at("2025-06-01T12:00:00"), end: null }),
		).toEqual({ start: iso("2025-06-01T00:00:00"), end: null });
		expect(
			interval({ kind: "custom", start: null, end: at("2025-06-01T12:00:00") }),
		).toEqual({ start: null, end: iso("2025-06-01T23:59:59.999") });
	});
});

describe("filterPhotosInRange", () => {
	const photos = [
		photo("2024-last", "2024-12-31T23:30:00"),
		photo("2025-first", "2025-01-01T00:10:00"),
		photo("2025-june", "2025-06-01T21:00:00"),
		photo("2025-last", "2025-12-31T23:50:00"),
		photo("2026-sep13", "2026-09-13T22:00:00"),
		photo("2026-sep14", "2026-09-14T07:00:00", true),
		photo("2026-dec", "2026-12-14T08:00:00"),
	];
	const ids = (range: TimelapseRange) =>
		filterPhotosInRange(photos, range, NOW).map(({ id }) => id);

	test("全期間はすべての写真", () => {
		expect(ids({ kind: "all" })).toEqual(photos.map(({ id }) => id));
	});

	test("年ごとは、年の変わり目の前後を分ける", () => {
		expect(ids({ kind: "year", year: 2025 })).toEqual([
			"2025-first",
			"2025-june",
			"2025-last",
		]);
	});

	test("直近3か月は、3か月前の同じ日の写真から入る", () => {
		expect(ids({ kind: "last3Months" })).toEqual(["2026-sep14", "2026-dec"]);
	});

	test("直近1年", () => {
		expect(ids({ kind: "lastYear" })).toEqual([
			"2025-last",
			"2026-sep13",
			"2026-sep14",
			"2026-dec",
		]);
	});

	test("開始日だけなら、その日以降のすべて。開始日の写真は時刻によらず入る", () => {
		expect(
			ids({ kind: "custom", start: at("2025-06-01T23:00:00"), end: null }),
		).toEqual([
			"2025-june",
			"2025-last",
			"2026-sep13",
			"2026-sep14",
			"2026-dec",
		]);
	});

	test("終了日だけなら、その日までのすべて。終了日の写真は時刻によらず入る", () => {
		expect(
			ids({ kind: "custom", start: null, end: at("2025-06-01T00:00:00") }),
		).toEqual(["2024-last", "2025-first", "2025-june"]);
	});

	test("開始日と終了日の両方を含む", () => {
		expect(
			ids({
				kind: "custom",
				start: at("2025-06-01T00:00:00"),
				end: at("2025-12-31T00:00:00"),
			}),
		).toEqual(["2025-june", "2025-last"]);
	});

	test("外した写真も期間に入れば残す。外したかどうかとは別に持つため", () => {
		expect(ids({ kind: "last3Months" })).toContain("2026-sep14");
	});

	test("再生する枚数は、期間に入っていて外していない写真だけを数える", () => {
		expect(countPlayableInRange(photos, { kind: "last3Months" }, NOW)).toBe(1);
		expect(countPlayableInRange(photos, { kind: "all" }, NOW)).toBe(6);
	});
});

describe("canChooseTimelapseRange", () => {
	const photos = [
		photo("2024", "2024-05-01T09:00:00"),
		photo("2025-a", "2025-05-01T09:00:00"),
		photo("2025-b", "2025-06-01T09:00:00", true),
		photo("2026-a", "2026-05-01T09:00:00"),
		photo("2026-b", "2026-06-01T09:00:00"),
	];

	test("再生できる写真が2枚以上ある期間は選べる", () => {
		expect(
			canChooseTimelapseRange(photos, { kind: "year", year: 2026 }, NOW),
		).toBe(true);
	});

	test("1枚以下の期間は選べない。外した写真は数えない", () => {
		expect(
			canChooseTimelapseRange(photos, { kind: "year", year: 2024 }, NOW),
		).toBe(false);
		expect(
			canChooseTimelapseRange(photos, { kind: "year", year: 2025 }, NOW),
		).toBe(false);
		expect(canChooseTimelapseRange(photos, { kind: "last3Months" }, NOW)).toBe(
			false,
		);
	});

	test("全期間は、枚数によらず選べる", () => {
		expect(
			canChooseTimelapseRange(
				[photo("only", "2026-05-01T09:00:00")],
				{ kind: "all" },
				NOW,
			),
		).toBe(true);
	});
});

describe("getTimelapseYears", () => {
	test("写真のある年を、新しい年から重複なく並べる", () => {
		expect(
			getTimelapseYears([
				photo("a", "2023-12-31T23:00:00"),
				photo("b", "2025-01-01T00:30:00"),
				photo("c", "2025-07-01T09:00:00"),
				photo("d", "2026-03-01T09:00:00"),
			]),
		).toEqual([2026, 2025, 2023]);
	});
});

describe("normalizeTimelapseRange", () => {
	test("開始日も終了日も無い期間指定は全期間にする", () => {
		expect(
			normalizeTimelapseRange({ kind: "custom", start: null, end: null }),
		).toEqual({ kind: "all" });
	});

	test("片方でもあれば、そのまま", () => {
		const range: TimelapseRange = {
			kind: "custom",
			start: at("2025-06-01T00:00:00"),
			end: null,
		};

		expect(normalizeTimelapseRange(range)).toBe(range);
	});
});

describe("isSameTimelapseRangeKind", () => {
	test("年ごとは年まで比べ、期間指定は日付を問わない", () => {
		expect(
			isSameTimelapseRangeKind(
				{ kind: "year", year: 2025 },
				{ kind: "year", year: 2025 },
			),
		).toBe(true);
		expect(
			isSameTimelapseRangeKind(
				{ kind: "year", year: 2025 },
				{ kind: "year", year: 2026 },
			),
		).toBe(false);
		expect(
			isSameTimelapseRangeKind(
				{ kind: "custom", start: at("2025-06-01T00:00:00"), end: null },
				{ kind: "custom", start: null, end: null },
			),
		).toBe(true);
		expect(
			isSameTimelapseRangeKind({ kind: "all" }, { kind: "lastYear" }),
		).toBe(false);
	});
});

describe("期間の書き方", () => {
	const start = at("2026-11-01T09:00:00");

	test.each<[TimelapseRange, string]>([
		[{ kind: "all" }, "全期間"],
		[{ kind: "last3Months" }, "直近3か月"],
		[{ kind: "lastYear" }, "直近1年"],
		[{ kind: "year", year: 2025 }, "2025年"],
		[
			{ kind: "custom", start, end: at("2026-11-30T09:00:00") },
			"2026/11/1〜11/30",
		],
		[
			{ kind: "custom", start, end: at("2027-01-10T09:00:00") },
			"2026/11/1〜2027/1/10",
		],
		[{ kind: "custom", start, end: null }, "2026/11/1〜"],
		[{ kind: "custom", start: null, end: start }, "〜2026/11/1"],
		[{ kind: "custom", start: null, end: null }, "全期間"],
	])("%o は「%s」", (range, expected) => {
		expect(formatTimelapseRangeLabel(range)).toBe(expected);
	});

	test("文の中では、片側だけの期間を言葉で表す", () => {
		expect(
			formatCustomTimelapseRange({ start, end: null }, { withWords: true }),
		).toBe("2026/11/1 以降");
		expect(
			formatCustomTimelapseRange(
				{ start: null, end: start },
				{ withWords: true },
			),
		).toBe("2026/11/1 まで");
		expect(
			formatCustomTimelapseRange(
				{ start: null, end: null },
				{ withWords: true },
			),
		).toBeNull();
	});
});
