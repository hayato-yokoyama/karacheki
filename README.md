<div align="center">
    <img src="assets/images/icon.png" width=200 height=200 style="border-radius: 32px; display: block;">
    <h1>からチェキ / Karacheki</h1>
</div>

からチェキはボディメイクの正しい考え方と習慣を身につけるボディメイクサポートアプリです。体重の変化に一喜一憂せずに長期的に無理のない目標達成をサポートします。

<div align="center">
    <img src="assets/images/readme-home.jpg" alt="ホーム画面。今週の平均体重と先週比" width="30%">
    <img src="assets/images/readme-graph.jpg" alt="グラフ画面。実測データと傾向データの折れ線" width="30%">
    <img src="assets/images/readme-compare.jpg" alt="Before/After の比較画面" width="30%">
    <img src="assets/images/readme-timelapse.jpg" alt="Before/After のタイムラプス画面" width="30%">
    <img src="assets/images/readme-big3.jpg" alt="BIG3 画面。自己ベストと挙上記録" width="30%">
    <img src="assets/images/readme-widget.jpg" alt="ホーム画面ウィジェット（小・中）" width="30%">
</div>

## 🌐 Installation

<a href="https://apps.apple.com/jp/app/%E3%81%8B%E3%82%89%E3%83%81%E3%82%A7%E3%82%AD/id6738857654" target="_blank">
    <img src="assets/images/app-store-badge.svg" alt="App Store からダウンロード" width="160">
</a>

iOS 16.4 以上の iPhone に対応しています。

## 📝 Release Article

[ボディメイクを成功させるアプリをリリースしました - Zenn](https://zenn.dev/h_yokoyama/articles/karacheki-release)

## 📍 Features/Roadmap

未チェック項目は実装予定です。

### 全体

- [x] Appleヘルスケアから体重データを取得
- [x] 体重の週平均と変化幅を毎朝8時の通知でお知らせ
- [x] 体重がヘルスケアに入ったら、アプリを開かなくてもウィジェットと通知の内容を更新（反映のタイミングは iOS 次第）
- [x] ダークモード
- [ ] Androidのリリース（[#35](https://github.com/hayato-yokoyama/karacheki/issues/35)）
- [ ] 写真とBIG3の記録のバックアップ・書き出し（[#69](https://github.com/hayato-yokoyama/karacheki/issues/69)）

### ホーム画面

- [x] 今週と先週の平均体重、その変化幅を表示
- [x] 直近8週の週平均の推移と、3ヶ月の傾向を表示
- [x] BIG3の自己ベストを表示
- [x] 体重の手動記録
- [x] 通知が許可されていないときに、端末の設定へ案内
- [ ] 通知のオン・オフをアプリ内で切り替え（[#12](https://github.com/hayato-yokoyama/karacheki/issues/12)）
- [ ] 通知の頻度・時間設定

### ウィジェット

- [x] 小: 今週の平均と先週比、直近7日のうち測った日を表示
- [x] 中: 小の内容に加えて、直近8週の週平均の推移を表示

### グラフ画面

- [x] 体重の実測データと傾向データを折れ線グラフで表示
- [x] グラフの表示期間幅（スケール）を1ヶ月 / 3ヶ月 / 6ヶ月 / 1年で切り替え
- [x] スケールを変えずに、グラフを横スライドして表示期間を変える
- [x] 点をタップして、その日の日付と体重を表示

### Before/After画面

- [x] カメラで撮影、または写真アプリから選び、3:4にトリミングしてアプリ内に保存する
- [x] セルフタイマー（3秒 / 10秒）付きのカメラで撮影できる
- [x] 保存した画像を月ごとに一覧・削除できる
- [x] 画像を写真アプリにも保存できる
- [x] 写真に撮影日の体重を添える
- [x] 2枚を選んで、写真と体重をBefore/Afterで比較できる
- [x] 写真を古い順に自動で切り替えるタイムラプスで、体の変化を通して見られる（期間の絞り込みに対応）
- [ ] 撮影とトリミングで前回の写真を重ねて位置を合わせる（[#93](https://github.com/hayato-yokoyama/karacheki/issues/93)）
- [ ] 写真に向き（正面・横・背面）を付ける（[#94](https://github.com/hayato-yokoyama/karacheki/issues/94)）
- [ ] タイムラプスを動画として書き出す（[#95](https://github.com/hayato-yokoyama/karacheki/issues/95)）

### BIG3画面

- [x] ベンチプレス / スクワット / デッドリフトの挙上重量とレップ数を記録・編集・削除できる
- [x] 挙上記録から推定1RMを換算する
- [x] 実際に1レップで挙げた自己ベストと、換算した自己ベストを分けて表示する
- [x] 1RM換算表を見られる

## 🧰 Tech Stack

- TypeScript
- React Native 0.86 / Expo SDK 57（Expo Router / EAS）
- Tamagui v2
- TanStack Query
- Victory Native / React Native Skia（グラフ）
- React Native HealthKit（体重の読み書き）
- expo-widgets + Swift（ウィジェット）
- Biome / Jest

## 🛠 Development

```sh
npm ci
npm run ios   # Simulator 用にビルドして起動（Mac と Xcode が必要）
npm run dev   # ビルド済みのアプリにつなぐ開発サーバー
```

HealthKit などのネイティブモジュールを使うので、Expo Go では動きません。

```sh
npm run typecheck
npm run lint
npx jest --ci
```

### ドキュメント

- [実機ビルド・TestFlight 手順](docs/device-build.md)
- [ウィジェットと裏での更新](docs/widget-spike.md)
- [Tamagui 移行の目視確認](docs/tamagui-v2-migration.md)
- [リリース手順（Claude Code 用スキル）](.claude/skills/release/SKILL.md)
