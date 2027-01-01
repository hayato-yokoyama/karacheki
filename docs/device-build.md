# 実機ビルド・TestFlight 手順（iOS / SDK 57）

開発用ビルド（dev client）で実機検証し、TestFlight に上げるまでの手順。

- 2026-09-12: SDK 52 のまま dev client で実機検証を完了。体重の読み書き・通知・写真選択すべて動作
- 2026-09-12: SDK 57 へアップグレード（#46 手順4）。Xcode 26.6 でのビルドと Simulator 起動まで確認済み
- 2026-09-20: dev / 本番で URL スキームを分けた（#57）。dev 版をリビルドし、実機の QR から
  「からチェキ.dev」が開くことを確認。本番側の `karacheki://` は 1.3.0 以降の production ビルドに入っている

## これで入るもの

| | |
| --- | --- |
| アプリ名 | からチェキ.dev |
| Bundle ID | `com.h-yokoyama.karacheki.dev` |
| URL スキーム | `karachekidev://` と `exp+karacheki://`（App Store 版は `karacheki://` のみ） |
| ビルド種別 | development（dev client + internal distribution / Ad Hoc） |

App Store 版（`com.h-yokoyama.karacheki`）とは別アプリとして入るので、**普段使いのアプリは消えない**。

ビルドの種類は `eas.json` で分けている。

| コマンド | 使いどころ |
| --- | --- |
| `npm run build:device` | 実機での開発。JS は Metro から読む |
| `npm run build:device-release` | 実機で、裏での更新（ウィジェット・通知）を確かめる。JS を同梱する（[widget-spike.md](widget-spike.md)） |
| `npm run build:simulator` | EAS で Simulator 用の開発ビルドを作る |
| `npm run build:production` | TestFlight・App Store 用 |

## 前提

- Apple Developer Program が有効であること（2026-09-12 に更新済み）
- ネイティブビルドはクラウド（EAS）で行える。ローカルに Xcode は必須ではない
- リモートプッシュは使っていない（`expo-notifications` のローカル通知のみ）ため、**APNs キーの用意は不要**
- `node_modules` が `package-lock.json` と一致していること（後述。ここがズレるとビルドが落ちる）

### なぜ SDK 57 が要るのか

2026-04-28 以降、App Store Connect へのアップロードは **Xcode 26 / iOS 26 SDK でビルドしたものに限られる**。
これを満たさないと `ITMS-90725` で弾かれる。

EAS は SDK ごとに決まった Xcode イメージでビルドするため、**満たせるのは SDK 55 以降**。
SDK 54 は Xcode 16 系なので条件を満たさない。

| Expo SDK | React Native | Xcode |
| --- | --- | --- |
| 54 | 0.81 | 16.1+ |
| 55 | 0.83 | 26.2+ |
| 56 | 0.85 | 26.4+ |
| **57** | 0.86 | **26.4+** |

次の移行を遠ざけるため 57 を選んだ。SDK 57 は **iOS 16.4 以上**が対象になる。

## ローカルの Simulator で確認する

EAS を使わず手元で完結する。Xcode 26.6 が入っていれば動く。**EAS に投げる前の切り分けはここでやる**のが速い。

ただし `npm run ios` が焼いて入れるのは **Simulator のアプリだけ**で、iPhone には何も入らない。
ネイティブを変えたあと実機で見たいときは、必ず手順3の EAS ビルドからやり直す。

**ネイティブモジュールを足した直後は、切り分けもここではなく EAS ビルドで行う。**
#65 では、ローカルビルドだけモジュールが登録されない状態にはまった（トラブルシューティングに記録）。
JS だけの変更なら、これまでどおりここで完結する。

```sh
npm run ios          # prebuild → CocoaPods → xcodebuild → 起動（初回 10 分ほど）
```

`npm run ios` は `APP_VARIANT=development` 付きで、EAS の development ビルドと同じ
**「からチェキ.dev」（`com.h-yokoyama.karacheki.dev`）**を作る。付け忘れると本番バリアントが
焼き上がり、端末に同じ URL スキームを持つアプリが2つ並んで取り違えが起きる。

