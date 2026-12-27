import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Button, SizableText, XStack, YStack } from "tamagui";
import {
	Screen,
	ScreenHeader,
	ScreenScrollView,
	SurfaceCard,
} from "@/components/ui";
import {
	clearWidgetSyncLog,
	listWidgetSyncLog,
	type WidgetSyncLogEntry,
} from "@/services/widgetSyncLog";

const TRIGGER_LABEL: Record<WidgetSyncLogEntry["trigger"], string> = {
	launch: "プロセス起動",
	observer: "ヘルスケアの通知",
	foreground: "ホーム画面",
};

const RESULT_LABEL: Record<WidgetSyncLogEntry["result"], string> = {
	started: "起動",
	updated: "更新した",
	empty: "0件",
	failed: "読めなかった",
};

const formatTime = (ms: number) => format(ms, "M/d HH:mm:ss");

/** ウィジェット同期の記録（スパイク用。開発版のホーム画面からだけ開ける） */
export default function WidgetLog() {
	const { data: entries = [], refetch } = useQuery({
		queryKey: ["widgetSyncLog"],
		queryFn: listWidgetSyncLog,
	});

	return (
		<Screen>
			<ScreenScrollView>
				<ScreenHeader label="スパイク" title="ウィジェットの記録" />
				<XStack gap={8}>
					<Button onPress={() => refetch()}>読み直す</Button>
					<Button
						onPress={async () => {
							await clearWidgetSyncLog();
							refetch();
						}}
					>
						消す
					</Button>
				</XStack>
				{entries.map((entry) => (
					<SurfaceCard key={`${entry.at}-${entry.trigger}-${entry.result}`}>
						<YStack gap={2}>
							<SizableText fontWeight="700">
								{formatTime(entry.at)} {TRIGGER_LABEL[entry.trigger]} →{" "}
								{RESULT_LABEL[entry.result]}
							</SizableText>
							<SizableText fontSize={12}>
								状態: {entry.appState} / 起動から
								{((entry.at - entry.processStartedAt) / 1000).toFixed(1)}秒
								{entry.attempts !== undefined && ` / 試行${entry.attempts}回`}
							</SizableText>
							{entry.latestSampleAt !== undefined && (
								<SizableText fontSize={12}>
									最新の測定: {formatTime(entry.latestSampleAt)}（
									{Math.round((entry.at - entry.latestSampleAt) / 1000)}秒前）
								</SizableText>
							)}
							{entry.error !== undefined && (
								<SizableText fontSize={12}>エラー: {entry.error}</SizableText>
							)}
						</YStack>
					</SurfaceCard>
				))}
			</ScreenScrollView>
		</Screen>
	);
}
