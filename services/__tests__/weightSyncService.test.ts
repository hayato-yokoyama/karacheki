const mockHealth = {
	AuthorizationRequestStatus: { unknown: 0, shouldRequest: 1, unnecessary: 2 },
	UpdateFrequency: { immediate: 1 },
	isHealthDataAvailable: jest.fn(() => true),
	getRequestStatusForAuthorization: jest.fn(),
	configureBackgroundTypes: jest.fn(async () => true),
	subscribeToChanges: jest.fn(),
	queryQuantitySamples: jest.fn(),
	requestAuthorization: jest.fn(),
};
const mockUpdateTimeline = jest.fn();
const mockGetTimeline = jest.fn();
const mockReschedule = jest.fn();

jest.mock("@kingstinct/react-native-healthkit", () => mockHealth);
jest.mock("@/widgets/weightWidget", () => ({
	weightWidget: {
		updateTimeline: mockUpdateTimeline,
		getTimeline: mockGetTimeline,
	},
}));

jest.mock("@/services/notificationService", () => ({
	rescheduleWeightNotifications: mockReschedule,
}));

const load = () =>
	require("@/services/weightSyncService") as typeof import("@/services/weightSyncService");

beforeEach(() => {
	jest.resetModules();
	jest.clearAllMocks();
	jest.useFakeTimers();
	mockHealth.getRequestStatusForAuthorization.mockResolvedValue(2);
	mockHealth.queryQuantitySamples.mockReset();
	mockGetTimeline.mockReset().mockResolvedValue([]);
	mockUpdateTimeline.mockReset();
	mockReschedule.mockReset().mockResolvedValue(undefined);
});

afterEach(() => jest.useRealTimers());

describe("体重の監視", () => {
	it("読み込んだだけで、登録してから購読する", async () => {
		await load().startWeightSync();

		expect(mockHealth.configureBackgroundTypes).toHaveBeenCalledTimes(1);
		expect(mockHealth.subscribeToChanges).toHaveBeenCalledTimes(1);
		expect(
			mockHealth.configureBackgroundTypes.mock.invocationCallOrder[0],
		).toBeLessThan(mockHealth.subscribeToChanges.mock.invocationCallOrder[0]);
	});

	it("許可前は監視も許可の要求もせず、許可後の呼び出しで始める", async () => {
		mockHealth.getRequestStatusForAuthorization.mockResolvedValue(1);
		const service = load();
		await service.startWeightSync();
		expect(mockHealth.subscribeToChanges).not.toHaveBeenCalled();
		expect(mockHealth.requestAuthorization).not.toHaveBeenCalled();

		mockHealth.getRequestStatusForAuthorization.mockResolvedValue(2);
		await service.startWeightSync();
		expect(mockHealth.subscribeToChanges).toHaveBeenCalledTimes(1);
	});
});

describe("ウィジェットの更新", () => {
	it("ヘルスケアから通知が来たら読み直して渡す", async () => {
		mockHealth.queryQuantitySamples.mockResolvedValue([
			{ startDate: new Date(), quantity: 70 },
		]);
		await load().startWeightSync();
		mockHealth.subscribeToChanges.mock.calls[0][1]({});
		await jest.runAllTimersAsync();

		expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
	});

	it("裏では、前と同じ表示なら描き直しを頼まない。開いたときは必ず渡す", async () => {
		mockHealth.queryQuantitySamples.mockResolvedValue([
			{ startDate: new Date(), quantity: 70 },
		]);
		const service = load();
		service.syncWeights("observer");
		await jest.runAllTimersAsync();
		mockGetTimeline.mockResolvedValue(mockUpdateTimeline.mock.lastCall?.[0]);

		service.syncWeights("observer");
		await jest.runAllTimersAsync();
		expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);

		service.syncWeights("foreground");
		await jest.runAllTimersAsync();
		expect(mockUpdateTimeline).toHaveBeenCalledTimes(2);
	});

	it("前の表示を読めなければ、渡し直す", async () => {
		mockHealth.queryQuantitySamples.mockResolvedValue([
			{ startDate: new Date(), quantity: 70 },
		]);
		mockGetTimeline.mockRejectedValue(new Error("broken"));
		load().syncWeights("observer");
		await jest.runAllTimersAsync();

		expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
	});

	it("ロック中などで読めなければ間を空けてやり直す", async () => {
		mockHealth.queryQuantitySamples
			.mockRejectedValueOnce(new Error("Protected health data is inaccessible"))
			.mockResolvedValue([{ startDate: new Date(), quantity: 70 }]);
		load().syncWeights("observer");
		await jest.runAllTimersAsync();

		expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
		expect(mockHealth.queryQuantitySamples).toHaveBeenCalledTimes(2);
	});

	it("最後まで読めない・0件のときは、前の表示を残す", async () => {
		const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
		mockHealth.queryQuantitySamples.mockRejectedValue(new Error("locked"));
		const service = load();
		service.syncWeights("observer");
		await jest.runAllTimersAsync();
		expect(mockHealth.queryQuantitySamples).toHaveBeenCalledTimes(3);
		expect(warn).toHaveBeenCalledTimes(1);

		mockHealth.queryQuantitySamples.mockResolvedValue([]);
		service.syncWeights("observer");
		await jest.runAllTimersAsync();
		expect(mockHealth.queryQuantitySamples).toHaveBeenCalledTimes(4);
		expect(mockUpdateTimeline).not.toHaveBeenCalled();
		warn.mockRestore();
	});
});