`ios/` は `prebuild` の生成物で gitignore 済み。設定の正は `app.json` / `app.config.ts` なので、
`ios/` を直接編集しない。おかしくなったら `rm -rf ios` して作り直す。

LAN の IP が変わっていると dev client が Metro を見つけられず
`Failed to load app from http://<古いIP>:8081` になる。Simulator なら localhost で繋ぎ直せる。

```sh
xcrun simctl openurl booted "exp+karacheki://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"
```

### iOS 26 Simulator ではヘルスケアも動く

以前は「Simulator にヘルスケアが無いので体重機能は検証できない」としていたが、**これは iOS 26 Simulator では当てはまらない**。
ヘルスケアの許可ダイアログが出て、ヘルスケア App で体重を手入力すれば読み取りまで確認できる。

ただし `xcrun simctl privacy` はヘルスケアに対応していない（`Operation not permitted`）ため、
許可は Simulator 上で手でタップする必要がある。

## 手順

### 0. 依存関係をロックファイルに合わせる

```sh
npm ci
node -p "require('./node_modules/expo/package.json').version"   # → 57.x であること
npx expo-doctor                                                 # → 全チェック通過
```

EAS は**ローカルの `node_modules/expo` のバージョン**を見てビルドイメージ（Xcode）を選ぶ。
ここがズレると意図しない Xcode が選ばれてコンパイルに失敗する。

### 1. eas-cli を入れてログインする

パッケージ名は `eas` ではなく `eas-cli`（実行コマンドが `eas`）。
**すでに入っていても最新に上げておく。** 24.4.1 より古いと Apple ID のログインで失敗する（後述の「解消済みの問題」）。

```sh
npm install -g eas-cli@latest
eas login
```

### 2. 実機を登録する

Ad Hoc 配信なので、プロビジョニングプロファイルに端末の UDID が入っている必要がある。**ビルドより先**に行う。
**機種変更したら必ずやり直す**（古い端末の登録は残しておいてよい）。

```sh
npm run device:register
```

登録方法は **Website** を選ぶ。表示される URL / QR を iPhone で開き、プロファイルをインストール →
設定 > 一般 > VPN とデバイス管理 からインストールを承認する。

登録済みの端末は以下で確認できる。

```sh
eas device:list --apple-team-id 3T3P7N445K
```

### 3. ビルドする

```sh
npm run build:device
```

- Apple ID のログインを求められる（Developer Program のアカウント）
  - `License Agreement Updated` で止まったら、規約への同意が要る（後述のトラブルシューティング）
- 証明書・プロビジョニングプロファイル・App ID は EAS が自動生成する
  （Apple Developer Program の更新で失効した証明書があれば作り直される）
- HealthKit の capability（background delivery を含む）も EAS が自動で有効化する

**デバイス選択はスペースキーでチェックを付ける**。矢印で移動してそのまま Enter を押すと、
ハイライトされていた1件しか選ばれず、目的の端末が入っていないプロファイルができてしまう。

アップロード後、`SDK Version` が **57.0.0** と表示されていることを確認する。違っていたら手順0に戻る。

### 4. iPhone にインストールする

ビルド完了ページの QR を iPhone のカメラで読み取ってインストール。

> `npm run dev` が出す QR とは別物。あちらは**すでに入っているアプリを開発サーバに繋ぐ**ためのもので、
> インストールはできない。インストールできるのは EAS のビルド詳細ページだけ。

初回は 設定 > 一般 > VPN とデバイス管理 でデベロッパを信頼する。

さらに iOS 16 以降は**デベロッパモード**が必要。
設定 > プライバシーとセキュリティ > デベロッパモード をオン → 再起動 → 再起動後のダイアログでオンにする。

### 5. Metro をつなぐ

```sh
npm run dev
```

Mac と iPhone を同じネットワークに置き、ターミナルの QR を iPhone のカメラで読む。
**開くのは `からチェキ.dev` だけ**（#57 で確認済み）。ホーム画面から直接起動して繋いでもよい。

QR の中身は `scheme` ではなく slug 由来の `exp+karacheki://` になる。
これを登録するのは dev client を含むビルドだけなので、App Store 版は反応しない。

