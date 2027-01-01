import { addDays, format, set } from "date-fns";
import * as Notifications from "expo-notifications";
import { formatAverage, formatDiff } from "@/services/weightFormat";
import { getWeeklyAverages, type WeightSample } from "@/services/weightService";

/** 通知を届ける時刻（時） */
const NOTIFICATION_HOUR = 8;

/**
 * 何日ぶん予約しておくか
 *
 * 測らないまま 7 日たつと、残りは測定を促す文面だけになる。
 * 声かけが長く続くよう、iOS が 1 アプリに許す 64 件の近くまで使う。
 * 上書きの途中は旧版の予約も残っているので、少し空けておく
 */
export const NOTIFICATION_DAYS = 60;

export type WeightNotification = {
	/** 日付ごとに決まる ID。同じ ID で登録すると、前の予約が置き換わる */
	identifier: string;
	date: Date;
	body: string;
};

/** その日を最終日とする 7 日間の平均と、その前の 7 日間との差 */
const buildBody = (weights: readonly WeightSample[], date: Date) => {
	const [prevWeek, currentWeek] = getWeeklyAverages(weights, date, 2);

	if (currentWeek.average === null) {
		return "体重を測定しましょう！";
	}

	const average = `${formatAverage(currentWeek.average)}kg`;

	return prevWeek.average === null
		? average
		: `${average} (${formatDiff(currentWeek.average - prevWeek.average, 2)}kg)`;
};

/** これから届ける通知を、近い日から順に作る */
export const buildWeightNotifications = (
	weights: readonly WeightSample[],
	now: Date,
): WeightNotification[] =>
	// 今日の分は 8 時を過ぎていれば外すので、1 日多く作ってから切りそろえる
	Array.from({ length: NOTIFICATION_DAYS + 1 }, (_, index) =>
		set(addDays(now, index), {
			hours: NOTIFICATION_HOUR,
			minutes: 0,
			seconds: 0,
			milliseconds: 0,
		}),
	)
		.filter((date) => date > now)
		.slice(0, NOTIFICATION_DAYS)
		.map((date) => ({
			identifier: `weight-${format(date, "yyyy-MM-dd")}`,
			date,
			body: buildBody(weights, date),
		}));

/** 通知の許可を求める。裏ではダイアログを出せないので、画面からだけ呼ぶ */
export const requestNotificationPermission = async () => {
	const { status } = await Notifications.requestPermissionsAsync();

	return status === "granted";
};

/**
 * 読み取った体重で、毎朝の通知を予約し直す
 *
 * 裏で動ける時間は短い。先に全部消すと、そこで止められたときに通知が無くなるので、
 * 近い日から上書きし、要らない予約は最後に消す
 */
export const rescheduleWeightNotifications = async (
	weights: readonly WeightSample[],
) => {
	const { status } = await Notifications.getPermissionsAsync();
	if (status !== "granted") {
		return;
	}

	const notifications = buildWeightNotifications(weights, new Date());

	for (const { identifier, date, body } of notifications) {
		await Notifications.scheduleNotificationAsync({
			identifier,
			content: { title: "今週の体重", body, sound: true },
			trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
		});
	}

	// 1.6.0 までの毎日繰り返す予約は、アプリを更新しても端末に残っている。
	// 消さないと朝に 2 通届く
	const identifiers = new Set(notifications.map((item) => item.identifier));
	const scheduled = await Notifications.getAllScheduledNotificationsAsync();

	for (const { identifier } of scheduled) {
		if (!identifiers.has(identifier)) {
			await Notifications.cancelScheduledNotificationAsync(identifier);
		}
	}
};
