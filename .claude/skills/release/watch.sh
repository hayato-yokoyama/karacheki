#!/usr/bin/env bash
# EAS のビルドとアップロードが終わるまで待ち、状態が変わるたびに 1 行出す。
# 両方成功なら 0、失敗・取り消しは 1、確認できなければ 2 で終わる。
set -u

if [ $# -ne 2 ]; then
	echo "usage: watch.sh <build-id> <submission-id>" >&2
	exit 2
fi

query=$(jq -n --arg b "$1" --arg s "$2" '{
	query: "query($b: ID!, $s: ID!) { builds { byId(buildId: $b) { status error { message } } } submissions { byId(submissionId: $s) { status error { message } } } }",
	variables: {b: $b, s: $s}
}')

prev=
fails=0
while :; do
	res=$(curl -sS -m 30 https://api.expo.dev/graphql \
		-H 'content-type: application/json' \
		-H "Authorization: Bearer ${EXPO_TOKEN:-proxy-injected}" \
		-d "$query")
	build=$(jq -r '.data.builds.byId.status // empty' <<<"$res" 2>/dev/null)
	submission=$(jq -r '.data.submissions.byId.status // empty' <<<"$res" 2>/dev/null)

	if [ -z "$build" ] || [ -z "$submission" ]; then
		# 一時的な通信エラーで監視をやめないよう、続けて失敗したときだけ諦める
		fails=$((fails + 1))
		if [ "$fails" -ge 5 ]; then
			echo "状態を取得できない: $res" >&2
			exit 2
		fi
		sleep 10
		continue
	fi
	fails=0

	now="build=$build submission=$submission"
	if [ "$now" != "$prev" ]; then
		echo "$(date -u +%H:%M:%SZ) $now"
		prev=$now
	fi

	case "$build:$submission" in
	FINISHED:FINISHED) exit 0 ;;
	ERRORED:* | CANCELED:* | *:ERRORED | *:CANCELED)
		jq -c '.data | {build: .builds.byId.error, submission: .submissions.byId.error}' <<<"$res"
		exit 1
		;;
	esac
	sleep 30
done