初回起動時の「ローカルネットワーク上のデバイスの検索を求めています」は**必ず許可する**。
拒否すると開発サーバに接続できない。

`Fetch development servers` に出てこない場合は `Enter URL manually` に Mac の LAN アドレスを手入力する。

```sh
ipconfig getifaddr en0   # → 例: 192.168.11.10
```

```
http://192.168.11.10:8081
```

**JS の変更はリビルド不要**。`app.json` / config plugin / 依存パッケージを変えたときだけ 3 からやり直す。

## TestFlight に上げる

dev client での実機確認が済んでから行う。ビルドとアップロードは別のコマンド。

ストアへのリリースは [release スキル](../.claude/skills/release/SKILL.md)にまとめてあり、Claude Code に「リリースして」と頼めば
バージョン上げからアップロードまで進む。以下は手で行うときの手順。

### 1. バージョンを上げる

`app.json` の `expo.version` だけ手で上げる。

```json
"version": "1.6.1",
```

**ビルド番号は触らない**。`eas.json` が `appVersionSource: "remote"` かつ production で `autoIncrement` なので、
EAS 側が採番する。`runtimeVersion` は `appVersion` ポリシーなので `version` に連動する。

### 2. 本番ビルドを作る

```sh
npm run build:production
```

- distribution は store（Ad Hoc ではないので端末登録は不要）
- 配布証明書とプロビジョニングプロファイルは EAS が自動生成する
- `SDK Version` が **57.0.0** であることを確認する

### 3. アップロードする

```sh
npm run submit:production
```

App Store Connect の「TestFlight」に現れ、処理が終わるとテスターに配れる。

> 提出先のアプリは `eas.json` の `submit.production.ios.ascAppId`（App Store Connect のアプリ ID）で指定する。
> 未設定だと非対話モードで `Set ascAppId in the submit profile` になる。
> ID は公開 API から引ける。
>
> ```sh
> curl -s "https://itunes.apple.com/lookup?bundleId=com.h-yokoyama.karacheki" | \
>   python3 -c "import json,sys;print(json.load(sys.stdin)['results'][0]['trackId'])"
> ```
>
> **`eas submit` は Apple ID ログインを通らない。** EAS 側に App Store Connect API キーが
> 保存されていればそれを使うため、後述の Apple ID ログインの不具合の影響を受けない
> （2026-09-12 の提出はこれで通った）。

暗号化の輸出申告（`ITSAppUsesNonExemptEncryption: false`）は `app.config.ts` で設定済みなので、
アップロードのたびに聞かれることはない。

## 解消済みの問題: Apple ID ログインが失敗する（eas-cli 24.4.1 で修正）

`eas device:create` / `eas build` で Apple ID を入力すると、こうなることがある。

```
Authentication with Apple Developer Portal failed!
iTunes service key is empty
```

**eas-cli を 24.4.1 以上に上げれば直る。** 2026-12-13 に 24.3.0 で再現し、28.3.1 に上げるとログインできた。
下の回避策はどちらも要らなかった。

```sh
npm install -g eas-cli@latest
```

以下は、修正が出る前に調べた原因と回避策。上げても直らないときのために残しておく。

アカウントやパスワードの問題ではない。eas-cli（内部の `@expo/apple-utils`）が
Apple ID ログインの前段で叩く以下のエンドポイントが、Apple 側で 404 を返すようになったため。

```sh
curl -sS 'https://appstoreconnect.apple.com/olympus/v1/app/config?hostname=itunesconnect.apple.com'
```

