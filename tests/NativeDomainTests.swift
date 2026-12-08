import Foundation

@main
struct NativeDomainTests {
    static func main() throws {
        let root = URL(fileURLWithPath:CommandLine.arguments[1])
        let data = try Data(contentsOf:root.appendingPathComponent("ios/App/App/NativeData/catalog.json"))
        let catalog = try AtlasCatalog(data:data)
        var count = 0
        func check(_ condition: @autoclosure () -> Bool,_ message:String) throws {
            guard condition() else {throw NSError(domain:"NativeDomainTests",code:1,userInfo:[NSLocalizedDescriptionKey:message])}; count += 1
        }
        let raw = try JSONSerialization.jsonObject(with:data) as! [String:Any]
        let models = raw["models"] as! [[String:Any]]
        try check(catalog.vehicles.count == models.count,"every authoritative model is loaded")
        try check(Set(catalog.byID.keys) == Set(models.map{$0["s"] as! String}),"stable IDs remain unchanged")
        try check(catalog.families.flatMap(\.members).count == models.count,"browse groups preserve every independent subtype")
        for m in models {
            let v = catalog.byID[m["s"] as! String]!
            let photos = m["md"] as! [[Any]]
            try check(v.photos.count == photos.count,"exact photo count for \(v.id)")
            for (i,p) in photos.enumerated() {
                try check(v.photos[i].full == p[0] as! String && v.photos[i].author == p[3] as! String && v.photos[i].license == p[4] as! String && v.photos[i].sourceURL == p[6] as! String,"photo identity and license metadata: \(v.id)")
            }
        }
        try check(catalog.familyByVehicle["cr400af"]?.id != catalog.familyByVehicle["cr400bf"]?.id,"AF/BF must remain separate")
        try check(catalog.familyByVehicle["crh1a"]?.id == catalog.familyByVehicle["crh1b"]?.id,"CRH1 browse grouping")
        var filter = AtlasFilter(); filter.query = "ICE"; filter.country = "CN"
        try check(catalog.results(filter).isEmpty,"search and filters apply to one exact model")
        filter.country = "DE"
        try check(!catalog.results(filter).isEmpty,"search supports existing German models")
        for item in catalog.results(filter) {try check(item.vehicle.countries.contains("DE") && item.vehicle.searchText.contains("ice"),"family cannot return a mismatched subtype")}
        filter = AtlasFilter(); filter.query = "no-such-train-zzzz"
        try check(catalog.results(filter).isEmpty,"empty result must be explicit")
        filter = AtlasFilter(); filter.speed = "300-plus"
        for item in catalog.results(filter) {try check((item.vehicle.operatingSpeed ?? 0) >= 300,"qualified text must not become a numeric filter value")}
        filter = AtlasFilter(); filter.query = "CR400AF"
        try check(catalog.results(filter).first?.vehicle.id == "cr400af","exact subtype search ranks ahead of related variants")
        try check(atlasEditDistance("cr400af","cr400ag") == 1,"near-code typo support")
        let fixture = try JSONSerialization.jsonObject(with:Data(contentsOf:root.appendingPathComponent("tests/fixtures/native-parameter-display.json"))) as! [[String:String]]
        for item in fixture {try check(atlasCleanParameter(item["input"]!) == item["expected"]!,"display compatibility: \(item["input"]!)\nexpected \(item["expected"]!)\nactual \(atlasCleanParameter(item["input"]!))")}
        let suite = "railatlas-native-tests-"+UUID().uuidString
        let defaults = UserDefaults(suiteName:suite)!
        defer {defaults.removePersistentDomain(forName:suite)}
        let prefix = "CapacitorStorage."
        defaults.set("[\"ice\"]",forKey:prefix+"railatlas-favorites")
        var store = try AtlasPreferences(defaults:defaults,catalog:catalog)
        try check(Set(store.favorites.map(\.id)) == Set(catalog.legacySeries["ice"]!),"legacy favorites migrate to independent model IDs")
        defaults.set("[]",forKey:prefix+"railatlas-favorites-v2")
        store = try AtlasPreferences(defaults:defaults,catalog:catalog)
        try check(store.favorites.isEmpty,"an authoritative empty v2 list must not resurrect old favorites")
        try store.toggleFavorite("cr400af"); try store.toggleFavorite("cr400bf")
        var reloaded = try AtlasPreferences(defaults:defaults,catalog:catalog)
        try check(Set(reloaded.favorites.map(\.id)) == Set(["cr400af","cr400bf"]),"favorites survive restart and keep exact subtype identity")
        try store.toggleFavorite("cr400af"); try store.toggleFavorite("cr400af"); try store.toggleFavorite("cr400af")
        reloaded = try AtlasPreferences(defaults:defaults,catalog:catalog)
        try check(reloaded.favorites.map(\.id) == ["cr400bf"],"ordered native writes preserve final rapid-toggle state")
        for id in ["cr400af","cr400bf","ice-1","ice-2"] {try store.toggleComparison(id)}
        try check(store.comparisons.count == 3 && store.comparisons.contains("cr400af") && store.comparisons.contains("cr400bf"),"comparison limit and independent subtype IDs")
        reloaded = try AtlasPreferences(defaults:defaults,catalog:catalog)
        try check(reloaded.comparisons == store.comparisons,"comparison selection survives restart")
        try check(defaults.object(forKey:"RailAtlas.nativeMigrationBackup") != nil,"original preferences get a backup before the first write")
        defaults.set("[{\"id\":\"future-model\",\"addedAt\":100}]",forKey:prefix+"railatlas-favorites-v2")
        store = try AtlasPreferences(defaults:defaults,catalog:catalog)
        try store.toggleFavorite("cr400af")
        try check(store.favorites.contains(where:{$0.id == "future-model"}),"temporarily missing IDs are preserved")
        defaults.set("broken",forKey:prefix+"railatlas-favorites-v2")
        var rejected = false
        do {_ = try AtlasPreferences(defaults:defaults,catalog:catalog)} catch {rejected = true}
        try check(rejected && defaults.string(forKey:prefix+"railatlas-favorites-v2") == "broken","read failure never overwrites favorites")
        var invalid = raw; var badModels = models; badModels.append(models[0]); invalid["models"] = badModels
        rejected = false
        do {_ = try AtlasCatalog(data:JSONSerialization.data(withJSONObject:invalid))} catch {rejected = true}
        try check(rejected,"malformed updates with duplicate IDs are rejected")
        invalid = raw; badModels = models; badModels[0]["rel"] = ["missing-vehicle"]; invalid["models"] = badModels
        rejected = false
        do {_ = try AtlasCatalog(data:JSONSerialization.data(withJSONObject:invalid))} catch {rejected = true}
        try check(rejected,"updates with broken related IDs are rejected")
        print("PASS: \(count) native domain, photo, display, filtering and storage assertions; \(catalog.vehicles.count) models / \(catalog.families.count) browse groups")
    }
}
