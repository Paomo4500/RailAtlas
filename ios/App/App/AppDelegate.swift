import UIKit

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application:UIApplication,didFinishLaunchingWithOptions launchOptions:[UIApplication.LaunchOptionsKey:Any]?) -> Bool {
        URLCache.shared = URLCache(memoryCapacity:32 * 1024 * 1024,diskCapacity:200 * 1024 * 1024,diskPath:"RailAtlasPhotos")
        return true
    }
    func application(_ application:UIApplication,configurationForConnecting session:UISceneSession,options:UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name:"Default Configuration",sessionRole:session.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }
}
