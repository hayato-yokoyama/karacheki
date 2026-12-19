import type { BodyPhoto } from "@/services/bodyPhotoService";
import {
	advanceTimelapse,
	buildTimelapseThumbnailItems,
	getPlayablePhotos,
	getSeekIndex,
	getTimelapseDiffWeight,
	getTimelapseElapsedLabel,
	playTimelapse,
	resolveTimelapsePhoto,
} from "@/services/timelapse";
import type { PhotoWeight } from "@/services/weightService";

const photo = (
	id: string,
	date: string,
	isExcludedFromTimelapse?: boolean,
): BodyPhoto => ({
	id,
	fileName: `${id}.jpg`,
	takenAt: new Date(`${date}T09:00:00+09:00`).toISOString(),
	createdAt: new Date("2026-09-21T00:00:00+09:00").toISOString(),
	isExcludedFromTimelapse,
});

const march = photo("march", "2026-03-01");
const april = photo("april", "2026-04-26");
const june = photo("june", "2026-06-28");
const september = photo("september", "2026-09-21");
const excluded = (target: BodyPhoto): BodyPhoto => ({
	...target,
	isExcludedFromTimelapse: true,
});

describe("getPlayablePhotos", () => {
	test("外した写真だけを除き、項目の無い写真は対象に入れる", () => {
		const photos = [
			march,
			excluded(april),
			{ ...june, isExcludedFromTimelapse: false },
		];

		expect(getPlayablePhotos(photos).map(({ id }) => id)).toEqual([
			"march",
			"june",
		]);
	});
});

describe("resolveTimelapsePhoto", () => {
	const resolve = (photos: BodyPhoto[], id: string) =>
		resolveTimelapsePhoto(photos, id)?.id;

	test("外していなければ、出していた写真のまま", () => {
		expect(resolve([march, april, june], "april")).toBe("april");
	});

	test("外したら、外していない次の写真に移る", () => {
		expect(
			resolve([march, excluded(april), excluded(june), september], "april"),
		).toBe("september");
	});

	test("次が無ければ、直前の写真に移る", () => {
		expect(
			resolve([march, april, excluded(june), excluded(september)], "september"),
		).toBe("april");
	});

	test("全部外されていれば、出していた写真のまま", () => {
		expect(resolve([excluded(march), excluded(april)], "april")).toBe("april");
	});

	test("出していた写真が一覧から消えたら、対象の最初の写真に戻る", () => {
		expect(resolve([excluded(march), april, june], "deleted")).toBe("april");
	});
});

describe("再生", () => {
	const playable = [march, april, june];

	test("次の写真へ進み、最後の写真で止まる", () => {
		expect(advanceTimelapse(playable, "march")).toEqual({
			photoId: "april",
			isPlaying: true,
		});
		expect(advanceTimelapse(playable, "june")).toEqual({
			photoId: "june",
			isPlaying: false,
		});
	});

	test("途中からは続きを、最後からは最初の写真に戻って再生する", () => {
		expect(playTimelapse(playable, "april")).toEqual({
			photoId: "april",
			isPlaying: true,
		});
		expect(playTimelapse(playable, "june")).toEqual({
			photoId: "march",
			isPlaying: true,
		});
	});
});

describe("getSeekIndex", () => {
	test.each([
		[0, 0],
		[49, 0],
		[50, 1],
		[199, 3],
		[200, 3],
		[-30, 0],
		[500, 3],
	])("幅 200 に 4 枚のとき、%d の位置は %d 番目", (x, expected) => {
		expect(getSeekIndex({ x, width: 200, count: 4 })).toBe(expected);
	});

	test("幅が決まる前は先頭にする", () => {
		expect(getSeekIndex({ x: 10, width: 0, count: 4 })).toBe(0);
	});
});

describe("最初の写真からの変化", () => {
	const weights: Record<string, PhotoWeight> = {
		march: { weight: 72.4, offsetDays: 0 },
		april: { weight: 71, offsetDays: 0 },
		september: { weight: 66.5, offsetDays: 1 },
	};
	const weightOf = (target: BodyPhoto) => weights[target.id] ?? null;

	test("外していない一番古い写真を基準にする", () => {
		const photos = [march, april, september];

		expect(getTimelapseElapsedLabel(photos, september)).toBe("6ヶ月後");
		expect(getTimelapseDiffWeight(photos, september, weightOf)).toBeCloseTo(
			-5.9,
		);

		const withoutMarch = getPlayablePhotos([excluded(march), april, september]);

		expect(getTimelapseElapsedLabel(withoutMarch, september)).toBe("4ヶ月後");
		expect(
			getTimelapseDiffWeight(withoutMarch, september, weightOf),
		).toBeCloseTo(-4.5);
	});

	test("基準の写真そのものには「最初の写真」と出し、差は出さない", () => {
		expect(getTimelapseElapsedLabel([march, april], march)).toBe("最初の写真");
		expect(getTimelapseDiffWeight([march, april], march, weightOf)).toBeNull();
	});

	test("その写真か基準の写真に体重が無ければ、差は出さない", () => {
		expect(getTimelapseDiffWeight([march, june], june, weightOf)).toBeNull();
		expect(
			getTimelapseDiffWeight([june, september], september, weightOf),
		).toBeNull();
	});

	test("全部外されていれば基準が無いので、どちらも出さない", () => {
		expect(getTimelapseElapsedLabel([], march)).toBeNull();
		expect(getTimelapseDiffWeight([], march, weightOf)).toBeNull();
	});
});

describe("buildTimelapseThumbnailItems", () => {
	const items = (photos: BodyPhoto[]) =>
		buildTimelapseThumbnailItems(photos).map((item) =>
			item.type === "year" ? item.year : item.photo.id,
		);

	test("先頭と、年が変わるところに年の区切りを挟む", () => {
		expect(
			items([
				photo("dec22", "2024-12-22"),
				photo("dec29", "2024-12-29"),
				photo("jan5", "2025-01-05"),
				photo("feb2", "2025-02-02"),
				photo("jan4", "2026-01-04"),
			]),
		).toEqual([2024, "dec22", "dec29", 2025, "jan5", "feb2", 2026, "jan4"]);
	});

	test("1年の中だけなら、先頭にだけ挟む", () => {
		expect(items([march, april, june])).toEqual([
			2026,
			"march",
			"april",
			"june",
		]);
	});

	test("写真が無ければ何も出さない", () => {
		expect(items([])).toEqual([]);
	});
});
