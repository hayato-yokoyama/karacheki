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

jest.mock("@kingstinct/react-native-healthkit", () => mockHealth);
jest.mock("@/widgets/weightWidget", () => ({
	weightWidget: {
		updateTimeline: mockUpdateTimeline,
		getTimeline: mockGetTimeline,
	},
}));

const load = () =>
	require("@/services/weightWidgetService") as typeof import("@/services/weightWidgetService");

beforeEach(() => {
	jest.resetModules();
	jest.clearAllMocks();
	jest.useFakeTimers();
	mockHealth.getRequestStatusForAuthorization.mockResolvedValue(2);
	mockHealth.queryQuantitySamples.mockReset();
	mockGetTimeline.mockReset().mockResolvedValue([]);
});

afterEach(() => jest.useRealTimers());

describe("体重の監視", () => {
	it("読み込んだだけで、登録してから購読する", async () => {
		await load().startWeightWidgetSync();

		expect(mockHealth.configureBackgroundTypes).toHaveBeenCalledTimes(1);
		expect(mockHealth.subscribeToChanges).toHaveBeenCalledTimes(1);
		expect(
			mockHealth.configureBackgroundTypes.mock.invocationCallOrder[0],
		).toBeLessThan(mockHealth.subscribeToChanges.mock.invocationCallOrder[0]);
	});

	it("許可前は監視も許可の要求もせず、許可後の呼び出しで始める", async () => {
		mockHealth.getRequestStatusForAuthorization.mockResolvedValue(1);
		const service = load();
		await service.startWeightWidgetSync();
		expect(mockHealth.subscribeToChanges).not.toHaveBeenCalled();
		expect(mockHealth.requestAuthorization).not.toHaveBeenCalled();

		mockHealth.getRequestStatusForAuthorization.mockResolvedValue(2);
		await service.startWeightWidgetSync();
		expect(mockHealth.subscribeToChanges).toHaveBeenCalledTimes(1);
	});
});

describe("ウィジェットの更新", () => {
	it("ヘルスケアから通知が来たら読み直して渡す", async () => {
		mockHealth.queryQuantitySamples.mockResolvedValue([
			{ startDate: new Date(), quantity: 70 },
		]);
		await load().startWeightWidgetSync();
		mockHealth.subscribeToChanges.mock.calls[0][1]({});
		await jest.runAllTimersAsync();

		expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
	});

	it("裏では、前と同じ表示なら描き直しを頼まない。開いたときは必ず渡す", async () => {
		mockHealth.queryQuantitySamples.mockResolvedValue([
			{ startDate: new Date(), quantity: 70 },
		]);
		const service = load();
		service.syncWeightWidget("observer");
		await jest.runAllTimersAsync();
		mockGetTimeline.mockResolvedValue(mockUpdateTimeline.mock.lastCall?.[0]);

		service.syncWeightWidget("observer");
		await jest.runAllTimersAsync();
		expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);

		service.syncWeightWidget("foreground");
		await jest.runAllTimersAsync();
		expect(mockUpdateTimeline).toHaveBeenCalledTimes(2);
	});

	it("前の表示を読めなければ、渡し直す", async () => {
		mockHealth.queryQuantitySamples.mockResolvedValue([
			{ startDate: new Date(), quantity: 70 },
		]);
		mockGetTimeline.mockRejectedValue(new Error("broken"));
		load().syncWeightWidget("observer");
		await jest.runAllTimersAsync();

		expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
	});

	it("ロック中などで読めなければ間を空けてやり直す", async () => {
		mockHealth.queryQuantitySamples
			.mockRejectedValueOnce(new Error("Protected health data is inaccessible"))
			.mockResolvedValue([{ startDate: new Date(), quantity: 70 }]);
		load().syncWeightWidget("observer");
		await jest.runAllTimersAsync();

		expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
		expect(mockHealth.queryQuantitySamples).toHaveBeenCalledTimes(2);
	});

	it("最後まで読めない・0件のときは、前の表示を残す", async () => {
		const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
		mockHealth.queryQuantitySamples.mockRejectedValue(new Error("locked"));
		const service = load();
		service.syncWeightWidget("observer");
		await jest.runAllTimersAsync();
		expect(mockHealth.queryQuantitySamples).toHaveBeenCalledTimes(3);
		expect(warn).toHaveBeenCalledTimes(1);

		mockHealth.queryQuantitySamples.mockResolvedValue([]);
		service.syncWeightWidget("observer");
		await jest.runAllTimersAsync();
		expect(mockHealth.queryQuantitySamples).toHaveBeenCalledTimes(4);
		expect(mockUpdateTimeline).not.toHaveBeenCalled();
		warn.mockRestore();
	});
});
