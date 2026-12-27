#!/bin/bash
# からチェキを開かずに、ヘルスケアへの記録がウィジェットまで届くかを Simulator で見る
# 使い方: scripts/widget-spike/run.sh <からチェキ.dev の .app（Release 構成・Simulator 向け）>
# 起動中の Simulator は1台だけにする。初期化した検証専用の1台で流す（許可やウィジェットの配置が済んだ端末では途中で合わなくなる）
# 画面操作に Maestro を使う。結果とスクリーンショットは out/ に出る
APP=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
APP_ID=com.h-yokoyama.karacheki.dev; SCALE=test.scale; cd "$(dirname "$0")"; OUT=$PWD/out; mkdir -p $OUT
step(){ echo; echo "===== $* ($(date +%T))"; }
shot(){ xcrun simctl io booted screenshot $OUT/$1.png >/dev/null 2>&1; }
flow(){ perl -e 'alarm shift; exec @ARGV' 120 maestro test flows/$1.yaml > $OUT/$1.log 2>&1; echo "flow $1 exit=$?"; tail -15 $OUT/$1.log; shot after-$1; }
running(){ xcrun simctl spawn booted launchctl list | grep "$APP_ID" || echo "(からチェキのプロセスなし)"; }
widget(){ G=$(xcrun simctl get_app_container booted $APP_ID groups | awk '{print $2}' | head -1)
  P=$(ls "$G"/Library/Preferences/*.plist | head -1); xcrun simctl spawn booted defaults read "${P%.plist}" __expo_widgets_WeightWidget_timeline 2>&1 | grep -E 'averageLabel|diffLabel|updatedLabel' | head -3; }
applog(){ D=$(xcrun simctl get_app_container booted $APP_ID data); python3 - "$D" "${1:-12}" <<'P'
import sys,glob,json,os,datetime
for f in glob.glob(sys.argv[1]+'/Library/Application Support/**/manifest.json',recursive=True):
  m=json.load(open(f)); v=m.get('widgetSyncLog','(キーなし)' if 'widgetSyncLog' not in m else None)
  if v is None:
    import hashlib; v=open(os.path.join(os.path.dirname(f),hashlib.md5(b'widgetSyncLog').hexdigest())).read()
  try:
    for e in json.loads(v)[:int(sys.argv[2])]:
      t=lambda x: datetime.datetime.fromtimestamp(x/1000).strftime('%T')
      print(' ',t(e['at']),e['trigger'],e['result'],'state='+e['appState'],'起動から%.1fs'%((e['at']-e['processStartedAt'])/1000),'最新の測定から%.1fs'%((e['at']-e['latestSampleAt'])/1000) if 'latestSampleAt' in e else '','err='+e['error'] if 'error' in e else '')
  except Exception as x: print(v,x)
P
}
home(){ xcrun simctl launch booted com.apple.springboard >/dev/null; }
# 休止しているか（suspended … -> 1）を healthd の記録で見る
state(){ xcrun simctl spawn booted log show --last 60s --style compact --predicate 'process=="healthd" AND category=="process_state" AND eventMessage CONTAINS "'$APP_ID'"' 2>/dev/null | grep -o 'state changed.*' | tail -1; }
# Simulator の healthd は「App のバックグラウンド更新」を常に無効とみなし、休止・終了したアプリを起こさない。
# この行が出ていれば、更新されなくてもアプリの不具合とは言えない（実機で見る）
gate(){ xcrun simctl spawn booted log show --last 50s --debug --info --style compact --predicate 'process=="healthd" AND category=="background" AND eventMessage CONTAINS "BAR is disabled for app: '$APP_ID'"' 2>/dev/null | grep -q "BAR is" && echo "※ Simulator の制約: healthd がバックグラウンド更新を無効とみなし、起動を見送った"; }
# 記録してから値が変わるまで待つ。$1=体重 $2=最大秒
record(){ B=$(widget | head -1); echo "記録前: $B"; L=$OUT/scale-$1.log; rm -f $L
  # 起動したままだと前面に出るだけで書き込まれないので、必ず起動し直す
  xcrun simctl launch --terminate-running-process --stdout=$L booted $SCALE $1; T=$(date +%s)
  for i in $(seq 1 20); do grep -q "saved=" $L 2>/dev/null && break; sleep 0.25; done
  grep "saved=true" $L || { echo "中止: 代役が体重を書けていない（アプリの結果ではない）"; cat $L; return; }
  for i in $(seq 1 $2); do N=$(widget | head -1); [ "$N" != "$B" ] && { echo "★ 更新された: $N / $(( $(date +%s)-T ))秒"; break; }; sleep 1; done
  [ "$N" = "$B" ] && echo "✗ $2秒待っても変わらない"; }

step 環境; xcodebuild -version; xcrun simctl list devices available | grep iPhone | tail -5
# 起動中の Simulator があればそれを使う。検証用に作った1台を先に起動しておけば、ほかの端末のデータに触らない
UDID=$(xcrun simctl list devices booted -j | python3 -c "import json,sys;print(next((x['udid'] for v in json.load(sys.stdin)['devices'].values() for x in v),''))")
[ -z "$UDID" ] && UDID=$(xcrun simctl list devices available -j | python3 -c "import json,sys;d=json.load(sys.stdin)['devices'];k=sorted([k for k in d if 'iOS' in k and d[k]],key=lambda k:[int(x) for x in k.split('iOS-')[1].split('-')])[-1];print(next(x['udid'] for x in d[k] if 'iPhone' in x['name']))")
xcrun simctl boot $UDID 2>/dev/null; xcrun simctl bootstatus $UDID -b | tail -1

step 体重計の代役をビルド
mkdir -p Scale.app
cat > ent.plist <<'P'
<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>application-identifier</key><string>test.scale</string><key>com.apple.developer.healthkit</key><true/></dict></plist>
P
cat > Scale.app/Info.plist <<'P'
<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>test.scale</string><key>CFBundleExecutable</key><string>Scale</string><key>CFBundleName</key><string>Scale</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1</string><key>MinimumOSVersion</key><string>17.0</string><key>UILaunchScreen</key><dict/><key>NSHealthShareUsageDescription</key><string>scale test read weight</string><key>NSHealthUpdateUsageDescription</key><string>scale test write weight</string></dict></plist>
P
xcrun -sdk iphonesimulator swiftc -parse-as-library -target $(uname -m)-apple-ios17.0-simulator Scale.swift -o Scale.app/Scale -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __entitlements -Xlinker ent.plist; echo swiftc=$?
# Simulator では権限をバイナリの __entitlements に入れる。署名側に付けると起動を拒否される
codesign -f -s - Scale.app; xcrun simctl install booted Scale.app

step からチェキを入れる; xcrun simctl install booted "$APP"; echo exit=$?
step 過去8週ぶんを書く; xcrun simctl launch booted $SCALE seed || { echo 中止: 代役が起動しない; xcrun simctl spawn booted log show --last 1m --style compact --predicate 'eventMessage CONTAINS "test.scale"' | grep -i -E 'deny|denied|invalid|entitle|fail' | tail -15; exit 0; }
sleep 4; shot scale-sheet; flow health
step からチェキ初回起動; xcrun simctl launch booted $APP_ID; sleep 6; flow onboard; sleep 8; shot home; widget; applog
[ -z "$(widget)" ] && { echo 中止: ウィジェットに値が渡っていない; exit 0; }

step ウィジェットを置く; flow widget; sleep 3; shot widget-home

step "A1: ホームに戻した直後（まだ裏で動ける時間のうち）"; xcrun simctl launch booted $APP_ID; sleep 5; home; sleep 3; state; record 60.5 30; applog; flow page; shot widget-a1
step "A2: ホームに戻して休止したあと"; sleep 30; state; record 62.5 30; applog 3; gate
step "B: プロセスを終了（強制終了ではなくOSによる終了に近い）"; PID=$(xcrun simctl spawn booted launchctl list | grep "$APP_ID" | awk '{print $1}'); echo pid=$PID; kill -9 $PID; sleep 3; running; record 50.5 30; running; applog 3; gate; flow page; shot widget-b
step 開き直したら追いつくか; B=$(widget | head -1); xcrun simctl launch booted $APP_ID; sleep 8; echo "$B →$(widget | head -1)"; applog 4; flow page; shot widget-reopen
step ライブラリのログ; xcrun simctl spawn booted log show --last 6m --info --predicate 'subsystem=="com.kingstinct.healthkit"' --style compact 2>/dev/null | tail -30
step 記録画面; xcrun simctl openurl booted karachekidev://widget-log; flow log; shot widget-log
ls ~/Library/Logs/DiagnosticReports 2>/dev/null | tail; exit 0
