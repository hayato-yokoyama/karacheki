import { formatElapsedLabel } from "@/services/elapsedLabel";

const label = (before: string, after: string) =>
	formatElapsedLabel(new Date(`${before}+09:00`), new Date(`${after}+09:00`));

describe("formatElapsedLabel", () => {
	test.each([
		["2026-03-01T08:00:00", "2026-03-01T21:00:00", "同じ日"],
		["2026-03-01T21:00:00", "2026-03-02T08:00:00", "1日後"],
		["2026-03-01T09:00:00", "2026-03-30T09:00:00", "29日後"],
		["2026-01-01T09:00:00", "2026-01-31T09:00:00", "30日後"],
		["2026-03-01T21:00:00", "2026-04-01T08:00:00", "1ヶ月後"],
		["2025-03-01T09:00:00", "2026-03-01T09:00:00", "1年後"],
		["2025-03-01T09:00:00", "2026-09-21T09:00:00", "1年6ヶ月後"],
	])("%s から %s は「%s」", (before, after, expected) => {
		expect(label(before, after)).toBe(expected);
	});
});
