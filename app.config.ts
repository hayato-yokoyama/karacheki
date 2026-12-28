import type { ConfigContext, ExpoConfig } from "expo/config";

const IS_DEV = process.env.APP_VARIANT === "development";

const BUNDLE_IDENTIFIER = IS_DEV
	? "com.h-yokoyama.karacheki.dev"
	: "com.h-yokoyama.karacheki";

export default ({ config }: ConfigContext): ExpoConfig => ({
	...config,
	name: IS_DEV ? "からチェキ.dev" : "からチェキ",
	slug: "karacheki",
	// dev と本番で URL スキームを分ける。
	// 共通だと両方が同じスキームを持ち、ディープリンクでどちらが開くか iOS 任せになる
	scheme: IS_DEV ? "karachekidev" : "karacheki",
	// app.json の ios / android 設定を消さないよう展開してから上書きする
	ios: {
		...config.ios,
		bundleIdentifier: BUNDLE_IDENTIFIER,
		infoPlist: {
			...config.ios?.infoPlist,
			// 独自の暗号化は使っていない（HTTPS通信とKeychainのみ）
			ITSAppUsesNonExemptEncryption: false,
		},
	},
	plugins: [
		...(config.plugins ?? []),
		// expo-widgets が作るファイルに書き足すので、必ず expo-widgets より前に置く
		"./plugins/withWeightWidgetExtras",
		[
			"expo-widgets",
			{
				bundleIdentifier: `${BUNDLE_IDENTIFIER}.widgets`,
				// アプリとウィジェットで値を受け渡す場所。dev と本番で混ざらないよう分ける
				groupIdentifier: `group.${BUNDLE_IDENTIFIER}`,
				widgets: [
					{
						name: "WeightWidget",
						displayName: "週平均",
						description: "今週の平均体重と先週比、直近8週の推移を表示します。",
						supportedFamilies: ["systemSmall", "systemMedium"],
					},
				],
			},
		],
	],
	android: {
		...config.android,
		package: IS_DEV
			? "com.h_yokoyama.karacheki.dev"
			: "com.h_yokoyama.karacheki",
	},
});
