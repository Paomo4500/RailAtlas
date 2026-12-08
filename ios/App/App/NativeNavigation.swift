import UIKit
import SwiftUI

// UIKit owns every push, interactive pop, navigation bar and bottom-bar transition.
// Each tab keeps its own real navigation stack. There is no DOM or screenshot navigation.
@MainActor
final class NativeAtlasTabs: UITabBarController, UINavigationControllerDelegate {
    let state: AtlasAppState
    init(state: AtlasAppState) { self.state = state; super.init(nibName:nil,bundle:nil) }
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }
    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .dark
        view.backgroundColor = .black
        view.tintColor = .white
        tabBar.tintColor = .white
        tabBar.unselectedItemTintColor = .gray
        let destinations: [(AtlasDestination,String,String)] = [(.home,"首页","house"),(.compare,"对比","arrow.left.arrow.right"),(.favorites,"收藏","bookmark")]
        viewControllers = destinations.map { destination,title,symbol in
            let router = AtlasRouter(state:state)
            let host = AtlasHostingController(rootView:AtlasRootScreen(state:state,router:router,destination:destination))
            host.title = destination == .home ? "RailAtlas" : destination == .favorites ? "我的收藏" : title
            host.navigationItem.largeTitleDisplayMode = .never
            host.navigationItem.backButtonTitle = "返回"
            let navigation = UINavigationController(rootViewController:host)
            if destination == .home {
                navigation.delegate = self
                navigation.setNavigationBarHidden(true, animated:false)
            }
            navigation.view.backgroundColor = .black
            navigation.navigationBar.prefersLargeTitles = false
            navigation.navigationBar.tintColor = .white
            let appearance = UINavigationBarAppearance()
            appearance.configureWithOpaqueBackground()
            appearance.backgroundColor = .black
            appearance.backgroundEffect = nil
            appearance.shadowColor = .clear
            appearance.titleTextAttributes = [.foregroundColor:UIColor.white]
            appearance.largeTitleTextAttributes = [.foregroundColor:UIColor.white]
            navigation.navigationBar.standardAppearance = appearance
            navigation.navigationBar.scrollEdgeAppearance = appearance
            navigation.navigationBar.compactAppearance = appearance
            navigation.navigationBar.compactScrollEdgeAppearance = appearance
            navigation.tabBarItem = UITabBarItem(title:title,image:UIImage(systemName:symbol),selectedImage:UIImage(systemName:symbol + (symbol == "house" || symbol == "bookmark" ? ".fill" : "")))
            router.navigation = navigation
            return navigation
        }
        NSLog("RailAtlas native UI: UIKit navigation and SwiftUI screens loaded; no WebView")
    }
    func navigationController(_ navigationController: UINavigationController, willShow viewController: UIViewController, animated: Bool) {
        navigationController.setNavigationBarHidden(viewController === navigationController.viewControllers.first, animated:animated)
    }
    func open(_ url: URL) {
        guard url.scheme == "railatlas", url.host == "vehicle", let id = url.pathComponents.last, state.catalog.byID[id] != nil,
              let navigation = selectedViewController as? UINavigationController else { return }
        AtlasRouter(state:state,navigation:navigation).showVehicle(id)
    }
}
enum AtlasDestination { case home, compare, favorites }
@MainActor
final class AtlasRouter {
    let state: AtlasAppState
    weak var navigation: UINavigationController?
    init(state: AtlasAppState,navigation:UINavigationController? = nil) { self.state = state; self.navigation = navigation }
    func updateTitle(_ title:String) {navigation?.topViewController?.title = title}
    func showVehicle(_ id: String) {
        guard let vehicle = state.catalog.byID[id] else { return }
        let host = AtlasHostingController(rootView:AtlasDetailScreen(state:state,router:self,initialID:id))
        host.title = vehicle.code
        host.navigationItem.largeTitleDisplayMode = .never
        host.navigationItem.backButtonTitle = "返回"
        // The system animates the whole detail and its bottom-bar transition as one navigation operation.
        host.hidesBottomBarWhenPushed = true
        navigation?.pushViewController(host,animated:true)
    }
}
final class AtlasHostingController<Content: View>: UIHostingController<Content> {
    override func viewDidLoad() { super.viewDidLoad(); view.backgroundColor = .black; overrideUserInterfaceStyle = .dark }
}
