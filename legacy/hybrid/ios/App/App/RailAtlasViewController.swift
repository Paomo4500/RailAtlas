import UIKit
import Capacitor
import WebKit

@objc(RailAtlasShellPlugin)
public class RailAtlasShellPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RailAtlasShellPlugin"
    public let jsName = "RailAtlasShell"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setForms", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getLayout", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "beginTransition", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "endTransition", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "completeBack", returnType: CAPPluginReturnPromise)
    ]
    weak var host: RailAtlasViewController?
    @objc func setState(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.host?.tabHost?.updateShell(active: call.getString("active") ?? "home", hidden: call.getBool("hidden") ?? false)
            self?.host?.updateRoute(route: call.getString("route") ?? "#/", previous: call.getString("previousRoute"), enabled: !(call.getBool("hidden") ?? false))
            call.resolve(["nativeBack": true, "nativeGlass": true, "bottomSafe": self?.host?.view.window?.safeAreaInsets.bottom ?? 34])
        }
    }
    @objc func setForms(_ call: CAPPluginCall) {
        let forms = call.getArray("forms", JSObject.self) ?? []
        let revision = call.getInt("revision") ?? -1
        DispatchQueue.main.async { [weak self] in
            let accepted = self?.host?.updateForms(forms, revision: revision) ?? false
            call.resolve(["accepted": accepted])
        }
    }
    @objc func getLayout(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.host?.view.layoutIfNeeded()
            call.resolve(["revision": self?.host?.layoutRevision ?? 0])
        }
    }
    @objc func beginTransition(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in self?.host?.beginTransition(); call.resolve() }
    }
    @objc func endTransition(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let host = self?.host else { call.resolve(); return }
            host.endTransition(kind: call.getString("kind") ?? "push") { call.resolve() }
        }
    }
    @objc func completeBack(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in self?.host?.completeBack(); call.resolve() }
    }
    func event(_ name: String, _ data: JSObject) { notifyListeners(name, data: data) }
}

// UITabBarController owns the actual system tab bar, including its glass, sizing and selection.
// Three lightweight hosts share one existing Capacitor bridge and one data/storage instance.
class RailAtlasTabController: UITabBarController, UITabBarControllerDelegate {
    private let content = RailAtlasViewController()
    private let ids = ["home", "compare", "favorites"]
    private var keyboardVisible = false
    private var contentHidden = false
    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .dark
        view.tintColor = .white
        tabBar.tintColor = .white
        tabBar.unselectedItemTintColor = .lightGray
        delegate = self
        let labels = ["首页", "对比", "收藏"]
        let symbols = ["house", "arrow.left.arrow.right", "bookmark"]
        viewControllers = (0..<3).map { i in
            let vc = UIViewController()
            vc.view.backgroundColor = .black
            vc.tabBarItem = UITabBarItem(title: labels[i], image: UIImage(systemName: symbols[i]), tag: i)
            return vc
        }
        content.tabHost = self
        attach(to: viewControllers![0])
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardChanged(_:)), name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardClosed), name: UIResponder.keyboardWillHideNotification, object: nil)
        NSLog("RailAtlas: system UITabBarController loaded")
    }
    private func attach(to host: UIViewController) {
        guard content.parent !== host else { return }
        content.willMove(toParent: nil)
        content.view.removeFromSuperview()
        content.removeFromParent()
        host.addChild(content)
        content.view.frame = host.view.bounds
        content.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        host.view.addSubview(content.view)
        content.didMove(toParent: host)
    }
    func tabBarController(_ tabBarController: UITabBarController, shouldSelect viewController: UIViewController) -> Bool {
        UISelectionFeedbackGenerator().selectionChanged()
        content.shell.event("select", ["id": ids[viewController.tabBarItem.tag]])
        return false // JS captures the old screen, restores the new layout, then selects the native tab.
    }
    func tabBarController(_ tabBarController: UITabBarController, didSelect viewController: UIViewController) {
        UISelectionFeedbackGenerator().selectionChanged()
        content.shell.event("select", ["id": ids[viewController.tabBarItem.tag]])
    }
    func updateShell(active: String, hidden: Bool) {
        if let index = ids.firstIndex(of: active), let host = viewControllers?[index] {
            if selectedIndex != index { selectedIndex = index }
            attach(to: host)
        }
        contentHidden = hidden
        tabBar.isHidden = hidden || keyboardVisible
    }
    @objc private func keyboardChanged(_ note: Notification) {
        guard let frame = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
        keyboardVisible = view.convert(frame, from: nil).minY < view.bounds.maxY - 100
        tabBar.isHidden = contentHidden || keyboardVisible
    }
    @objc private func keyboardClosed() { keyboardVisible = false; tabBar.isHidden = contentHidden }
    deinit { NotificationCenter.default.removeObserver(self) }
}

