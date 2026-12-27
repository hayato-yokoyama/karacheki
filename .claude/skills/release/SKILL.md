---
name: release
description: からチェキの iOS 版を App Store に出す。バージョンを上げて main に入れ、EAS で本番ビルドと App Store Connect へのアップロードまで行い、審査提出用の指示文を渡す。ユーザーが「リリースして」「ストアに出して」「バージョンを上げて出して」などと頼んだときに使う。リリース状況を聞かれただけのときは「1. 差分を確認する」だけを行う。
---

# からチェキをリリースする

ユーザーがリリースを頼んだら、手順 1〜5 を途中で確認を挟まずに進める。
止まって聞くのは「止まる条件」に当たったときだけ。

## 止まる条件

- 型チェック・lint・テスト・バンドルのどれかが失敗した
- 前回のリリースから main に変更がない
- 前のバージョンがまだ審査中、または `app.json` がストアの版より進んでいる（アップロード済みで未公開の可能性がある）
- EAS のビルド枠を使い切っている、または追加料金がかかる
- 証明書の作り直しや、規約への同意を求められた

テストを飛ばす、無効にするなどして先へ進めない。

## 1. 差分を確認する

```sh
git fetch origin main
curl -sS "https://itunes.apple.com/lookup?id=6738857654&country=jp" | jq '.results[0] | {version, currentVersionReleaseDate, releaseNotes}'
git show origin/main:app.json | grep '"version"'
git log origin/main --oneline --grep='^🔖' -3
```

直近の `🔖` コミットから `origin/main` までが、今回出す変更。PR の本文も読み、
「未確認・注意点」に残っているものは報告に書く（止まる理由にはしない）。
main に入っていない PR は含めない。

## 2. バージョンを上げる

- 機能追加があればマイナー、修正だけならパッチを上げる。ユーザーが番号を指定したらそれに従う
- 変えるのは `app.json` の `expo.version` だけ。ビルド番号は EAS が採番するので触らない
- 作業ブランチは `origin/main` の最新から始め、バージョン以外の変更を混ぜない

## 3. チェックして main に入れる

`npm ci` のあと、次をすべて通す（互いに独立なので並列でよい）。

```sh
npm run typecheck
npm run lint
npx jest --ci
npx expo export --platform ios --output-dir "$(mktemp -d)"
```

通ったら `🔖 <version>` でコミットし、作業ブランチに push してから main に fast-forward で入れる。
差分がバージョンの 1 行だけなので PR は作らない。

```sh
git push origin HEAD:main
```

force push はしない。main が進んでいて弾かれたら、手順 1 からやり直す。

## 4. ビルドしてアップロードする

HEAD が `origin/main` と同じで、作業ツリーに変更がないことを確かめてから行う。

クラウドのセッションでは、Expo のトークンは環境の設定に保存されていて、通信時にプロキシが付ける。
値は読めないので、`EXPO_TOKEN` にはダミーを入れる。Mac では `eas login` 済みなら `EXPO_TOKEN` は不要。

```sh
export EXPO_TOKEN=proxy-injected
npx eas-cli@latest whoami
npx eas-cli@latest build --profile production --platform ios --non-interactive --no-wait --auto-submit
```

- `whoami` が失敗したら、`api.expo.dev` のトークンを専用のフォームで登録してもらう。チャットには貼らせない
- `api.appstoreconnect.apple.com` に接続できず `Skipping TestFlight group setup` と出るのは無視してよい
- ビルドを二重に作らない。コマンドが途中で切れたら、`eas build:list` で始まっていないか先に見る

出力の Build ID と Submission ID（`submissions/` の後ろ）を渡して、バックグラウンドで監視する。
ビルドとアップロードで 10 分前後かかる。

```sh
bash .claude/skills/release/watch.sh <build-id> <submission-id>
```

## 5. 審査への提出を渡す

App Store Connect の画面を操作できるブラウザのツール（Claude in Chrome）があれば、下の指示文の内容を自分で行う。
なければ、指示文のバージョン・ビルド番号・リリースノートを埋めて、コードブロックで渡す。
[App Store Connect](https://appstoreconnect.apple.com/apps/6738857654) を開き、Chrome のサイドパネルの Claude に貼ってもらう。

リリースノートは、使う人に見える変化だけを `■ 画面名` と `・` の箇条書きで書く。内部の整理やドキュメントの変更は書かない。

```text
App Store Connectで「からチェキ」（App ID: 6738857654）のiOS版 <version> を審査に提出する準備をしてください。

1. iOSアプリの新しいバージョン「<version>」を作る（すでにあればそれを使う）
2. 「このバージョンの最新情報」に、下の「リリースノート」の文を入れる
3. ビルドは「<version>（<build number>）」を選ぶ。一覧に出てこなければ、処理中なので止まって教える
4. リリース方法が「自動」か確認して、違っていれば教える
5. 保存する
6. 審査に提出するボタンを押す直前で止まり、入力内容を見せて確認を取る。私がOKと言ったら提出する

上記以外の項目（スクリーンショット、価格、プライバシーなど）は変更しないでください。
規約への同意や、判断が必要な質問が出たら、答えずに私に聞いてください。

リリースノート:
<release notes>
```

## 報告

バージョン、ビルド番号、入った変更、未確認の点、残りの操作を短く伝える。
ストアに公開されたかは、手順 1 の `curl` で確かめてから言う。
