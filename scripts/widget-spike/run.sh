#!/bin/bash
# からチェキを開かずに、ヘルスケアへの記録がウィジェットまで届くかを Simulator で見る
# 使い方: scripts/widget-spike/run.sh <からチェキ.dev の .app（Release 構成・Simulator 向け）>
# 画面操作に Maestro を使う。結果とスクリーンショットは out/ に出る
APP=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
APP_ID=com.h-yokoyama.karacheki.dev; SCALE=test.scale; cd "$(dirname "$0")"; OUT=$PWD/out; mkdir -p $OUT
step(){ echo; echo "===== $* ($(date +%T))"; }
shot(){ xcrun simctl io booted screenshot $OUT/$1.png >/dev/null 2>&1; }
flow(){ perl -e 'alarm shift; exec @ARGV' 120 maestro test flows/$1.yaml > $OUT/$1.log 2>&1; echo "flow $1 exit=$?"; tail -15 $OUT/$1.log; shot after-$1; }
running(){ xcrun simctl spawn booted launchctl list | grep "$APP_ID" || echo "(からチェキのプロセスなし)"; }
widget(){ G=$(xcrun simctl get_app_container booted $APP_ID groups | awk '{print $2}' | head -1)
  P=$(ls "$G"/Library/Preferences/*.plist | head -1); xcrun simctl spawn booted defaults read "${P%.plist}" __expo_widgets_WeightWidget_timeline 2>&1 | grep -E 'averageLabel|diffLabel|updatedLabel' | head -3; }
applog(){ D=$(xcrun simctl get_app_container booted $APP_ID data); python3 - "$D" <<'P'
import sys,glob,json,os,datetime
for f in glob.glob(sys.argv[1]+'/Library/Application Support/**/manifest.json',recursive=True):
  m=json.load(open(f)); v=m.get('widgetSyncLog','(キーなし)' if 'widgetSyncLog' not in m else None)
  if v is None:
    import hashlib; v=open(os.path.join(os.path.dirname(f),hashlib.md5(b'widgetSyncLog').hexdigest())).read()
  try:
    for e in json.loads(v)[:12]:
      t=lambda x: datetime.datetime.fromtimestamp(x/1000).strftime('%T')
      print(' ',t(e['at']),e['trigger'],e['result'],'state='+e['appState'],'起動から%.1fs'%((e['at']-e['processStartedAt'])/1000),'測定='+t(e['latestSampleAt']) if 'latestSampleAt' in e else '','err='+e['error'] if 'error' in e else '')
  except Exception as x: print(v,x)
P
}
# 記録してから値が変わるまで待つ。$1=体重 $2=最大秒
record(){ B=$(widget | head -1); echo "記録前: $B"; L=$OUT/scale-$1.log; rm -f $L
  # 起動したままだと前面に出るだけで書き込まれないので、必ず起動し直す
  xcrun simctl launch --terminate-running-process --stdout=$L booted $SCALE $1; T=$(date +%s); sleep 2
  grep -q "saved=true" $L && cat $L || { echo "中止: 代役が体重を書けていない（アプリの結果ではない）"; cat $L; return; }
  for i in $(seq 1 $2); do N=$(widget | head -1); [ "$N" != "$B" ] && { echo "★ 更新された: $N / $(( $(date +%s)-T ))秒"; break; }; sleep 1; done
  [ "$N" = "$B" ] && echo "✗ $2秒待っても変わらない"; }

step 環境; xcodebuild -version; xcrun simctl list devices available | grep iPhone | tail -5
UDID=$(xcrun simctl list devices available -j | python3 -c "import json,sys;d=json.load(sys.stdin)['devices'];k=sorted([k for k in d if 'iOS' in k and d[k]],key=lambda k:[int(x) for x in k.split('iOS-')[1].split('-')])[-1];print(next(x['udid'] for x in d[k] if 'iPhone' in x['name']))")
xcrun simctl boot $UDID; xcrun simctl bootstatus $UDID -b | tail -1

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

step "A: ホームに戻しただけ"; running; record 60.5 60; applog
step "B: プロセスを終了（強制終了ではなくOSによる終了に近い）"; PID=$(xcrun simctl spawn booted launchctl list | grep "$APP_ID" | awk '{print $1}'); echo pid=$PID; kill -9 $PID; sleep 3; running; record 50.5 90; running; applog
step ライブラリのログ; xcrun simctl spawn booted log show --last 6m --info --predicate 'subsystem=="com.kingstinct.healthkit"' --style compact | tail -30
step ウィジェットを置く; flow widget; sleep 3; shot widget-home
step 記録画面; xcrun simctl openurl booted karachekidev://widget-log; sleep 4; shot widget-log
xcrun simctl spawn booted log show --last 8m --predicate 'process CONTAINS "ExpoWidgets"' --style compact | grep -i -E 'expo|error|crash' | tail -15
ls ~/Library/Logs/DiagnosticReports 2>/dev/null | tail; exit 0
