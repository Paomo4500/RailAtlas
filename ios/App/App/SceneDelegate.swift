import UIKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene:UIScene,willConnectTo session:UISceneSession,options connectionOptions:UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else {return}
        window = UIWindow(windowScene:windowScene)
        window?.overrideUserInterfaceStyle = .dark
        do {window?.rootViewController = NativeAtlasTabs(state:try AtlasAppState())}
        catch {
            let controller = UIViewController(); controller.view.backgroundColor = .black
            let label = UILabel(); label.text = "暂时无法打开 RailAtlas\n\n" + error.localizedDescription + "\n\n请保留 App 数据，重新打开。"; label.numberOfLines = 0; label.textColor = .white; label.textAlignment = .center; label.translatesAutoresizingMaskIntoConstraints = false
            controller.view.addSubview(label)
            NSLayoutConstraint.activate([label.leadingAnchor.constraint(equalTo:controller.view.safeAreaLayoutGuide.leadingAnchor,constant:28),label.trailingAnchor.constraint(equalTo:controller.view.safeAreaLayoutGuide.trailingAnchor,constant:-28),label.centerYAnchor.constraint(equalTo:controller.view.centerYAnchor)])
            window?.rootViewController = controller
            NSLog("RailAtlas native startup error: %@",error.localizedDescription)
        }
        window?.makeKeyAndVisible()
        for context in connectionOptions.urlContexts {(window?.rootViewController as? NativeAtlasTabs)?.open(context.url)}
    }
    func sceneDidBecomeActive(_ scene:UIScene) {
        guard let tabs = window?.rootViewController as? NativeAtlasTabs else {return}
        Task {await tabs.state.checkForUpdates()}
    }
    func scene(_ scene:UIScene,openURLContexts contexts:Set<UIOpenURLContext>) {for context in contexts {(window?.rootViewController as? NativeAtlasTabs)?.open(context.url)}}
}
