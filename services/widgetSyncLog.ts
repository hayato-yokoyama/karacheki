import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * ウィジェット同期の記録（スパイク用）
 *
 * 裏で起こされたかどうかは Metro をつないでいると確かめられないため、
 * 端末に残しておいてあとからアプリで見る
 */
const STORAGE_KEY = "widgetSyncLog";

/** 残しておく件数 */
const MAX_ENTRIES = 100;

export type WidgetSyncLogEntry = {
	/** 記録した日時（ミリ秒） */
	at: number;
	/**
	 * きっかけ
	 *
	 * launch: アプリのプロセスが起動した / observer: ヘルスケアから通知が来た /
	 * foreground: ホーム画面が体重を取り直した
	 */
	trigger: "launch" | "observer" | "foreground";
	/** 記録時のアプリの状態。裏で動いていれば background */
	appState: string;
	/** プロセスが起動した日時（ミリ秒）。at と近ければ、終了した状態から起こされている */
	processStartedAt: number;
	result: "started" | "updated" | "empty" | "failed";
	/** 読み取りを試した回数 */
	attempts?: number;
	/** いちばん新しい体重の測定日時（ミリ秒） */
	latestSampleAt?: number;
	/** 最後に出たエラー。やり直して読めた場合も残す */
	error?: string;
};

export const listWidgetSyncLog = async (): Promise<WidgetSyncLogEntry[]> => {
	const stored = await AsyncStorage.getItem(STORAGE_KEY);

	if (!stored) {
		return [];
	}

	try {
		const parsed = JSON.parse(stored);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
};

// 読んでから書くので、同時に走ると片方が消える。順番に処理する
let writing: Promise<void> = Promise.resolve();

/** 新しい順に積む。記録に失敗しても同期は止めない */
export const appendWidgetSyncLog = (entry: WidgetSyncLogEntry) => {
	writing = writing
		.then(async () => {
			const entries = await listWidgetSyncLog();
			await AsyncStorage.setItem(
				STORAGE_KEY,
				JSON.stringify([entry, ...entries].slice(0, MAX_ENTRIES)),
			);
		})
		.catch((error) => console.warn("同期の記録に失敗しました", error));

	return writing;
};

export const clearWidgetSyncLog = () => AsyncStorage.removeItem(STORAGE_KEY);
