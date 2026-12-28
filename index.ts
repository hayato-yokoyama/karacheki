// ウィジェットの同期を画面の描画より先に始める。
// 体重が入って iOS に裏で起こされたときは画面が描かれるとは限らないため、
// app/_layout.tsx ではなくエントリーで読み込む
import "./services/weightWidgetService";
import "expo-router/entry";
