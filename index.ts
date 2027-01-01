// 体重の同期（ウィジェットと通知）を画面の描画より先に始める。
// 体重が入って iOS に裏で起こされたときは画面が描かれるとは限らないため、
// app/_layout.tsx ではなくエントリーで読み込む
import "./services/weightSyncService";
import "expo-router/entry";
