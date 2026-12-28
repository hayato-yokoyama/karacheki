
// ここから下は widgets/ios/WeightWidgetExtras.swift の内容。
// expo-widgets だけでは作れないものを足す（plugins/withWeightWidgetExtras.js がビルド時に書き足す）
import Charts
internal import ExpoUI

/// 色合い調整のときに、選ばれた色を乗せる印。expo-widgets に無いので自分で登録する
private struct WidgetAccentableModifier: ViewModifier {
  func body(content: Content) -> some View {
    content.widgetAccentable()
  }
}

/// 一度もアプリを開いていないと渡された表示が 1 件も無く、ウィジェットが真っ白になる。
/// その場合だけ、値の無い表示を 1 件返して案内文を出す
struct WeightWidgetProvider: TimelineProvider {
  typealias Entry = WidgetsTimelineEntry
  private let base: WidgetsTimelineProvider

  init(name: String) {
    base = WidgetsTimelineProvider(name: name)
    ViewModifierRegistry.register("widgetAccentable") { _, _, _ in WidgetAccentableModifier() }
  }

  func placeholder(in context: Context) -> Entry {
    base.placeholder(in: context)
  }

  func getSnapshot(in context: Context, completion: @escaping @Sendable (Entry) -> Void) {
    base.getSnapshot(in: context, completion: completion)
  }

  func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<Entry>) -> Void) {
    let empty = base.placeholder(in: context)
    base.getTimeline(in: context) { timeline in
      // 値が渡されればアプリが描き直しを頼むので、自分からは取り直さない
      completion(timeline.entries.isEmpty ? Timeline(entries: [empty], policy: .never) : timeline)
    }
  }
}

struct WeightWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: WidgetsTimelineEntry

  var body: some View {
    if let props = entry.props {
      if family == .systemMedium {
        HStack(spacing: 16) {
          // 左は小サイズと同じもの（widgets/weightWidget.tsx）
          WidgetsEntryView(entry: entry).frame(width: 126)
          WeeklyAverageChart(points: WeeklyPoint.parse(props["points"]))
        }
      } else {
        WidgetsEntryView(entry: entry)
      }
    } else {
      NeverOpenedView()
    }
  }
}

/// 一度もアプリを開いていないときの案内
private struct NeverOpenedView: View {
  @Environment(\.colorScheme) private var colorScheme

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("今週の平均")
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(.white.opacity(0.88))
      Spacer(minLength: 0)
      Text("アプリを開くと\n週平均が表示されます")
        .font(.system(size: 12, weight: .semibold))
        .lineSpacing(3)
        .minimumScaleFactor(0.85)
        .foregroundStyle(.white)
        .widgetAccentable()
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .modifier(WidgetGradient(isDark: colorScheme == .dark))
  }
}

/// 地の色。widgets/weightWidget.tsx の background とそろえる
private struct WidgetGradient: ViewModifier {
  let isDark: Bool

  func body(content: Content) -> some View {
    let hex: [UInt32] = isDark ? [0x0A4E96, 0x083F7C, 0x06325F] : [0x0D5FB5, 0x0A56A6, 0x084C93]
    let gradient = LinearGradient(
      colors: hex.map {
        Color(
          red: Double($0 >> 16 & 0xFF) / 255, green: Double($0 >> 8 & 0xFF) / 255,
          blue: Double($0 & 0xFF) / 255)
      },
      startPoint: UnitPoint(x: 0.41, y: 0), endPoint: UnitPoint(x: 0.59, y: 1))
    if #available(iOS 17.0, *) {
      content.containerBackground(gradient, for: .widget)
    } else {
      content.padding().background(gradient)
    }
  }
}

private struct WeeklyPoint: Identifiable {
  /// 週の位置。0 が 7 週前、7 が今週
  let week: Int
  let average: Double
  /// 測定のある週が続くまとまり。間が空いたら番号を変えて、線をつなげない
  let segment: Int
  var id: Int { week }

  static func parse(_ value: Any?) -> [WeeklyPoint] {
    var result: [WeeklyPoint] = []
    for item in value as? [[String: Any]] ?? [] {
      guard let week = (item["week"] as? NSNumber)?.intValue,
        let average = (item["average"] as? NSNumber)?.doubleValue
      else { continue }
      let last = result.last
      let segment = last.map { $0.week + 1 == week ? $0.segment : $0.segment + 1 } ?? 0
      result.append(WeeklyPoint(week: week, average: average, segment: segment))
    }
    return result
  }
}

/// 中サイズの右側。直近 8 週の週平均
private struct WeeklyAverageChart: View {
  let points: [WeeklyPoint]

  /// 線と丸が切れないよう上下を空ける。増減が無ければ真ん中に水平な線を引く
  private var domain: ClosedRange<Double> {
    let values = points.map(\.average)
    guard let min = values.min(), let max = values.max() else { return 0...1 }
    let span = max - min
    return span == 0 ? (min - 1)...(max + 1) : (min - span * 0.14)...(max + span * 0.08)
  }

  /// 前後の週とつながらない点。線にならないので丸で描く
  private var isolated: [WeeklyPoint] {
    points.filter { point in points.filter { $0.segment == point.segment }.count == 1 }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("直近8週")
        .font(.system(size: 11, weight: .semibold))
        .foregroundStyle(.white.opacity(0.88))
      Chart {
        // 測定のない週があるときは、塗りが途中で切れて柱に見えるので塗らない
        ForEach(points.count == 8 ? points : []) { point in
          AreaMark(
            x: .value("週", point.week), yStart: .value("下端", domain.lowerBound),
            yEnd: .value("平均", point.average), series: .value("区間", point.segment)
          )
          .foregroundStyle(
            LinearGradient(
              colors: [.white.opacity(0.18), .white.opacity(0)], startPoint: .top, endPoint: .bottom))
        }
        ForEach(points) { point in
          LineMark(
            x: .value("週", point.week), y: .value("平均", point.average),
            series: .value("区間", point.segment)
          )
          .foregroundStyle(.white)
          .lineStyle(StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
        }
        ForEach(isolated) { point in
          PointMark(x: .value("週", point.week), y: .value("平均", point.average))
            .foregroundStyle(.white)
            .symbolSize(20)
        }
        if let last = points.last {
          // symbolSize は面積。半径 8pt の輪と 4.5pt の点になる
          PointMark(x: .value("週", last.week), y: .value("平均", last.average))
            .foregroundStyle(.white.opacity(0.25))
            .symbolSize(201)
          PointMark(x: .value("週", last.week), y: .value("平均", last.average))
            .foregroundStyle(.white)
            .symbolSize(64)
        }
      }
      .chartXScale(domain: 0...7, range: .plotDimension(padding: 8))
      .chartYScale(domain: domain)
      .chartXAxis(.hidden)
      .chartYAxis(.hidden)
      .chartLegend(.hidden)
      .widgetAccentable()
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("直近8週の週平均の推移")
    }
  }
}