describe("通知の組み直し", () => {
	const weights = [{ startDate: new Date(), quantity: 70 }];

	it.each(["observer", "foreground"] as const)(
		"%s で読めた体重を渡す",
		async (trigger) => {
			mockHealth.queryQuantitySamples.mockResolvedValue(weights);
			load().syncWeights(trigger);
			await jest.runAllTimersAsync();

			expect(mockReschedule).toHaveBeenCalledTimes(1);
			expect(mockReschedule).toHaveBeenCalledWith(weights);
		},
	);

	it("ウィジェットの描き直しを省いても、通知は組み直す", async () => {
		mockHealth.queryQuantitySamples.mockResolvedValue(weights);
		const service = load();
		service.syncWeights("observer");
		await jest.runAllTimersAsync();
		mockGetTimeline.mockResolvedValue(mockUpdateTimeline.mock.lastCall?.[0]);
		service.syncWeights("observer");
		await jest.runAllTimersAsync();

		expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
		expect(mockReschedule).toHaveBeenCalledTimes(2);
	});

	it("片方が失敗しても、もう片方と次の同期は動く", async () => {
		const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
		mockHealth.queryQuantitySamples.mockResolvedValue(weights);
		mockUpdateTimeline.mockImplementationOnce(() => {
			throw new Error("widget");
		});
		const service = load();
		service.syncWeights("foreground");
		await jest.runAllTimersAsync();
		expect(mockReschedule).toHaveBeenCalledTimes(1);

		mockReschedule.mockRejectedValueOnce(new Error("notification"));
		service.syncWeights("foreground");
		await jest.runAllTimersAsync();
		expect(mockUpdateTimeline).toHaveBeenCalledTimes(2);

		service.syncWeights("foreground");
		await jest.runAllTimersAsync();
		expect(mockUpdateTimeline).toHaveBeenCalledTimes(3);
		expect(mockReschedule).toHaveBeenCalledTimes(3);
		expect(warn).toHaveBeenCalledTimes(2);
		warn.mockRestore();
	});

	it("0件なら、裏では今の予約を残し、開いたときは組み直す", async () => {
		mockHealth.queryQuantitySamples.mockResolvedValue([]);
		const service = load();
		service.syncWeights("observer");
		await jest.runAllTimersAsync();
		expect(mockReschedule).not.toHaveBeenCalled();

		service.syncWeights("foreground");
		await jest.runAllTimersAsync();
		expect(mockReschedule).toHaveBeenCalledWith([]);
		expect(mockUpdateTimeline).not.toHaveBeenCalled();
	});

	it("前の組み直しが終わるまで、次の体重を読まない", async () => {
		mockHealth.queryQuantitySamples.mockResolvedValue(weights);
		let finish = () => {};
		mockReschedule.mockReturnValueOnce(
			new Promise<void>((resolve) => {
				finish = resolve;
			}),
		);
		const service = load();
		service.syncWeights("observer");
		service.syncWeights("observer");
		await jest.runAllTimersAsync();
		expect(mockHealth.queryQuantitySamples).toHaveBeenCalledTimes(1);

		finish();
		await jest.runAllTimersAsync();
		expect(mockHealth.queryQuantitySamples).toHaveBeenCalledTimes(2);
	});
});
