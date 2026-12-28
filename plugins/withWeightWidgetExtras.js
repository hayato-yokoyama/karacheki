const fs = require("node:fs");
const path = require("node:path");
const { withDangerousMod } = require("expo/config-plugins");

/** expo-widgets が作る側と、差し替える側の名前 */
const REPLACEMENTS = [
	["WidgetsTimelineProvider(name: name)", "WeightWidgetProvider(name: name)"],
	["WidgetsEntryView(entry: entry)", "WeightWidgetView(entry: entry)"],
];

/**
 * expo-widgets が作った WeightWidget.swift に、自前の Swift を足す
 *
 * あとから登録した処理ほど先に動くので、app.config.ts では expo-widgets より前に書く
 */
module.exports = (config) =>
	withDangerousMod(config, [
		"ios",
		(modConfig) => {
			const { projectRoot, platformProjectRoot } = modConfig.modRequest;
			const target = path.join(
				platformProjectRoot,
				"ExpoWidgetsTarget/WeightWidget.swift",
			);
			let source = fs.readFileSync(target, "utf8");

			for (const [from, to] of REPLACEMENTS) {
				// expo-widgets の更新で形が変わったら、黙って元の表示に戻さずビルドを止める
				if (!source.includes(from)) {
					throw new Error(`WeightWidget.swift に ${from} がありません`);
				}
				source = source.replace(from, to);
			}

			const extras = fs.readFileSync(
				path.join(projectRoot, "widgets/ios/WeightWidgetExtras.swift"),
				"utf8",
			);
			fs.writeFileSync(target, `${source}\n${extras}`);
			return modConfig;
		},
	]);
