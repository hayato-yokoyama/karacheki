import { format } from "date-fns";
import {
	buildWeightNotifications,
	NOTIFICATION_DAYS,
	requestNotificationPermission,
	rescheduleWeightNotifications,
} from "@/services/notificationService";
import type { WeightSample } from "@/services/weightService";
import { buildWeightWidgetTimeline } from "@/services/weightWidgetTimeline";

jest.mock("@kingstinct/react-native-healthkit", () => ({}));
jest.mock("expo-notifications", () => ({
	SchedulableTriggerInputTypes: { DATE: "date" },
	getPermissionsAsync: jest.fn(),
	requestPermissionsAsync: jest.fn(),
	scheduleNotificationAsync: jest.fn(),
	getAllScheduledNotificationsAsync: jest.fn(),
	cancelScheduledNotificationAsync: jest.fn(),
}));

const mockNotifications = jest.requireMock("expo-notifications") as Record<
	| "getPermissionsAsync"
	| "requestPermissionsAsync"
	| "scheduleNotificationAsync"
	| "getAllScheduledNotificationsAsync"
	| "cancelScheduledNotificationAsync",
	jest.Mock
>;

const sample = (iso: string, quantity: number) =>
	({ startDate: new Date(iso), quantity }) as WeightSample;

const REMINDER = "体重を測定しましょう！";

const WEIGHTS = [
	sample("2026-12-22T07:00:00", 71),
	sample("2026-12-26T07:00:00", 70.4),
	sample("2026-12-29T07:00:00", 70),
	sample("2027-01-01T07:00:00", 69.8),
];

describe("buildWeightNotifications", () => {
	it.each([
		["8時より前は今日から", "2027-01-01T07:59:59", "2027-01-01"],
		["8時ちょうどは明日から", "2027-01-01T08:00:00", "2027-01-02"],
		["8時より後は明日から", "2027-01-01T08:00:01", "2027-01-02"],
	])("%s、毎朝8時に1件ずつ作る", (_, now, first) => {
		const notifications = buildWeightNotifications(WEIGHTS, new Date(now));

		expect(notifications).toHaveLength(NOTIFICATION_DAYS);
		expect(notifications[0].identifier).toBe(`weight-${first}`);
		expect(new Set(notifications.map((n) => n.identifier)).size).toBe(
			NOTIFICATION_DAYS,
		);
		for (const { identifier, date } of notifications) {
			expect(format(date, "HH:mm:ss.SSS")).toBe("08:00:00.000");
			expect(identifier).toBe(`weight-${format(date, "yyyy-MM-dd")}`);
		}
	});

	it("日ごとの平均と差を入れ、7日間測定がない日からは測定を促す", () => {
		const bodies = buildWeightNotifications(
			[sample("2026-12-28T07:00:00", 71), sample("2027-01-01T07:00:00", 70)],
			new Date("2027-01-01T09:00:00"),
		).map(({ body }) => body);

		expect(bodies.slice(0, 7)).toEqual([
			"70.50kg", // 1/2
			"70.50kg", // 1/3
			"70.00kg (-1.00kg)", // 1/4。12/28 が前の7日間に移る
			"70.00kg (-1.00kg)",
			"70.00kg (-1.00kg)",
			"70.00kg (-1.00kg)", // 1/7
			REMINDER, // 1/8
		]);
		expect(bodies.slice(6).every((body) => body === REMINDER)).toBe(true);
	});

	it("表示する桁で変わらなければ ±0.00 にする", () => {
		const [{ body }] = buildWeightNotifications(
			[
				sample("2026-12-25T07:00:00", 70),
				sample("2027-01-01T07:00:00", 69.999),
			],
			new Date("2027-01-01T07:30:00"),
		);

		expect(body).toBe("70.00kg (±0.00kg)");
	});

	it("同じ日のウィジェットと数字が一致する", () => {
		const now = new Date("2027-01-01T07:30:00");
		const notifications = buildWeightNotifications(WEIGHTS, now);
		const timeline = buildWeightWidgetTimeline(WEIGHTS, now, "");

		timeline.forEach(({ date, props }, index) => {
			const { identifier, body } = notifications[index];
			expect(identifier).toBe(`weight-${format(date, "yyyy-MM-dd")}`);
			if (props.measuredDays === "0000000") {
				expect(body).toBe(REMINDER);
				return;
			}
			const diff = props.diffLabel.replace("−", "-");
			expect(body).toBe(
				`${props.averageLabel}kg${diff === "" ? "" : ` (${diff}kg)`}`,
			);
		});
	});

	it("測定が1件もなければ、すべて測定を促す", () => {
		const notifications = buildWeightNotifications([], new Date());

		expect(notifications.every(({ body }) => body === REMINDER)).toBe(true);
	});
});

