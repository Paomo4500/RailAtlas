import Foundation
import SwiftUI
import CryptoKit
import ImageIO

@MainActor
final class AtlasAppState: ObservableObject {
    @Published private(set) var catalog: AtlasCatalog
    @Published private(set) var favorites: [AtlasFavorite]
    @Published private(set) var comparisons: [String]
    @Published var message: String?
    @Published private(set) var refreshing = false
    private let preferences: AtlasPreferences
    private let cacheURL: URL
    private var dataHash: String
    private var lastCheck = Date.distantPast
    init(bundle: Bundle = .main, defaults: UserDefaults = .standard) throws {
        guard let url = bundle.url(forResource:"catalog",withExtension:"json",subdirectory:"NativeData") else { throw AtlasError.invalidCatalog }
        let bundledData = try Data(contentsOf:url)
        let bundled = try AtlasCatalog(data:bundledData)
        var selectedData = bundledData
        let directory = try FileManager.default.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:true).appendingPathComponent("RailAtlas",isDirectory:true)
        try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true)
        cacheURL = directory.appendingPathComponent("catalog.json")
        let chosen: AtlasCatalog
        if let data = try? Data(contentsOf:cacheURL), let cached = try? AtlasCatalog(data:data), Set(bundled.byID.keys).isSubset(of:Set(cached.byID.keys)) { chosen = cached; selectedData = data }
        else { chosen = bundled }
        dataHash = SHA256.hash(data:selectedData).map {String(format:"%02x",$0)}.joined()
        catalog = chosen
        preferences = try AtlasPreferences(defaults:defaults,catalog:chosen)
        favorites = preferences.favorites
        comparisons = preferences.comparisons
    }
    func toggleFavorite(_ id: String) {
        do { try preferences.toggleFavorite(id); favorites = preferences.favorites }
        catch { message = error.localizedDescription }
    }
    func toggleComparison(_ id: String) {
        if !comparisons.contains(id) && comparisons.count >= 3 { message = "最多同时对比 3 款车型，请先移除一款。"; return }
        do { try preferences.toggleComparison(id); comparisons = preferences.comparisons }
        catch { message = error.localizedDescription }
    }
    func clearComparisons() {
        do { try preferences.clearComparisons(); comparisons = preferences.comparisons }
        catch { message = error.localizedDescription }
    }
    func checkForUpdates() async {
        guard Date().timeIntervalSince(lastCheck) >= 300 else {return}
        lastCheck = Date()
        await refresh(silent:true)
    }
    func refresh(silent:Bool = false) async {
        guard !refreshing else { return }; refreshing = true
        defer { refreshing = false }
        do {
            let origin = URL(string:"https://railatlas-6ae4931a.gongziming2025.chatgpt.site")!
            func fetch(_ path: String, maxBytes: Int) async throws -> Data {
                var request = URLRequest(url:origin.appendingPathComponent(path))
                request.cachePolicy = .reloadIgnoringLocalCacheData; request.timeoutInterval = 20
                let (data,response) = try await URLSession.shared.data(for:request)
                guard let http = response as? HTTPURLResponse, http.statusCode == 200, http.url?.scheme == "https", http.url?.host == origin.host, data.count < maxBytes else { throw AtlasError.invalidUpdate }
                return data
            }
            let manifestData = try await fetch("manifest.json",maxBytes:256_000)
            guard let manifest = try JSONSerialization.jsonObject(with:manifestData) as? [String:Any], manifest["schemaVersion"] as? Int == 1, let hashes = manifest["sha256"] as? [String:String], let expected = hashes["data.json"], expected.range(of:"^[a-f0-9]{64}$",options:.regularExpression) != nil else { throw AtlasError.invalidUpdate }
            if dataHash == expected {if !silent {message = "已是最新车型资料。"}; return}
            let data = try await fetch("data.json",maxBytes:15_000_000)
            guard SHA256.hash(data:data).map({String(format:"%02x",$0)}).joined() == expected else { throw AtlasError.invalidUpdate }
            let next = try AtlasCatalog(data:data)
            guard Set(catalog.byID.keys).isSubset(of:Set(next.byID.keys)) else { throw AtlasError.invalidUpdate }
            try data.write(to:cacheURL,options:.atomic)
            catalog = next; preferences.updateCatalog(next); dataHash = expected
            if !silent {message = "车型资料已更新。"}
        } catch { if !silent {message = "暂时无法更新，已保留当前资料。\n" + error.localizedDescription} }
    }
}