報告: [expo/eas-cli#4392](https://github.com/expo/eas-cli/issues/4392) / [fastlane#30199](https://github.com/fastlane/fastlane/issues/30199)
（どちらも 2026-09-11 起票。eas-cli 23.2.0 / 24.3.0 で再現した。eas-cli 側は 2026-09-15 に修正済みとして閉じられている）。

回避策は2つある。**A が手軽で、2026-09-12 の実機ビルドは A で通した。**

### 回避策A: サービスキーを環境変数で渡す（設定不要）

`@expo/apple-utils` は、壊れたエンドポイントから取得する代わりに環境変数からキーを読む経路を持っている。

```sh
export EXPO_APP_STORE_AUTH_SERVICE_KEY=e0b80c3bf78523bfe80974d320935bfa30add02e1bff88ec2166c6bd5a706c42
```

このキーは秘密情報ではなく、Apple ID ログインウィジェットの識別子（OAuth の `client_id` 相当）で、
世界中で共通の公開値。ログイン自体は従来どおり Apple ID・パスワード・2FA で行われる。
Apple がキーをローテーションしていたら、以下で現行の値が取れる。

```sh
curl -s -i https://appstoreconnect.apple.com/logout | grep -o 'widgetKey=[0-9a-f]*'
```

`export` はターミナルを開き直すたびに必要。EAS 側が対応するか Apple がエンドポイントを戻せば不要になる。

### 回避策B: App Store Connect API キーで認証する

Apple ID ログイン（非公式 Web API + Cookie）ではなく、公式の App Store Connect API（JWT）を使う。
壊れているエンドポイントを通らないため、Apple の復旧を待たずに済む。準備の手間はかかる。

1. App Store Connect > ユーザーとアクセス > 統合 > App Store Connect API > チームキー
2. キーを作成。アクセス権は **Admin**（証明書・端末・プロファイルを作るため）
3. `AuthKey_XXXXXXXXXX.p8` をダウンロード（**一度きり**）。Key ID と Issuer ID を控える

```sh
export EXPO_ASC_API_KEY_PATH="$HOME/.appstoreconnect/AuthKey_XXXXXXXXXX.p8"
export EXPO_ASC_KEY_ID="XXXXXXXXXX"
export EXPO_ASC_ISSUER_ID="（Issuer ID）"
export EXPO_APPLE_TEAM_ID="3T3P7N445K"
export EXPO_APPLE_TEAM_TYPE="INDIVIDUAL"
```

`.p8` は鍵そのものなので、リポジトリに置かないこと（`.gitignore` の `*.p8` で保護済み）。

#### この回避策で足りる範囲

eas-cli 24.3.0 のソースで確認した内容。

| | 認証モード |
| --- | --- |
| `eas device:create` | ASC 環境変数があれば API キー |
| Ad Hoc プロビジョニングプロファイルの作成・更新 | 同上 |
| 証明書・Bundle ID | 同上 |
| `eas submit` | **EAS に保存された ASC API キー**（Apple ID ログイン不要） |
| Push キー | Apple ID ログインが必須のまま |

このアプリはローカル通知しか使っておらず Push キーが不要なので、実機ビルドにもリリースにも影響しない。

`eas submit` については当初「Apple ID ログイン必須」と書いていたが、**EAS の credentials service に
ASC API キーがあれば通らない**。2026-09-12 の提出は Apple ID ログインなしで成功した。

## トラブルシューティング

### ビルドが `License Agreement Updated` で止まる

```
✖ Failed to register bundle identifier com.h-yokoyama.karacheki.dev
...
› Apple Developer Program License Agreement Updated
App Store Connect has agreement updates that must be resolved
```

Apple Developer Program の規約が更新され、まだ同意していないのが原因。Bundle ID や証明書の問題ではない。
<https://developer.apple.com/account> にビルドと同じ Apple ID でサインインし、規約に同意してからビルドし直す。
同意できるのは Account Holder だけ。

### `Cannot find native module '...'`（#65 で踏んだ）

**QR / ディープリンクで端末に渡るのは Metro のバンドル（JS）だけ。**
ネイティブモジュールは端末に入っているバイナリに焼き込まれているので、
依存を足したあとに JS だけ新しくしても、古いバイナリには当然そのモジュールが無い。
`services/bodyPhotoService.ts` の import が落ち、それを読む写真タブ一式が評価に失敗して
`missing the required default export` の WARN も連鎖する（WARN は結果であって原因ではない）。

実機はビルドし直して**入れ直す**しかない。

```sh
rm -rf ios        # autolinking の設定を変えたなら prebuild からやり直す
npm ci
npm run build:device
```

焼き上がったページの QR から iPhone にインストールし直し、そのあとで `npm run dev` の QR を読む。

間違えやすいところ。

- **`npm run ios` では直らない。** Simulator にしか入らないので iPhone のアプリは古いまま
- Metro の `Opening on iOS...` も Simulator の話。実機の判断材料にしない。
  iPhone 側で「からチェキ.dev」を手で起動して繋ぐ

> **未解明**: `buildFromSource` を入れてソースビルドに切り替えたあと、`rm -rf ios` から焼き直した
> **Simulator のビルドでも**同じエラーが出た（焼きたてのバイナリがその場で入って起動しているので、
> 古いバイナリでは説明がつかない）。EAS の development ビルドでは問題なく動いたため深追いしていない。
> ネイティブを足した直後の検証は EAS ビルドで行うのが無難。

`package.json` の `buildFromSource` は、EAS ビルドが通ったときの構成をそのまま残している。
外しても通るかは未確認なので、触るなら EAS ビルドで確認してから。

```json
"expo": {
  "autolinking": {
    "apple": {
      "buildFromSource": ["expo-image-manipulator"]
    }
  }
}
```

モジュールが登録対象に入っているかを見たいときは、生成物を直接読む。

```sh
grep -n "ImageManipulator" "ios/Pods/Target Support Files/Pods-dev/ExpoModulesProvider.swift"
```

### ネイティブモジュールが無くて写真タブがまとめて落ちる

```
ERROR  [Error: Cannot find native module 'ExpoImageManipulator']
 WARN  Route "./(tabs)/photo/[id].tsx" is missing the required default export.
```

`npm i` で入るのは JS だけで、**すでに入っているアプリのバイナリにはネイティブ側が足りていない**。
`services/bodyPhotoService.ts` はトリミングのために `expo-image-manipulator` を読み込むので、
それを import している写真タブの画面がまとめて評価に失敗し、`missing the required default export`
の警告も連鎖して出る（この警告は原因ではなく結果）。

依存パッケージや `app.json` を変えたらリビルドが要る。ただし**リビルドしたのに直らないときは、
JS を読み込んでいるアプリがビルドしたアプリと違う**ことを疑う。

`exp+karacheki://` は dev client を含むビルドが**すべて**登録するため、「からチェキ」と
「からチェキ.dev」の両方が端末にいると、`npm run dev` のディープリンクをどちらが開くかは iOS 任せになる
（#57 と同じ衝突）。古い方が開けば、新しくビルドしたはずのモジュールは当然見つからない。

見分け方は Metro のログ。バンドルを読み込む直前に、どの Bundle ID を開いたかが出る。

```
› Opening on iPhone 17 Pro (com.h-yokoyama.karacheki)       ← 本番バリアント
› Opening on iPhone 17 Pro (com.h-yokoyama.karacheki.dev)   ← dev バリアント
```

入っているアプリが新しいかどうかは、カメラ権限の文言が Info.plist にあるかで判別できる
（モジュールと権限は同じビルドで入る）。

```sh
for id in com.h-yokoyama.karacheki com.h-yokoyama.karacheki.dev; do
  echo "== $id"
  plutil -p "$(xcrun simctl get_app_container booted "$id" 2>/dev/null)/Info.plist" 2>/dev/null \
    | grep -i NSCameraUsageDescription || echo "  なし（未インストール、または古いビルド）"
done
```

確実なのは、紛らわしい方を消してから焼き直すこと。

```sh
xcrun simctl uninstall booted com.h-yokoyama.karacheki
xcrun simctl uninstall booted com.h-yokoyama.karacheki.dev
rm -rf ios
npm ci
npm run ios
```

`rm -rf ios` を省かないこと。**`expo run:ios` は `ios/` がすでにあると prebuild を走らせない**ため、
`app.json` 由来の Info.plist（カメラ権限）や新しい依存が反映されないまま焼き上がることがある。
バリアントを切り替えたときも、`ios/` は前のバリアントのまま残る。

なお `npm run dev` の `Opening on iOS...` は**シミュレータ**を開く。EAS で実機ビルドを焼いても
シミュレータのアプリは古いままなので、実機を見たいときは iPhone 側で「からチェキ.dev」を起動して繋ぎ、
シミュレータのログで判断しない。

カメラ権限の説明文（`NSCameraUsageDescription`）も `app.json` 由来で Info.plist に焼き込まれるため、
同じリビルドが要る。入っていない状態で撮影に進むと iOS がアプリを落とす。

### ビルドが Pods のヘッダ not found で落ちる

```
ios/Pods/Headers/Private/RNWorklets/worklets/Tools/RNRuntimeStatus.h
  'worklets/Tools/RNRuntimeStatus.h' file not found
```

`pod install` の後に `node_modules` が変わると、Pods にコピー済みのヘッダと実体がズレる。
**ビルド中に `npm install` / `npx expo install` を走らせない**。起きたら作り直す。

```sh
rm -rf ios && npm run ios
```

同種の症状は `node_modules` が `package-lock.json` とズレているときにも出る。`npm ci` で揃える（手順0）。

### QR を読むと本番の「からチェキ」が開いてしまう（#57 / 解消済み）

原因は `scheme` が `myapp` のまま dev / 本番で共通だったこと。両方が同じ URL スキームを
登録している状態で、どちらが開くかは iOS 任せだった。`app.config.ts` で分けて解消している。

```ts
scheme: IS_DEV ? "karachekidev" : "karacheki",
```

当初は「expo-dev-client が `exp+karacheki://` を登録するので、それも衝突している」と見ていたが、
**これは誤りだった**。`exp+karacheki://` を登録するのは dev client を含むビルドだけで、
App Store 版には入らない。衝突していたのは `myapp://` だけ。

**ネイティブ設定なので、古いビルドが入ったままだと直らない。** 手順3からやり直す。
本番側も `myapp` から `karacheki` に変え、1.3.0 以降の本番ビルドで置き換わっている
（`myapp://` で開く外部リンクは配っていないため、壊れるものはない）。

それでも本番が開くなら、App Store 版と dev 版のどちらかが古いビルドのまま。
切り分けは **`Enter URL manually` で Metro の URL を手入力**する（ディープリンクを通らない）。

### アプリが「インターネット接続がオフラインのようです」で繋がらない

ローカルネットワーク権限が無い。設定 > プライバシーとセキュリティ > ローカルネットワーク → からチェキ.dev をオン。

切り分けは iPhone の Safari で `http://<MacのIP>:8081/status` を開く。
`packager-status:running` が返る（= ダウンロードを聞かれる）ならネットワークは正常で、原因はこの権限。

### 通知が登録されない

`services/notificationService.ts` は権限が無いと何もせずに終わるため、予約が登録されない。ログも出ない。
一度拒否すると `requestPermissionsAsync()` はダイアログを出さなくなるので、
設定 > 通知 > からチェキ.dev から許可し、アプリを開き直す。

許可してあるのに届かないときは、Metro のログに `体重を読めませんでした` か
`通知を予約し直せませんでした` が出ていないかを見る。

## 実機で確認したいこと

Simulator でも大半は見られるようになったが、実機でしか確かめられない・実機で見たほうが確実な箇所。

- **体重の取得・保存**（HealthKit）— ホーム画面の週平均、グラフ画面、手動記録
  - 初回起動時にヘルスケアの読み取り／書き込み許可ダイアログが出る
  - 実機には実データの蓄積があるので、移動平均やグラフの見え方は実機で確認する
- **通知** — 毎朝8時のローカル通知と、その本文（週平均と変化幅）
- **ウィジェットと通知の裏での更新** — アプリを閉じたまま体重を記録したときの反映。開発ビルドでは動かないので
  `npm run build:device-release` で見る（[widget-spike.md](widget-spike.md)）
- **カメラ撮影** — #65 で実装済み。`app.json` の `cameraPermission` と `expo-image-manipulator` を
  入れたので、**古いビルドのままでは動かない**（後述のトラブルシューティング）。Simulator でも
  カメラ UI は出せないため、撮影経路の確認は実機で行う。ライブラリ選択とトリミングは Simulator で確認できる
