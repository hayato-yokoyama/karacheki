import {
	AuthorizationRequestStatus,
	configureBackgroundTypes,
	getRequestStatusForAuthorization,
	isHealthDataAvailable,
	subscribeToChanges,
	UpdateFrequency,
} from "@kingstinct/react-native-healthkit";
import { AppState, Platform } from "react-native";
import {
	BODY_MASS,
	getWeekRange,
	queryWeightsInRange,
	WEEKLY_AVERAGE_WEEKS,
} from "@/services/weightService";
import { buildWeightWidgetTimeline } from "@/services/weightWidgetTimeline";
import {
	appendWidgetSyncLog,
	type WidgetSyncLogEntry,
} from "@/services/widgetSyncLog";
import { weightWidget } from "@/widgets/weightWidget";

const processStartedAt = Date.now();

/**
 * 体重を読めなかったときに、次に試すまでの待ち時間（ミリ秒）
 *
 * ロック中はヘルスケアを読めないことがある。
 * 裏で起こされてから動ける時間はライブラリの設定で 25 秒なので、その中に収める
 */
const RETRY_DELAYS_MS = [3000, 8000];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const log = (
	entry: Omit<WidgetSyncLogEntry, "at" | "appState" | "processStartedAt">,
) =>
	appendWidgetSyncLog({
		at: Date.now(),
		appState: AppState.currentState ?? "unknown",
		processStartedAt,
		...entry,
	});

const runSync = async (trigger: "observer" | "foreground") => {
	let lastError: string | undefined;

	for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
		if (attempt > 0) {
			await wait(RETRY_DELAYS_MS[attempt - 1]);
		}

		try {
			const now = new Date();
			const samples = await queryWeightsInRange(
				new Date(getWeekRange(WEEKLY_AVERAGE_WEEKS - 1, now).startMs),
				now,
			);

			// 0 件でウィジェットを空に戻さない。
			// 読み取りを許可されていないときも、エラーではなく 0 件で返ってくる
			if (samples.length === 0) {
				await log({
					trigger,
					result: "empty",
					attempts: attempt + 1,
					error: lastError,
				});
				return;
			}

			weightWidget.updateTimeline(buildWeightWidgetTimeline(samples, now));
			await log({
				trigger,
				result: "updated",
				attempts: attempt + 1,
				latestSampleAt: Math.max(
					...samples.map((sample) => sample.startDate.getTime()),
				),
				error: lastError,
			});
			return;
		} catch (error) {
			lastError = error instanceof Error ? error.message : String(error);
		}
	}

	await log({
		trigger,
		result: "failed",
		attempts: RETRY_DELAYS_MS.length + 1,
		error: lastError,
	});
};

// 古い読み取り結果があとから上書きしないよう、順番に処理する
let syncing: Promise<void> = Promise.resolve();

/** ヘルスケアの体重を読み直してウィジェットに渡す */
export const syncWeightWidget = (trigger: "observer" | "foreground") => {
	if (Platform.OS !== "ios") {
		return Promise.resolve();
	}

	syncing = syncing.then(() => runSync(trigger));
	return syncing;
};

let starting: Promise<boolean> | null = null;

const subscribeToWeight = async () => {
	if (Platform.OS !== "ios" || !isHealthDataAvailable()) {
		return false;
	}

	// 許可を求める前に監視を始めても通知は来ない。
	// ここではダイアログを出さず、ホーム画面で許可されたあとの呼び出しに任せる
	const status = await getRequestStatusForAuthorization({
		toRead: [BODY_MASS],
	});
	if (status !== AuthorizationRequestStatus.unnecessary) {
		return false;
	}

	// 対象はライブラリが端末に保存し、次の起動時に JS より先に監視を始める。
	// 登録し直すとコールバックが外れるので、必ず登録してから購読する
	await configureBackgroundTypes([BODY_MASS], UpdateFrequency.immediate);
	subscribeToChanges(BODY_MASS, () => {
		// エラー付きの通知でも読み直してみる。読めなければその理由が記録に残る
		syncWeightWidget("observer");
	});

	return true;
};

/** ヘルスケアに体重が入ったら知らせてもらう。何度呼んでも購読は 1 つ */
export const startWeightWidgetSync = async () => {
	starting ??= subscribeToWeight().catch((error) => {
		console.warn("体重の監視を始められませんでした", error);
		return false;
	});
	const current = starting;

	// まだ許可されていなければ、次に呼ばれたときにやり直す。
	// 待っている間に別の呼び出しがやり直していたら、そちらを消さない
	if (!(await current) && starting === current) {
		starting = null;
	}
};

if (Platform.OS === "ios") {
	log({ trigger: "launch", result: "started" });
	startWeightWidgetSync();
}