actor AtlasImageRepository {
    static let shared = AtlasImageRepository()
    private let cache = NSCache<NSString,UIImage>()
    private var pending: [String:Task<UIImage?,Never>] = [:]
    private let directory: URL
    init() {
        cache.totalCostLimit = 48 * 1024 * 1024
        directory = FileManager.default.urls(for:.cachesDirectory,in:.userDomainMask)[0].appendingPathComponent("RailAtlasImages",isDirectory:true)
        try? FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true)
    }
    func image(_ address: String, full: Bool = false) async -> UIImage? {
        let key = address + (full ? "-full" : "-thumb")
        if let image = cache.object(forKey:key as NSString) { return image }
        if let task = pending[key] { return await task.value }
        guard let url = URL(string:address), ["https","http"].contains(url.scheme ?? "") else { return nil }
        let filename = SHA256.hash(data:Data(key.utf8)).map {String(format:"%02x",$0)}.joined() + ".jpg"
        let file = directory.appendingPathComponent(filename)
        let directory = self.directory
        let task = Task.detached(priority:.utility) { () -> UIImage? in
            func decode(_ data:Data) -> UIImage? {
                guard let source = CGImageSourceCreateWithData(data as CFData,nil),
                      let cgImage = CGImageSourceCreateThumbnailAtIndex(source,0,[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceShouldCacheImmediately:true,kCGImageSourceThumbnailMaxPixelSize:full ? 2400 : 900] as CFDictionary) else { return nil }
                return UIImage(cgImage:cgImage)
            }
            if let data = try? Data(contentsOf:file), let cached = decode(data) {return cached}
            do {
                var request = URLRequest(url:url); request.timeoutInterval = 25
                request.setValue("RailAtlas-iOS/2.0 (personal railway encyclopedia)",forHTTPHeaderField:"User-Agent")
                let (data,response) = try await URLSession.shared.data(for:request)
                guard let http = response as? HTTPURLResponse, http.statusCode == 200, data.count <= 30_000_000, let image = decode(data) else {return nil}
                if let jpeg = image.jpegData(compressionQuality:0.88) {try? jpeg.write(to:file,options:.atomic)}
                let keys:Set<URLResourceKey> = [.fileSizeKey,.contentModificationDateKey]
                if let files = try? FileManager.default.contentsOfDirectory(at:directory,includingPropertiesForKeys:Array(keys)) {
                    let items = files.compactMap {url -> (URL,Int,Date)? in guard let values = try? url.resourceValues(forKeys:keys) else {return nil}; return (url,values.fileSize ?? 0,values.contentModificationDate ?? .distantPast)}.sorted {$0.2 < $1.2}
                    var bytes = items.reduce(0) {$0+$1.1}
                    for item in items where bytes > 200 * 1024 * 1024 {try? FileManager.default.removeItem(at:item.0); bytes -= item.1}
                }
                return image
            } catch { return nil }
        }
        pending[key] = task
        let image = await task.value
        pending.removeValue(forKey:key)
        if let image = image { cache.setObject(image,forKey:key as NSString,cost:Int(image.size.width*image.size.height*4)) }
        return image
    }
}
struct AtlasImage: View {
    let address: String
    var full = false
    var fit = false
    @State private var image: UIImage?
    @State private var failed = false
    var body: some View {
        GeometryReader { geometry in
            ZStack {
                Color(white:0.065)
                if let image = image {
                    Image(uiImage:image).resizable().aspectRatio(contentMode:fit ? .fit : .fill).frame(width:geometry.size.width,height:geometry.size.height).clipped()
                } else if failed || address.isEmpty {
                    Image(systemName:"photo").font(.title2).foregroundStyle(.secondary)
                } else { ProgressView().tint(.gray) }
            }
        }
        .task(id:address) {
            image = nil; failed = false
            let loaded = await AtlasImageRepository.shared.image(address,full:full)
            if !Task.isCancelled { image = loaded; failed = loaded == nil }
        }
        .accessibilityHidden(true)
    }
}

struct AtlasShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems:items,applicationActivities:nil) }
    func updateUIViewController(_ controller:UIActivityViewController,context:Context) {}
}
