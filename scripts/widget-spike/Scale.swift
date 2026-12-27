import HealthKit
import UIKit

// 体重計アプリの代役。起動引数の体重をヘルスケアに書く。seed なら過去8週ぶんを書く
@main class App: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  let label = UILabel()
  let store = HKHealthStore()
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    let vc = UIViewController(); vc.view.backgroundColor = .white
    label.frame = vc.view.bounds; label.textAlignment = .center; label.text = "WAITING"; vc.view.addSubview(label)
    window!.rootViewController = vc; window!.makeKeyAndVisible()
    let type = HKQuantityType(.bodyMass), arg = CommandLine.arguments.dropFirst().first ?? "seed"
    store.requestAuthorization(toShare: [type], read: []) { ok, err in
      func s(_ kg: Double, _ d: Date) -> HKQuantitySample { HKQuantitySample(type: type, quantity: .init(unit: .gramUnit(with: .kilo), doubleValue: kg), start: d, end: d) }
      var xs: [HKQuantitySample] = []
      if let kg = Double(arg) { xs = [s(kg, Date())] }
      else { for d in stride(from: 54, through: 1, by: -2) { xs.append(s(70 + Double(d) * 0.04, Date().addingTimeInterval(-86400 * Double(d)))) } }
      self.store.save(xs) { ok, err in
        print("SCALE saved=\(ok) arg=\(arg) err=\(String(describing: err))"); fflush(stdout)
        DispatchQueue.main.async { self.label.text = ok ? "SAVED \(arg)" : "ERROR \(String(describing: err))" }
      }
    }
    return true
  }
}
