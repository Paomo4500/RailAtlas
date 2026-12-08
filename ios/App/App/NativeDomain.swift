import Foundation

struct AtlasPhoto: Identifiable, Hashable {
    let id: String
    let full: String
    let thumbnail: String
    let caption: String
    let author: String
    let license: String
    let licenseURL: String
    let sourceURL: String
    let date: String
    let category: String
}
struct AtlasSource: Identifiable {
    var id: String { title + url }
    let title: String
    let publisher: String
    let url: String
}
struct AtlasSpec: Identifiable {
    var id: String { key }
    let key: String
    let name: String
    let group: String
    let unit: String
    let appliesTo: [String]
}
struct AtlasVehicle: Identifiable {
    let id: String
    let code: String
    let name: String
    let englishName: String
    let category: String
    let categoryName: String
    let countries: [String]
    let manufacturers: [String]
    let operators: [String]
    let summary: String
    let overview: String
    let development: String
    let features: String
    let relationship: String
    let formation: String
    let status: String
    let year: Int?
    let updated: String
    let photos: [AtlasPhoto]
    let sources: [AtlasSource]
    let related: [String]
    let aliases: [String]
    let specValues: [String: String]
    let operatingSpeed: Double?
    let familyKey: String
    let familyLabel: String?
    let familyDefault: Bool
    let searchText: String
    func searchScore(_ query: String) -> Int? {
        let needle = atlasNormalize(query)
        if needle.isEmpty { return 0 }
        let primary = [code,name,id].map(atlasNormalize)
        if primary.contains(needle) { return 0 }
        if primary.contains(where:{$0.hasPrefix(needle)}) { return 1 }
        if primary.contains(where:{$0.contains(needle)}) { return 2 }
        if aliases.map(atlasNormalize).contains(where:{$0.contains(needle)}) { return 3 }
        if query.split(whereSeparator:{$0.isWhitespace}).allSatisfy({searchText.contains(atlasNormalize(String($0)))}) { return 6 }
        if !query.contains(" ") && (4...16).contains(needle.count) {
            let distance = ([code] + aliases).map(atlasNormalize).filter {abs($0.count-needle.count) <= 2}.map {atlasEditDistance(needle,$0)}.min() ?? 99
            if distance <= 1 { return 9+distance }
        }
        return nil
    }
    var type: String {
        if category.contains("emu") { return "emu" }
        if category.contains("locomotive") { return "loco" }
        if category == "passenger-coach" { return "coach" }
        if category == "freight-wagon" { return "wagon" }
        return "other"
    }
    var speedGroup: String {
        guard let s = operatingSpeed, s > 0 else { return "unknown" }
        if s < 120 { return "under-120" }; if s < 160 { return "120-159" }
        if s < 200 { return "160-199" }; if s < 250 { return "200-249" }
        if s < 300 { return "250-299" }; return "300-plus"
    }
    var template: String {
        switch category {
        case "electric-locomotive": return "loco_electric"
        case "diesel-locomotive": return "loco_diesel"
        case "steam-locomotive": return "loco_steam"
        case "passenger-coach": return "coach"
        case "freight-wagon": return "wagon"
        default: return "emu"
        }
    }
    func value(for spec: AtlasSpec) -> String? {
        guard spec.appliesTo.contains("all") || spec.appliesTo.contains(template), let value = specValues[spec.key], !value.isEmpty else { return nil }
        if spec.unit.isEmpty || value.range(of: #"\b(?:mm|km/h|kW|MW|kN|t|m)\b|人|座|铺|m/s"#, options: .regularExpression) != nil { return value }
        return value + " " + spec.unit
    }
}
struct AtlasFamily: Identifiable {
    let id: String
    let name: String
    let members: [AtlasVehicle]
    let preferred: AtlasVehicle
}
struct AtlasFilter {
    var query = ""
    var country = ""
    var type = ""
    var speed = ""
    var sort = ""
    func matches(_ vehicle: AtlasVehicle) -> Bool {
        if !country.isEmpty && !vehicle.countries.contains(country) { return false }
        if !type.isEmpty && vehicle.type != type { return false }
        if !speed.isEmpty && vehicle.speedGroup != speed { return false }
        return vehicle.searchScore(query) != nil
    }
}
func atlasEditDistance(_ a:String,_ b:String) -> Int {
    let left = Array(a), right = Array(b)
    var previous = Array(0...right.count)
    for (i,letter) in left.enumerated() {
        var row = [i+1]
        for (j,other) in right.enumerated() { row.append(min(row[j]+1,previous[j+1]+1,previous[j]+(letter == other ? 0 : 1))) }
        previous = row
    }
    return previous.last ?? 0
}
func atlasNormalize(_ value: String) -> String {
    value.precomposedStringWithCompatibilityMapping.folding(options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive], locale: Locale(identifier: "en_US_POSIX"))
        .replacingOccurrences(of: #"[\s\-_/·（）()]+"#, with: "", options: .regularExpression)
}
func atlasCleanParameter(_ input: String) -> String {
    var text = input
    if text.range(of:"^原文未列[；;]",options:.regularExpression) != nil { return "" }
    let annotation = #"(?i)来源|清单|待核|估算|推算|推测|存疑|冲突|未找到|未列|未单列|未明示|未确认|原文|信息框|正文|二手资料|一手|惯例|同系|参考|百度|豆瓣|文库|微信|维基|wiki|制造商产品页|技术特点章|概览表|与\s*\S+\s*同"#
    func replace(_ pattern: String, _ replacement: String) { text = text.replacingOccurrences(of: pattern, with: replacement, options: .regularExpression) }
    if text.unicodeScalars.first?.value == 0x26a0, let regex = try? NSRegularExpression(pattern: "「([^」]+)」") {
        let ns = text as NSString
        let quotes = regex.matches(in: text, range: NSRange(location: 0, length: ns.length)).map { ns.substring(with: $0.range(at: 1)).replacingOccurrences(of: #"^(?:编组定员|定员为?|牵引功率)\s*"#, with: "", options: .regularExpression).replacingOccurrences(of: "千瓦", with: "kW") }
        if !quotes.isEmpty { var seen = Set<String>(); return quotes.filter { seen.insert($0).inserted }.joined(separator: " / ") }
    }
    replace(#"^未找到具体原文[（(]基于.*?平台(?:应为|为)?([^）)]+)[）)]"#, "$1")
    replace(#"^.*?推算约\s*([\d,.]+\s*(?:t|kW|MW))"#, "约 $1")
    replace(#"^(约\s*[\d,.]+\s*t)\s*为按.*$"#, "$1")
    replace(#"^(?:与\s*\S+\s*同平台|同动力平台推算约)\s*([\d,.]+\s*(?:MW|kW))\s*级(?:推算)?"#, "约 $1")
    replace(#"^同平台\s*\S+\s*为\s*([\d ]+\s*kW).*$"#, "约 $1")
    replace(#"^(?:维基原文未列；另有二手资料称|维基未列；二手资料称)"#, "")
    replace(#"^未找到具体[（(]常见记\s*([^）)]+)[）)]"#, "$1")
    let chars = Array(text)
    var cleaned = "", i = 0
    while i < chars.count {
        if chars[i] != "（" && chars[i] != "(" { cleaned.append(chars[i]); i += 1; continue }
        let start = i; var depth = 1; i += 1
        while i < chars.count && depth > 0 {
            if chars[i] == "（" || chars[i] == "(" { depth += 1 }
            if chars[i] == "）" || chars[i] == ")" { depth -= 1 }
            i += 1
        }
        if depth != 0 { cleaned += String(chars[start...]); break }
        let inner = String(chars[(start + 1)..<(i - 1)])
        if inner.range(of: annotation, options: .regularExpression) == nil { cleaned += String(chars[start..<i]) }
        else if let cut = inner.range(of: #"(?i)(?:来源\s*[:：]|[,，;；]\s*(?:来源|推算|推测|属推算|非一手|存疑|精确值|具体|维基|未列|未找到|按本系列)|信息框|原文称|EN\s*/\s*IT\s*Wiki|[A-Z]{2}\s*Wiki)"#, options: .regularExpression) {
            let kept = String(inner[..<cut.lowerBound]).trimmingCharacters(in: .whitespaces)
            if !kept.isEmpty && kept.range(of: annotation, options: .regularExpression) == nil { cleaned += "（" + kept + "）" }
        }
    }
    text = cleaned
    replace(#"【[^】]*(?:来源|冲突|概览|待核|注：)[^】]*】"#, "")
    replace(#"[,，;；]\s*(?:非直接来源|非一手来源|本文不列.*|未列入|未找到.*|全列电机数量维基.*).*$"#, "")
    replace(#"(?:[,，;；]\s*)?(?:清单值|资料有冲突|待核实|待核验|估算|属推算|推算|推测|按本系列惯例|惯例)"#, "")
    text = text.components(separatedBy: CharacterSet(charactersIn: "；;")).filter { $0.range(of: "未找到|清单另记|未列入|不列总数|是否含站立待核", options: .regularExpression) == nil }.joined(separator: "；")
    replace(#"^(?:常见|同左)\s*|\s*级\s*$"#, "")
    replace(#"^[，,；;：:\s]+|[，,；;：:\s]+$"#, "")
    if text.range(of: #"(?i)^(?:[-—–]+|未知|不适用|未提供|暂无(?:数据)?|N/A)$"#, options: .regularExpression) != nil { return "" }
    return text
}
struct AtlasCatalog {
    let vehicles: [AtlasVehicle]
    let byID: [String: AtlasVehicle]
    let families: [AtlasFamily]
    let familyByVehicle: [String: AtlasFamily]
    let specs: [AtlasSpec]
    let countries: [(id: String, name: String)]
    let countryNames: [String: String]
    let legacySeries: [String: [String]]
    static let groupNames = [("basic", "基础参数"), ("dimension", "外形与机械参数"), ("performance", "动力与性能"), ("electrical", "电气与控制"), ("passenger", "客运参数"), ("freight", "货运参数")]
    static let types = [("emu", "动车组"), ("loco", "机车"), ("coach", "客车"), ("wagon", "货车"), ("other", "其他")]
    static let speeds = [("under-120", "低于 120 km/h"), ("120-159", "120–159 km/h"), ("160-199", "160–199 km/h"), ("200-249", "200–249 km/h"), ("250-299", "250–299 km/h"), ("300-plus", "300 km/h 及以上"), ("unknown", "暂无速度数据")]
    init(data: Data) throws {
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any], let models = root["models"] as? [[String: Any]], !models.isEmpty,
              let rawCountries = root["countries"] as? [[String: Any]], let definitions = root["specDefs"] as? [[String: Any]], let categories = root["categories"] as? [[String: Any]] else { throw AtlasError.invalidCatalog }
        let categoryPairs = categories.compactMap { item -> (String,String)? in guard let id = item["s"] as? String, let name = item["n"] as? String else { return nil }; return (id,name) }
        let operatorPairs = (root["operators"] as? [[String: Any]] ?? []).compactMap { item -> (String,String)? in guard let id = item["s"] as? String, let name = item["n"] as? String else { return nil }; return (id,name) }
        guard categoryPairs.count == categories.count, Set(categoryPairs.map { $0.0 }).count == categoryPairs.count,
              Set(operatorPairs.map { $0.0 }).count == operatorPairs.count else { throw AtlasError.invalidCatalog }
        let categoryNames = Dictionary(uniqueKeysWithValues: categoryPairs)
        let operatorNames = Dictionary(uniqueKeysWithValues: operatorPairs)
        countries = rawCountries.compactMap { item in guard let id = item["c"] as? String, let name = item["n"] as? String else { return nil }; return (id,name) }
        guard Set(countries.map(\.id)).count == countries.count, !countries.isEmpty else { throw AtlasError.invalidCatalog }
        let countryNames = Dictionary(uniqueKeysWithValues: countries.map { ($0.id,$0.name) })
        self.countryNames = countryNames
        specs = definitions.compactMap { item in guard let key = item["k"] as? String, let name = item["n"] as? String, let group = item["g"] as? String, let unit = item["u"] as? String, let applies = item["a"] as? String else { return nil }; return AtlasSpec(key:key,name:name,group:group,unit:unit,appliesTo:applies.components(separatedBy:",")) }
        guard specs.count == definitions.count, Set(specs.map(\.key)).count == specs.count else { throw AtlasError.invalidCatalog }
        legacySeries = root["legacySeries"] as? [String: [String]] ?? [:]
        var parsed: [AtlasVehicle] = []
        for m in models {
            guard let id = m["s"] as? String, let code = m["c"] as? String, let name = m["n"] as? String, let category = m["cat"] as? String, let countryRows = m["ct"] as? [[Any]], let media = m["md"] as? [[Any]], let specRows = m["sp"] as? [String: [Any]], let refs = m["sc"] as? [[Any]], !id.isEmpty, categoryNames[category] != nil else { throw AtlasError.invalidCatalog }
            let countries = countryRows.compactMap { $0.first as? String }
            guard !countries.isEmpty, countries.allSatisfy({ countryNames[$0] != nil }) else { throw AtlasError.invalidCatalog }
            let makerRows = m["mf"] as? [[Any]] ?? []
            let makers = makerRows.map { row in row.count > 2 ? String(describing: row[2]) : "" }.filter { !$0.isEmpty }
            let ops = (m["op"] as? [[Any]] ?? []).compactMap { $0.first as? String }.map { operatorNames[$0] ?? $0 }
            let photos = media.enumerated().compactMap { index,row -> AtlasPhoto? in
                func str(_ i: Int) -> String { row.indices.contains(i) ? row[i] as? String ?? "" : "" }
                guard let url = URL(string:str(0)), url.scheme == "https" || url.scheme == "http" else { return nil }
                return AtlasPhoto(id:id+"-"+String(index),full:str(0),thumbnail:str(1).isEmpty ? str(0) : str(1),caption:str(2),author:str(3),license:str(4),licenseURL:str(5),sourceURL:str(6),date:str(7),category:str(8))
            }
            guard photos.count == media.count else { throw AtlasError.invalidCatalog }
            var values: [String:String] = [:]
            for (key,row) in specRows {
                guard let first = row.first, !(first is NSNull) else { continue }
                if let n = first as? NSNumber { values[key] = n.doubleValue.formatted(.number.grouping(.never).precision(.fractionLength(0...3))) }
                else if let s = first as? String { let clean = atlasCleanParameter(s); if !clean.isEmpty { values[key] = clean } }
            }
            let familyKey: String
            if let explicit = m["browseFamily"] as? String { familyKey = explicit }
            else if countries.contains("CN"), let match = code.uppercased().range(of: #"^(CR400[AB]F|CR300[AB]F|CRH380[ABCD]|CRH[12356]|SS[0-9]+|HXD[0-9]+|DF4[BD]|DF7|DF8B|DF11G?|HXN[0-9]+B?)(?=[^0-9]|$)"#, options: .regularExpression) { familyKey = String(code.uppercased()[match]) }
            else { familyKey = id }
            let aliases = m["al"] as? [String] ?? []
            let text = [code,name,m["e"] as? String ?? "",id,m["sm"] as? String ?? ""] + makers + ops + aliases + makerRows.flatMap { $0.compactMap { $0 as? String } }
            parsed.append(AtlasVehicle(id:id,code:code,name:name,englishName:m["e"] as? String ?? "",category:category,categoryName:categoryNames[category] ?? category,countries:countries,manufacturers:makers,operators:ops,summary:m["sm"] as? String ?? "",overview:m["ov"] as? String ?? "",development:m["dv"] as? String ?? "",features:m["ft"] as? String ?? "",relationship:m["rl"] as? String ?? "",formation:m["fm"] as? String ?? "",status:m["st"] as? String ?? "",year:m["iy"] as? Int,updated:m["up"] as? String ?? "",photos:photos,sources:refs.compactMap { row in guard row.count >= 3, let title = row[0] as? String, let publisher = row[1] as? String, let url = row[2] as? String else { return nil }; return AtlasSource(title:title,publisher:publisher,url:url) },related:m["rel"] as? [String] ?? [],aliases:aliases,specValues:values,operatingSpeed:specRows["speed_operating"]?.first as? Double,familyKey:familyKey,familyLabel:m["browseFamilyName"] as? String,familyDefault:m["browseFamilyDefault"] as? Bool ?? false,searchText:atlasNormalize(text.joined(separator:" "))))
        }
        guard Set(parsed.map(\.id)).count == parsed.count else { throw AtlasError.invalidCatalog }
        let byID = Dictionary(uniqueKeysWithValues:parsed.map { ($0.id,$0) })
        self.byID = byID
        guard parsed.allSatisfy({ Set($0.related).isSubset(of:Set(byID.keys)) }) else { throw AtlasError.invalidCatalog }
        vehicles = parsed
        var order: [String] = []; var groups: [String:[AtlasVehicle]] = [:]
        for vehicle in parsed { if groups[vehicle.familyKey] == nil { order.append(vehicle.familyKey) }; groups[vehicle.familyKey,default:[]].append(vehicle) }
        let families: [AtlasFamily] = order.compactMap { key in
            let members = (groups[key] ?? []).sorted { a,b in if a.code == key { return true }; if b.code == key { return false }; return a.code.localizedStandardCompare(b.code) == .orderedAscending }
            guard let first = members.first else { return nil }
            let preferred = members.first(where: \.familyDefault) ?? first
            return AtlasFamily(id:key,name:members.count > 1 ? preferred.familyLabel ?? key + " 系列" : preferred.name,members:members,preferred:preferred)
        }
        self.families = families
        familyByVehicle = Dictionary(uniqueKeysWithValues: families.flatMap { f in f.members.map { ($0.id,f) } })
    }
    func results(_ filter: AtlasFilter) -> [(family: AtlasFamily, vehicle: AtlasVehicle)] {
        var result = families.compactMap { family -> (family:AtlasFamily,vehicle:AtlasVehicle)? in
            let options = [family.preferred] + family.members.filter { $0.id != family.preferred.id }
            let candidates = options.filter(filter.matches)
            guard let vehicle = filter.query.isEmpty ? candidates.first : candidates.min(by:{($0.searchScore(filter.query) ?? 99) < ($1.searchScore(filter.query) ?? 99)}) else { return nil }
            return (family,vehicle)
        }
        switch filter.sort {
        case "name": result.sort { $0.vehicle.code.localizedStandardCompare($1.vehicle.code) == .orderedAscending }
        case "year": result.sort { ($0.vehicle.year ?? 0) > ($1.vehicle.year ?? 0) }
        case "updated": result.sort { $0.vehicle.updated > $1.vehicle.updated }
        default:
            if !filter.query.isEmpty {result.sort {($0.vehicle.searchScore(filter.query) ?? 99) < ($1.vehicle.searchScore(filter.query) ?? 99)}}
        }
        return result
    }
}
enum AtlasError: LocalizedError {
    case invalidCatalog, invalidPreferences, invalidUpdate
    var errorDescription: String? {
        switch self {
        case .invalidCatalog: return "车型资料校验失败，原有资料未被覆盖。"
        case .invalidPreferences: return "无法读取已保存的收藏，请保留 App 数据。"
        case .invalidUpdate: return "更新校验失败，继续使用当前资料。"
        }
    }
}
struct AtlasFavorite: Codable, Equatable, Identifiable { let id: String; let addedAt: Double }
final class AtlasPreferences {
    private let defaults: UserDefaults
    private var catalog: AtlasCatalog
    private(set) var favorites: [AtlasFavorite]
    private(set) var comparisons: [String]
    private let prefix = "CapacitorStorage."
    init(defaults: UserDefaults = .standard, catalog: AtlasCatalog) throws {
        self.defaults = defaults; self.catalog = catalog
        func read(_ key: String) throws -> [Any]? {
            guard let stored = defaults.string(forKey:"CapacitorStorage."+key) else { return nil }
            guard let data = stored.data(using:.utf8), let value = try JSONSerialization.jsonObject(with:data) as? [Any] else { throw AtlasError.invalidPreferences }
            return value
        }
        let v2 = try read("railatlas-favorites-v2")
        let raw = try v2 ?? read("railatlas-favorites") ?? []
        var seen = Set<String>(); var migrated:[AtlasFavorite] = []
        for (i,item) in raw.enumerated() {
            guard let id = (item as? String) ?? (item as? [String:Any])?["id"] as? String else { throw AtlasError.invalidPreferences }
            let time = (item as? [String:Any])?["addedAt"] as? Double ?? Double(i+1)
            let ids = v2 == nil ? catalog.legacySeries[id] ?? [id] : [id]
            for id in ids where seen.insert(id).inserted { migrated.append(AtlasFavorite(id:id,addedAt:time)) }
        }
        favorites = migrated.sorted { $0.addedAt > $1.addedAt }
        let cmp = try read("railatlas-compare") ?? []
        guard cmp.allSatisfy({ $0 is String }) else { throw AtlasError.invalidPreferences }
        var unique = Set<String>()
        comparisons = Array(cmp.compactMap { $0 as? String }.filter { unique.insert($0).inserted }.prefix(3))
    }
    func updateCatalog(_ catalog: AtlasCatalog) { self.catalog = catalog }
    func toggleFavorite(_ id: String) throws {
        guard catalog.byID[id] != nil else { return }
        var next = favorites
        if next.contains(where:{$0.id == id}) { next.removeAll { $0.id == id } }
        else { next.insert(AtlasFavorite(id:id,addedAt:Date().timeIntervalSince1970*1000),at:0) }
        try save(next, key:"railatlas-favorites-v2"); favorites = next
    }
    func toggleComparison(_ id: String) throws {
        guard catalog.byID[id] != nil else { return }
        var next = comparisons
        if next.contains(id) { next.removeAll { $0 == id } }
        else if next.count < 3 { next.append(id) }
        try save(next,key:"railatlas-compare"); comparisons = next
    }
    func clearComparisons() throws { try save([String](),key:"railatlas-compare"); comparisons = [] }
    private func save<T: Encodable>(_ values: T, key: String) throws {
        let data = try JSONEncoder().encode(values)
        guard let string = String(data:data,encoding:.utf8) else { throw AtlasError.invalidPreferences }
        if defaults.object(forKey:"RailAtlas.nativeMigrationBackup") == nil {
            let old = ["railatlas-favorites", "railatlas-favorites-v2", "railatlas-compare"].reduce(into:[String:String]()) { result,key in if let v = defaults.string(forKey:prefix+key) { result[key] = v } }
            defaults.set(old,forKey:"RailAtlas.nativeMigrationBackup")
        }
        defaults.set(string,forKey:prefix+key)
    }
}
