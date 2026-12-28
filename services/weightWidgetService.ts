import {
	AuthorizationRequestStatus,
	configureBackgroundTypes,
	getRequestStatusForAuthorization,
	isHealthDataAvailable,
	subscribeToChanges,
	UpdateFrequency,
} from "@kingstinct/react-native-healthkit";
import Constants from "expo-constants";
import { Platform } from "react-native";
import {
	BODY_MASS,
	getWeekRange,
	queryWeightsInRange,
	WEEKLY_AVERAGE_WEEKS,
} from "@/services/weightService";
import {
	buildWeightWidgetTimeline,
	isSameWeightWidgetTimeline,
	type WeightWidgetEntry,
} from "@/services/weightWidgetTimeline";
import { weightWidget } from "@/widgets/weightWidget";

/** タップで開くアプリのホーム。スキームは開発版と本番で違う */
const HOME_URL = `${Constants.expoConfig?.scheme}://home`;

/**
 * 体重を読めなかったときに、次に試すまでの待ち時間（ミリ秒）
 *
 * ロック中はヘルスケアを読めないことがある。
 * 裏で起こされてから動ける時間はライブラリの設定で 25 秒なので、その中に収める
 */
const RETRY_DELAYS_MS = [3000, 8000];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * ウィジェットがすでに同じ表示を持っているか
 *
 * 裏での描き直しは iOS に回数を制限されるので、無駄に頼まない。
 * 前の表示を読めなければ、違うものとして渡し直す
 */
const isAlreadyShown = async (timeline: WeightWidgetEntry[]) => {
	try {
		return isSameWeightWidgetTimeline(
			await weightWidget.getTimeline(),
			timeline,
		);
	} catch {
		return false;
	}
};

const runSync = async (trigger: "observer" | "foreground") => {
	let lastError: unknown;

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
				return;
			}

			const timeline = buildWeightWidgetTimeline(samples, now, HOME_URL);
			// 開いたときは制限がないので、必ず渡す。
			// アプリの更新で見た目だけが変わったときも、ここで描き直される
			const skips = trigger === "observer" && (await isAlreadyShown(timeline));
			if (!skips) {
				weightWidget.updateTimeline(timeline);
			}
			return;
		} catch (error) {
			lastError = error;
		}
	}

	console.warn("ウィジェットに渡す体重を読めませんでした", lastError);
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
		// エラー付きの通知でも読み直してみる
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
	startWeightWidgetSync();
}
