<div align="center">
    <img src="assets/images/icon.png" width=200 height=200 style="border-radius: 32px; display: block;">
    <h1>からチェキ / Karacheki</h1>
</div>

からチェキはボディメイクの正しい考え方と習慣を身につけるボディメイクサポートアプリです。体重の変化に一喜一憂せずに長期的に無理のない目標達成をサポートします。

<div align="center">
    <img src="assets/images/readme-sc1.png" width="30%">
    <img src="assets/images/readme-sc2.png" width="30%">
    <img src="assets/images/readme-sc3.png" width="30%">
</div>

## 🌐 Installation

<a href="https://apps.apple.com/jp/app/%E3%81%8B%E3%82%89%E3%83%81%E3%82%A7%E3%82%AD/id6738857654" target="_blank">
    <img src="assets/images/app-store-badge.svg" alt="" width="160">
</a>

## 📝 Release Article

[ボディメイクを成功させるアプリをリリースしました - Zenn](https://zenn.dev/h_yokoyama/articles/karacheki-release)

## 📍 Features/Roadmap

未チェック項目は実装予定です。

### 全体

* [x] iOSはAppleヘルスケアから体重データを取得
* [x] 体重の週平均と変化幅をPush通知でお知らせ
* [ ] Androidのリリース
* [ ] AndroidはGoogle Fitから体重データを取得

### ホーム画面

* [x] 体重の週平均と先週の週平均の変化を計算・表示
* [x] 体重の手動記録
* [x] Push通知の受け取り設定
* [x] ホーム画面ウィジェット（小・中）で今週の平均と先週比を表示
* [ ] Push通知の頻度・時間設定


### グラフ画面

- [x] 体重の実測データと傾向データを折れ線グラフで表示
- [x] グラフの表示期間幅（スケール）を1ヶ月~1年で切り替え
- [x] スケールを変えずに、グラフを横スライドして表示期間を変える

### BIG3画面

- [x] ベンチプレス / スクワット / デッドリフトの挙上重量とレップ数を記録する
- [x] 挙上記録から推定1RMを換算する
- [x] 実際に1レップで挙げた自己ベストと、換算した自己ベストを分けて表示する
- [x] 記録を編集・削除できる

### Before/After画面

- [x] 画像をアプリ内に保存する
- [x] 保存した画像を撮影日順に一覧できる
- [x] 保存した画像を削除できる
- [x] Before/After画像を撮影してトリミングできる
- [x] セルフタイマー（3秒 / 10秒）付きのカメラで撮影できる
- [ ] 画像を端末に書き出す
- [x] 2枚を選択して、Before/Afterを比較できるようにする
- [x] 画像と測定データを紐づけて、比較できる
- [x] 写真を古い順に自動で切り替えるタイムラプスで、体の変化を通して見られる

## 🧰 Tech Stack

* TypeScript
* React Native
* Expo
* Tamagui