describe("rescheduleWeightNotifications", () => {
	/** 端末に残っている予約。値は本文 */
	let pending: Map<string, string>;

	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: new Date("2027-01-01T09:00:00") });
		pending = new Map([["old-daily-uuid", "72.00kg"]]);
		mockNotifications.getPermissionsAsync.mockResolvedValue({
			status: "granted",
		});
		mockNotifications.scheduleNotificationAsync.mockImplementation(
			async ({ identifier, content }) => {
				pending.set(identifier, content.body);
			},
		);
		mockNotifications.getAllScheduledNotificationsAsync.mockImplementation(
			async () => [...pending.keys()].map((identifier) => ({ identifier })),
		);
		mockNotifications.cancelScheduledNotificationAsync.mockImplementation(
			async (identifier) => {
				pending.delete(identifier);
			},
		);
	});

	afterEach(() => jest.useRealTimers());

	it("日時を指定して登録し、旧版の予約はそのあとで消す", async () => {
		await rescheduleWeightNotifications(WEIGHTS);

		expect(mockNotifications.scheduleNotificationAsync).toHaveBeenCalledWith(
			expect.objectContaining({
				identifier: "weight-2027-01-02",
				trigger: { type: "date", date: new Date("2027-01-02T08:00:00") },
			}),
		);
		expect(pending.size).toBe(NOTIFICATION_DAYS);
		expect(pending.has("old-daily-uuid")).toBe(false);
		expect(
			mockNotifications.cancelScheduledNotificationAsync.mock
				.invocationCallOrder[0],
		).toBeGreaterThan(
			mockNotifications.scheduleNotificationAsync.mock.invocationCallOrder.at(
				-1,
			) as number,
		);
	});

	it("体重が増えたら、同じ日の予約を上書きする", async () => {
		await rescheduleWeightNotifications([sample("2027-01-01T07:00:00", 70)]);
		expect(pending.get("weight-2027-01-02")).toBe("70.00kg");

		await rescheduleWeightNotifications([
			sample("2027-01-01T07:00:00", 70),
			sample("2027-01-01T08:30:00", 69),
		]);
		expect(pending.get("weight-2027-01-02")).toBe("69.50kg");
		expect(pending.size).toBe(NOTIFICATION_DAYS);
	});

	it("途中で登録に失敗したら、前の予約を消さない", async () => {
		mockNotifications.scheduleNotificationAsync.mockRejectedValueOnce(
			new Error("failed"),
		);

		await expect(rescheduleWeightNotifications(WEIGHTS)).rejects.toThrow();
		expect(pending.has("old-daily-uuid")).toBe(true);
	});

	it.each(["denied", "undetermined"])(
		"許可が %s なら、ダイアログを出さず予約にも触らない",
		async (status) => {
			mockNotifications.getPermissionsAsync.mockResolvedValue({ status });
			await rescheduleWeightNotifications(WEIGHTS);

			expect(mockNotifications.requestPermissionsAsync).not.toHaveBeenCalled();
			expect(
				mockNotifications.scheduleNotificationAsync,
			).not.toHaveBeenCalled();
			expect([...pending.keys()]).toEqual(["old-daily-uuid"]);
		},
	);
});

it.each([
	["granted", true],
	["denied", false],
])("許可を求めた結果が %s なら %s を返す", async (status, expected) => {
	mockNotifications.requestPermissionsAsync.mockResolvedValue({ status });

	expect(await requestNotificationPermission()).toBe(expected);
});