class RailAtlasViewController: CAPBridgeViewController, UITextFieldDelegate, UIGestureRecognizerDelegate {
    let shell = RailAtlasShellPlugin()
    weak var tabHost: RailAtlasTabController?
    private(set) var layoutRevision = 0
    private var layoutSize: CGSize = .zero
    private var layoutInsets: UIEdgeInsets = .zero
    private var controls: [String: UIView] = [:]
    private var frames: [String: CGRect] = [:]
    private var transitionSnapshot: UIView?
    private var animatingTransition = false
    private var currentRoute = "#/"
    private var previousRoute: String?
    private var backEnabled = false
    private var pageSnapshots: [String: UIView] = [:]
    private var snapshotOrder: [String] = []
    private var swipeCover: UIView?
    private var swipeFront: UIView?
    private var swipeBack: UIView?
    private var swipeProgress: CGFloat = 0
    private var swipeStartX: CGFloat = 0
    private var initialSwipeDistance: CGFloat = 0
    private lazy var edgePan: UIPanGestureRecognizer = {
        let gesture = UIPanGestureRecognizer(target: self, action: #selector(handleEdgePan(_:)))
        gesture.maximumNumberOfTouches = 1
        gesture.delegate = self
        return gesture
    }()
    private func scrollOffset() -> CGFloat {
        guard let scroll = webView?.scrollView else { return 0 }
        return scroll.contentOffset.y + scroll.adjustedContentInset.top
    }
    private var scrollObservation: NSKeyValueObservation?
    private var queryField: UISearchTextField?
    #if DEBUG
    private var overscrollEdge: String?
    #endif
    override func capacitorDidLoad() {
        shell.host = self
        bridge?.registerPluginInstance(shell)
        webView?.allowsBackForwardNavigationGestures = false
        webView?.scrollView.bounces = true
        webView?.scrollView.alwaysBounceVertical = true
        webView?.scrollView.alwaysBounceHorizontal = false
        webView?.scrollView.isDirectionalLockEnabled = true
        webView?.scrollView.decelerationRate = .normal
        tabHost?.view.addGestureRecognizer(edgePan)
        scrollObservation = webView?.scrollView.observe(\.contentOffset, options: [.new]) { [weak self] _, _ in self?.positionForms() }
    }
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        guard view.bounds.size != layoutSize || view.safeAreaInsets != layoutInsets else { return }
        layoutSize = view.bounds.size
        layoutInsets = view.safeAreaInsets
        layoutRevision += 1
        if swipeCover != nil { completeBack() }
        pageSnapshots.removeAll()
        snapshotOrder.removeAll()
        // A web measurement from the previous safe area must never appear in the new layout.
        controls.values.forEach { $0.isHidden = true }
        shell.event("layout", ["revision": layoutRevision])
    }
    private func glassSearch(id: String) -> UIView {
        let effect: UIVisualEffect
        if #available(iOS 26.0, *) {
            let glass = UIGlassEffect(style: .clear)
            glass.tintColor = UIColor.black.withAlphaComponent(0.12)
            effect = glass
        }
        else { effect = UIBlurEffect(style: .systemThinMaterialDark) }
        let container = UIVisualEffectView(effect: effect)
        if #available(iOS 26.0, *) { container.cornerConfiguration = .capsule() }
        else { container.layer.cornerRadius = 28; container.clipsToBounds = true }
        let field = UISearchTextField()
        field.accessibilityIdentifier = id
        field.placeholder = "搜索车型、制造商、运营商"
        field.backgroundColor = .clear
        field.borderStyle = .none
        field.textColor = .white
        field.font = .systemFont(ofSize: 16)
        field.returnKeyType = .search
        field.clearButtonMode = .whileEditing
        field.delegate = self
        field.addTarget(self, action: #selector(queryChanged(_:)), for: .editingChanged)
        field.translatesAutoresizingMaskIntoConstraints = false
        container.contentView.addSubview(field)
        NSLayoutConstraint.activate([
            field.leadingAnchor.constraint(equalTo: container.contentView.leadingAnchor, constant: 14),
            field.trailingAnchor.constraint(equalTo: container.contentView.trailingAnchor, constant: -14),
            field.topAnchor.constraint(equalTo: container.contentView.topAnchor, constant: 6),
            field.bottomAnchor.constraint(equalTo: container.contentView.bottomAnchor, constant: -6)
        ])
        queryField = field
        return container
    }
    @discardableResult
    func updateForms(_ forms: [JSObject], revision: Int) -> Bool {
        guard revision == layoutRevision else { return false }
        let valid = Set(forms.compactMap { $0["id"] as? String })
        for id in Array(controls.keys) where !valid.contains(id) {
            controls[id]?.endEditing(true)
            controls.removeValue(forKey: id)?.removeFromSuperview()
            frames.removeValue(forKey: id)
        }
        for form in forms {
            guard let id = form["id"] as? String, let rect = form["rect"] as? JSObject,
                  let x = rect["x"] as? Double, let y = rect["y"] as? Double,
                  let w = rect["width"] as? Double, let h = rect["height"] as? Double else { continue }
            let control: UIView
            if let existing = controls[id] { control = existing }
            else {
                control = (id == "query" || id == "compareQuery") ? glassSearch(id: id) : UIButton(type: .system)
                control.overrideUserInterfaceStyle = .dark
                controls[id] = control
                tabHost?.view.addSubview(control)
            }
            frames[id] = CGRect(x: x, y: y, width: w, height: h)
            control.isHidden = form["hidden"] as? Bool ?? false
            if id == "query" || id == "compareQuery" {
                queryField?.placeholder = form["placeholder"] as? String ?? "搜索车型、制造商、运营商"
                if queryField?.isFirstResponder != true { queryField?.text = form["value"] as? String ?? "" }
            } else if let button = control as? UIButton {
                var config: UIButton.Configuration
                if #available(iOS 26.0, *) { config = .clearGlass() }
                else { config = .gray() }
                config.cornerStyle = .capsule
                config.baseForegroundColor = .white
                config.title = form["label"] as? String
                config.image = UIImage(systemName: "chevron.down")
                config.preferredSymbolConfigurationForImage = UIImage.SymbolConfiguration(pointSize: 9, weight: .semibold)
                config.imagePlacement = .trailing
                config.imagePadding = 5
                config.titleLineBreakMode = .byTruncatingTail
                config.contentInsets = NSDirectionalEdgeInsets(top: 8, leading: 12, bottom: 8, trailing: 12)
                config.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { incoming in
                    var out = incoming; out.font = .systemFont(ofSize: 12); return out
                }
                button.configuration = config
                let options = form["options"] as? [JSObject] ?? []
                button.menu = UIMenu(children: options.map { option in
                    let value = option["value"] as? String ?? ""
                    return UIAction(title: option["label"] as? String ?? "", state: option["selected"] as? Bool == true ? .on : .off) { [weak self] _ in
                        UISelectionFeedbackGenerator().selectionChanged()
                        self?.shell.event("form", ["id": id, "value": value])
                    }
                })
                button.showsMenuAsPrimaryAction = true
            }
        }
        positionForms()
        if let snapshot = transitionSnapshot { tabHost?.view.bringSubviewToFront(snapshot) }
        if let cover = swipeCover { tabHost?.view.bringSubviewToFront(cover) }
        return true
    }
    private func positionForms() {
        guard !animatingTransition else { return }
        let offset = scrollOffset()
        #if DEBUG
        if let scroll = webView?.scrollView {
            let maximum = max(0, scroll.contentSize.height - scroll.bounds.height + scroll.adjustedContentInset.top + scroll.adjustedContentInset.bottom)
            let edge: String? = offset < -5 ? "top" : offset > maximum + 5 ? "bottom" : nil
            if let edge = edge, edge != overscrollEdge { NSLog("RailAtlas native rubber band: %@", edge) }
            overscrollEdge = edge
        }
        #endif
        for (id, control) in controls {
            guard var frame = frames[id] else { continue }
            frame.origin.y -= offset
            control.frame = view.convert(frame, to: tabHost?.view)
        }
    }
    func updateRoute(route: String, previous: String?, enabled: Bool) {
        currentRoute = route
        previousRoute = previous
        backEnabled = enabled && previous != nil
    }
    private func capturePage() -> UIView? {
        guard let root = tabHost?.view, let image = root.snapshotView(afterScreenUpdates: false) else { return nil }
        let snapshot = UIView(frame: root.bounds)
        snapshot.isUserInteractionEnabled = false
        snapshot.clipsToBounds = true
        snapshot.backgroundColor = .black
        if let bar = tabHost?.tabBar, !bar.isHidden {
            snapshot.frame.size.height = bar.convert(bar.bounds, to: root).minY
        }
        image.frame = root.bounds
        snapshot.addSubview(image)
        return snapshot
    }
    private func cachePage(_ snapshot: UIView, route: String) {
        pageSnapshots[route] = snapshot
        snapshotOrder.removeAll { $0 == route }
        snapshotOrder.append(route)
        while snapshotOrder.count > 8 { pageSnapshots.removeValue(forKey: snapshotOrder.removeFirst()) }
    }
    func beginTransition() {
        transitionSnapshot?.removeFromSuperview()
        guard swipeCover == nil, let snapshot = capturePage() else { return }
        tabHost?.view.endEditing(true)
        cachePage(snapshot, route: currentRoute)
        tabHost?.view.addSubview(snapshot)
        transitionSnapshot = snapshot
    }
    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
        // WebKit's touch-delivery recognizer must not suppress the native page pan.
        return gestureRecognizer === edgePan || other === edgePan
    }
    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        guard gestureRecognizer === edgePan, backEnabled, !animatingTransition, transitionSnapshot == nil, swipeCover == nil else { return false }
        let velocity = edgePan.velocity(in: tabHost?.view)
        let startX = edgePan.location(in: tabHost?.view).x - edgePan.translation(in: tabHost?.view).x
        let allowed = startX <= 26 && velocity.x > abs(velocity.y) && tabHost?.tabBar.isHidden == false
        if allowed {
            swipeStartX = startX
            initialSwipeDistance = edgePan.translation(in: tabHost?.view).x
        }
        return allowed
    }
    @objc private func handleEdgePan(_ gesture: UIPanGestureRecognizer) {
        guard let root = tabHost?.view else { return }
        switch gesture.state {
        case .began:
            guard let front = capturePage() else { return }
            // Cold deep links may not have a cached page. Still move the entire outgoing page.
            let back = previousRoute.flatMap { pageSnapshots[$0] } ?? UIView(frame: front.bounds)
            back.alpha = 1
            back.transform = .identity
            let cover = UIView(frame: front.frame)
            cover.clipsToBounds = true
            cover.backgroundColor = .black
            cover.addSubview(back)
            cover.addSubview(front)
            root.addSubview(cover)
            swipeCover = cover; swipeFront = front; swipeBack = back
            tabHost?.tabBar.isUserInteractionEnabled = false
            front.layer.shadowColor = UIColor.black.cgColor
            front.layer.shadowOpacity = 0.3
            front.layer.shadowRadius = 12
            front.layer.shadowPath = UIBezierPath(rect: front.bounds).cgPath
            front.clipsToBounds = false
            positionSwipe(progress: initialSwipeDistance / max(root.bounds.width, 1))
            NSLog("RailAtlas native back: began")
        case .changed:
            positionSwipe(progress: (gesture.location(in: root).x - swipeStartX) / max(root.bounds.width, 1))
        case .ended, .cancelled, .failed:
            guard let cover = swipeCover else { return }
            // UIPan can clear translation on touch-up; retain the last rendered progress.
            let velocity = gesture.velocity(in: root).x
            let distance = swipeProgress * root.bounds.width
            let finish = gesture.state == .ended && velocity > -250 &&
                (distance >= min(72, max(48, root.bounds.width * 0.16)) || (velocity > 650 && distance > 20))
            let remaining = finish ? 1 - swipeProgress : swipeProgress
            let duration = UIAccessibility.isReduceMotionEnabled ? 0.12 : min(0.34, max(0.16, Double(remaining) * 0.32))
            UIView.animate(withDuration: duration, delay: 0, usingSpringWithDamping: 1,
                           initialSpringVelocity: min(4, abs(velocity) / max(remaining * root.bounds.width, 1)),
                           options: [.beginFromCurrentState, .allowUserInteraction]) {
                self.positionSwipe(progress: finish ? 1 : 0)
            } completion: { _ in
                guard self.swipeCover === cover else { return }
                if finish {
                    // Keep the revealed page covering the old DOM until JS restores route, scroll and controls.
                    self.shell.event("back", [:])
                    NSLog("RailAtlas native back: committed")
                } else {
                    self.completeBack()
                    NSLog("RailAtlas native back: cancelled")
                }
            }
        default: break
        }
    }
    private func positionSwipe(progress: CGFloat) {
        swipeProgress = min(1, max(0, progress))
        let width = swipeCover?.bounds.width ?? 0
        swipeFront?.transform = CGAffineTransform(translationX: width * swipeProgress, y: 0)
        swipeBack?.transform = CGAffineTransform(translationX: UIAccessibility.isReduceMotionEnabled ? 0 : -width * 0.22 * (1 - swipeProgress), y: 0)
    }
    func completeBack() {
        swipeCover?.removeFromSuperview()
        swipeBack?.removeFromSuperview()
        swipeBack?.transform = .identity
        swipeFront = nil; swipeBack = nil; swipeCover = nil
        tabHost?.tabBar.isUserInteractionEnabled = true
        positionForms()
    }
    func endTransition(kind: String, completion: @escaping () -> Void) {
        let old = transitionSnapshot
        transitionSnapshot = nil
        animatingTransition = true
        let reduce = UIAccessibility.isReduceMotionEnabled
        let push = kind == "push" || kind == "card"
        let back = kind == "back"
        let transform: CGAffineTransform = reduce ? .identity :
            push ? CGAffineTransform(translationX: kind == "card" ? 18 : 28, y: kind == "card" ? 10 : 0).scaledBy(x: kind == "card" ? 0.985 : 1, y: kind == "card" ? 0.985 : 1) :
            back ? CGAffineTransform(translationX: -24, y: 0) : .identity
        let moving = [view!] + Array(controls.values)
        for item in moving { item.transform = transform; item.alpha = reduce || kind == "tab" ? 0.7 : 1 }
        UIView.animate(withDuration: reduce ? 0.14 : kind == "tab" || kind == "variant" ? 0.26 : 0.34,
                       delay: 0, options: [.curveEaseInOut, .beginFromCurrentState]) {
            for item in moving { item.transform = .identity; item.alpha = 1 }
            old?.alpha = 0
            if !reduce { old?.transform = back ? CGAffineTransform(translationX: 100, y: 0) : push ? CGAffineTransform(scaleX: 0.98, y: 0.98) : .identity }
        } completion: { _ in
            old?.removeFromSuperview()
            old?.transform = .identity
            old?.alpha = 1
            self.animatingTransition = false
            self.positionForms()
            completion()
        }
    }
    @objc private func queryChanged(_ field: UITextField) { shell.event("form", ["id": field.accessibilityIdentifier ?? "query", "value": field.text ?? "", "submit": false]) }
    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        textField.resignFirstResponder()
        shell.event("form", ["id": textField.accessibilityIdentifier ?? "query", "value": textField.text ?? "", "submit": true])
        return true
    }
}
