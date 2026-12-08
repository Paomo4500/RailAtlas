import SwiftUI

struct AtlasRootScreen: View {
    @ObservedObject var state: AtlasAppState
    let router: AtlasRouter
    let destination: AtlasDestination
    @State private var about = false
    var body: some View {
        Group {
            switch destination {
            case .home: AtlasBrowseScreen(state:state,router:router)
            case .compare: AtlasCompareScreen(state:state,router:router)
            case .favorites: AtlasFavoritesScreen(state:state,router:router)
            }
        }
        .background(Color.black)
        .preferredColorScheme(.dark)
        .tint(.white)
        .alert("RailAtlas",isPresented:Binding(get:{state.message != nil},set:{if !$0 {state.message = nil}})) { Button("好",role:.cancel) {state.message = nil} } message: { Text(state.message ?? "") }
    }
}
// One system glass surface per control. Material and automatic Menu backgrounds are not stacked.
extension View {
    @ViewBuilder func atlasGlassSurface() -> some View {
        if #available(iOS 26.0, *) {self.glassEffect(.clear.interactive(),in:Capsule())}
        else {self.background(.thinMaterial,in:Capsule())}
    }
    @ViewBuilder func atlasGlassButtons() -> some View {
        if #available(iOS 26.1, *) {self.buttonStyle(.glass(.clear))}
        else if #available(iOS 26.0, *) {self.buttonStyle(.glass)}
        else {self.buttonStyle(.bordered)}
    }
}
struct AtlasSearchField: View {
    @Binding var text: String
    var placeholder = "搜索车型、制造商、运营商"
    @FocusState private var focused: Bool
    var body: some View {
        HStack(spacing:10) {
            HStack(spacing:10) {
                Image(systemName:"magnifyingglass").foregroundStyle(.secondary)
                TextField(placeholder,text:$text)
                    .textFieldStyle(.plain).focused($focused)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().submitLabel(.search)
                    .onSubmit {focused = false}
                if !text.isEmpty {
                    Button {text = ""} label: {Image(systemName:"xmark.circle.fill").foregroundStyle(.secondary)}
                        .buttonStyle(.plain).accessibilityLabel("清除搜索")
                }
            }.font(.body).padding(.horizontal,18).frame(height:56).atlasGlassSurface()
            if focused {
                Button("取消") {text = ""; focused = false}
                    .buttonStyle(.plain).font(.subheadline).foregroundStyle(.white).frame(minWidth:44,minHeight:44)
                    .accessibilityLabel("取消搜索")
            }
        }.animation(.easeOut(duration:0.18),value:focused)
    }
}
struct AtlasFilterMenu: View {
    let title: String
    let emptyTitle: String
    @Binding var selection: String
    let options: [(String,String)]
    var body: some View {
        Menu {
            Picker(title,selection:$selection) {
                Text(emptyTitle).tag("")
                ForEach(options,id:\.0) { item in Text(item.1).tag(item.0) }
            }
        } label: {
            HStack(spacing:4) {
                Text(options.first(where:{$0.0 == selection})?.1 ?? emptyTitle).lineLimit(1)
                Image(systemName:"chevron.down").font(.system(size:10,weight:.semibold))
            }.font(.caption).foregroundStyle(.white).frame(maxWidth:.infinity).padding(.vertical,13).padding(.horizontal,10).atlasGlassSurface()
        }.buttonStyle(.plain).accessibilityLabel(title)
    }
}
private struct BrowseTitleLayout: Layout {
    let progress: CGFloat
    let inset: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        proposal.replacingUnspecifiedDimensions()
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        guard let title = subviews.first else { return }
        let centered = (bounds.width - title.sizeThatFits(.unspecified).width) / 2
        title.place(at: CGPoint(x: bounds.minX + inset + progress * centered, y: bounds.midY),
                    anchor: .leading, proposal: .unspecified)
    }
}

private struct BrowseHeaderScroll<Content: View>: View {
    @ViewBuilder let content: Content
    @ScaledMetric(relativeTo: .largeTitle) private var largeSize: CGFloat = 40
    @ScaledMetric(relativeTo: .headline) private var smallSize: CGFloat = 17
    @ScaledMetric(relativeTo: .largeTitle) private var collapseDistance: CGFloat = 160

    var body: some View {
        let expanded = largeSize * 1.3 + 16
        let compact = max(36, smallSize * 1.3 + 12)
        ScrollView {
            VStack(spacing: 0) {
                GeometryReader { row in
                    // Compensate only upward scrolling. On pull-down the row bounces with search.
                    let scroll = max(0, -row.frame(in: .named("atlasBrowseScroll")).minY)
                    let fraction = min(1, scroll / collapseDistance)
                    let progress = fraction * fraction * (3 - 2 * fraction)
                    let height = expanded + (compact - expanded) * progress
                    BrowseTitleLayout(progress: progress, inset: 20 * (1 - progress)) {
                        Text("RailAtlas")
                            .font(.system(size: largeSize + (smallSize - largeSize) * progress, weight: .bold))
                            .fixedSize()
                            .accessibilityAddTraits(.isHeader)
                    }
                    .frame(height: height)
                    .background(alignment: .top) {
                        Color.black
                        .frame(height: height)
                        .background(alignment: .top) {
                            // Carry the top edge through the status area as cards scroll underneath.
                            Color.black.frame(height: expanded * 2)
                                .offset(y: -expanded * 2)
                        }
                    }
                    .offset(y: scroll)
                }
                .frame(height: expanded)
                .zIndex(1)
                .allowsHitTesting(false)
                content
            }
        }
        .coordinateSpace(name: "atlasBrowseScroll")
    }
}
struct AtlasBrowseScreen: View {
    @ObservedObject var state: AtlasAppState
    let router: AtlasRouter
    @State private var filter = AtlasFilter()
    @State private var about = false
    private let columns = [GridItem(.flexible(),spacing:12),GridItem(.flexible(),spacing:12)]
    var body: some View {
        let results = state.catalog.results(filter)
        BrowseHeaderScroll {
            VStack(alignment:.leading,spacing:20) {
                AtlasSearchField(text:$filter.query)
                HStack(spacing:8) {
                    AtlasFilterMenu(title:"运营国家或地区",emptyTitle:"全部国家 / 地区",selection:$filter.country,options:state.catalog.countries.map { ($0.id,$0.name) })
                    AtlasFilterMenu(title:"车辆类型",emptyTitle:"全部类型",selection:$filter.type,options:AtlasCatalog.types)
                    AtlasFilterMenu(title:"速度分类",emptyTitle:"全部速度",selection:$filter.speed,options:AtlasCatalog.speeds)
                }
                if !filter.query.isEmpty || !filter.country.isEmpty || !filter.type.isEmpty || !filter.speed.isEmpty {
                    Button("清除搜索与筛选") { filter = AtlasFilter() }.font(.caption).foregroundStyle(.secondary)
                }
                HStack(alignment:.center) {
                    VStack(alignment:.leading,spacing:6) { Text("发现车型").font(.title2.weight(.semibold)); Text("\(results.count) 个系列").font(.caption).foregroundStyle(.secondary) }
                    Spacer()
                    AtlasFilterMenu(title:"排序",emptyTitle:"发现顺序",selection:$filter.sort,options:[("name","按名称"),("year","按投入运营年份"),("updated","按最近更新")]).frame(width:138)
                }.padding(.top,6)
                if results.isEmpty { AtlasEmpty(symbol:"magnifyingglass",title:"暂无符合条件的车型",message:"试试其他关键词或清除筛选。") }
                LazyVGrid(columns:columns,alignment:.leading,spacing:18) {
                    ForEach(results,id:\.vehicle.id) { item in
                        Button { router.showVehicle(item.vehicle.id) } label: { AtlasVehicleCard(vehicle:item.vehicle,title:item.family.name,subtitle:subtitle(item.family),count:item.family.members.count) }.buttonStyle(.plain)
                    }
                }
                HStack {
                    Button { about = true } label: { Label("关于与图片来源",systemImage:"info.circle") }
                    Spacer()
                    Button { Task { await state.refresh() } } label: { if state.refreshing { ProgressView() } else { Label("更新资料",systemImage:"arrow.clockwise") } }.disabled(state.refreshing)
                }.font(.caption).foregroundStyle(.secondary).padding(.vertical,20)
            }.padding(.horizontal,20).padding(.top,8).padding(.bottom,24)
        }
        .scrollDismissesKeyboard(.interactively)
        .refreshable { await state.refresh() }
        .sheet(isPresented:$about) { AtlasAboutScreen(models:state.catalog.vehicles.count,photos:state.catalog.vehicles.reduce(0){$0+$1.photos.count}) }
    }
    private func subtitle(_ family: AtlasFamily) -> String {
        var seen = Set<String>()
        let names = family.members.flatMap(\.countries).filter {seen.insert($0).inserted}.map {state.catalog.countryNames[$0] ?? $0}
        return names.joined(separator:" / ") + " · " + family.preferred.categoryName
    }
}
struct AtlasVehicleCard: View {
    let vehicle: AtlasVehicle
    var title: String? = nil
    let subtitle: String
    var count = 1
    var body: some View {
        VStack(alignment:.leading,spacing:0) {
            AtlasImage(address:vehicle.photos.first?.thumbnail ?? "").aspectRatio(4/3,contentMode:.fit)
            VStack(alignment:.leading,spacing:12) {
                Text(title ?? vehicle.name).font(.system(size:15,weight:.semibold)).foregroundStyle(.white).fixedSize(horizontal:false,vertical:true).frame(maxWidth:.infinity,alignment:.leading)
                Text(subtitle).font(.caption).foregroundStyle(.secondary).fixedSize(horizontal:false,vertical:true)
                if count > 1 { Text("\(count) 个子型号").font(.caption2).foregroundStyle(.secondary) }
            }.padding(14).frame(maxWidth:.infinity,minHeight:96,alignment:.topLeading)
            Spacer(minLength:0)
        }.background(Color(white:0.055)).clipShape(RoundedRectangle(cornerRadius:16)).overlay(RoundedRectangle(cornerRadius:16).stroke(Color(white:0.14),lineWidth:1))
        .accessibilityElement(children:.combine)
    }
}
struct AtlasEmpty: View {
    let symbol: String
    let title: String
    let message: String
    var body: some View {
        VStack(spacing:12) {
            Image(systemName:symbol).font(.system(size:32,weight:.light)).foregroundStyle(.secondary)
            Text(title).font(.headline)
            Text(message).font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)
        }.frame(maxWidth:.infinity).padding(.vertical,44).padding(.horizontal,20)
    }
}
struct AtlasFavoritesScreen: View {
    @ObservedObject var state: AtlasAppState
    let router: AtlasRouter
    @State private var query = ""
    var body: some View {
        let vehicles = state.favorites.compactMap {state.catalog.byID[$0.id]}.filter {query.isEmpty || $0.searchText.contains(atlasNormalize(query))}
        List {
            HStack {
                Text("\(state.favorites.filter {state.catalog.byID[$0.id] != nil}.count) 款收藏").font(.subheadline.weight(.medium))
                Spacer()
                Text("最近收藏").font(.caption).foregroundStyle(.secondary)
            }.listRowInsets(EdgeInsets(top:12,leading:20,bottom:10,trailing:20)).listRowBackground(Color.black).listRowSeparator(.hidden)
            AtlasSearchField(text:$query,placeholder:"搜索已收藏的车型")
                .listRowInsets(EdgeInsets(top:0,leading:20,bottom:12,trailing:20)).listRowBackground(Color.black).listRowSeparator(.hidden)
            if vehicles.isEmpty {
                AtlasEmpty(symbol:"bookmark",title:query.isEmpty ? "还没有收藏车型" : "没有匹配的收藏",message:"在车型详情页点击收藏。收藏保存在此设备。")
                    .listRowBackground(Color.black).listRowSeparator(.hidden)
            }
            ForEach(vehicles) { vehicle in
                Button {router.showVehicle(vehicle.id)} label: {
                    HStack(spacing:14) {
                        AtlasImage(address:vehicle.photos.first?.thumbnail ?? "").frame(width:112,height:84).clipShape(RoundedRectangle(cornerRadius:11))
                        VStack(alignment:.leading,spacing:9) {
                            Text(vehicle.name).font(.system(size:16,weight:.semibold)).foregroundStyle(.white).fixedSize(horizontal:false,vertical:true)
                            Text(vehicle.countries.map {state.catalog.countryNames[$0] ?? $0}.joined(separator:" / ") + " · " + vehicle.categoryName).font(.caption).foregroundStyle(.secondary)
                        }.frame(maxWidth:.infinity,alignment:.leading)
                        Image(systemName:"chevron.right").font(.caption).foregroundStyle(.secondary)
                    }.padding(12).background(Color(white:0.055),in:RoundedRectangle(cornerRadius:16))
                        .overlay(RoundedRectangle(cornerRadius:16).stroke(Color(white:0.13),lineWidth:1))
                }.buttonStyle(.plain).listRowBackground(Color.black).listRowSeparator(.hidden)
                    .listRowInsets(EdgeInsets(top:6,leading:20,bottom:6,trailing:20))
                    .swipeActions {Button("取消收藏") {state.toggleFavorite(vehicle.id)}.tint(.gray)}
            }
        }.listStyle(.plain).scrollContentBackground(.hidden).background(Color.black).scrollDismissesKeyboard(.interactively)
    }
}
struct AtlasCompareScreen: View {
    @ObservedObject var state: AtlasAppState
    let router: AtlasRouter
    @State private var adding = false
    @State private var differences = false
    var body: some View {
        let vehicles = state.comparisons.compactMap {state.catalog.byID[$0]}
        ScrollView {
            VStack(alignment:.leading,spacing:22) {
                HStack {
                    Text("\(vehicles.count) / 3 款车型").font(.subheadline).foregroundStyle(.secondary)
                    Spacer()
                    Button {adding = true} label: {Label("添加车型",systemImage:"plus")}.atlasGlassButtons().tint(.white)
                }
                if vehicles.isEmpty { AtlasEmpty(symbol:"arrow.left.arrow.right",title:"选择要对比的车型",message:"最多同时比较 3 款车型。也可以从详情页加入对比。") }
                else {
                    HStack { Toggle("仅显示不同参数",isOn:$differences).font(.subheadline).tint(.gray); Spacer(); Button("清空") {state.clearComparisons()}.font(.caption) }
                    ScrollView(.horizontal) {
                        VStack(alignment:.leading,spacing:0) {
                            HStack(alignment:.top,spacing:12) {
                                Text("车型").font(.caption).foregroundStyle(.secondary).frame(width:96,alignment:.leading)
                                ForEach(vehicles) { vehicle in
                                    VStack(alignment:.leading,spacing:10) {
                                        Button {router.showVehicle(vehicle.id)} label: {VStack(alignment:.leading,spacing:10) {AtlasImage(address:vehicle.photos.first?.thumbnail ?? "").frame(height:106).clipped().cornerRadius(10);Text(vehicle.code).font(.headline);Text(vehicle.name).font(.caption).foregroundStyle(.secondary)}}.buttonStyle(.plain)
                                        Button {state.toggleComparison(vehicle.id)} label: {Label("移除",systemImage:"minus.circle")}.font(.caption).foregroundStyle(.secondary)
                                    }.frame(width:148,alignment:.leading)
                                }
                            }.padding(.bottom,20)
                            ForEach(AtlasCatalog.groupNames,id:\.0) { group in
                                let specs = visibleSpecs(group:group.0,vehicles:vehicles)
                                if !specs.isEmpty {
                                    Text(group.1).font(.headline).padding(.vertical,16)
                                    ForEach(specs) { spec in
                                        HStack(alignment:.top,spacing:12) {
                                            Text(spec.name).font(.caption).foregroundStyle(.secondary).frame(width:96,alignment:.leading)
                                            ForEach(vehicles) { vehicle in Text(vehicle.value(for:spec) ?? "—").font(.subheadline).fixedSize(horizontal:false,vertical:true).frame(width:148,alignment:.leading) }
                                        }.padding(.vertical,14)
                                        Divider().overlay(Color(white:0.12))
                                    }
                                }
                            }
                        }.padding(.bottom,20)
                    }
                }
            }.padding(20)
        }.sheet(isPresented:$adding) { AtlasComparePicker(state:state) }
    }
    private func visibleSpecs(group:String,vehicles:[AtlasVehicle]) -> [AtlasSpec] {
        state.catalog.specs.filter { spec in spec.group == group && vehicles.contains(where:{$0.value(for:spec) != nil}) && (!differences || Set(vehicles.map{$0.value(for:spec) ?? "—"}).count > 1) }
    }
}
struct AtlasComparePicker: View {
    @ObservedObject var state: AtlasAppState
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    var body: some View {
        NavigationStack {
            List(state.catalog.vehicles.filter {query.isEmpty || $0.searchText.contains(atlasNormalize(query))}) { vehicle in
                Button {state.toggleComparison(vehicle.id)} label: {
                    HStack(spacing:12) {
                        AtlasImage(address:vehicle.photos.first?.thumbnail ?? "").frame(width:72,height:54).clipShape(RoundedRectangle(cornerRadius:8))
                        VStack(alignment:.leading,spacing:5) {Text(vehicle.name).foregroundStyle(.primary);Text(vehicle.categoryName).font(.caption).foregroundStyle(.secondary)}
                        Spacer()
                        Image(systemName:state.comparisons.contains(vehicle.id) ? "checkmark.circle.fill" : "plus.circle").foregroundStyle(.white)
                    }
                }.disabled(!state.comparisons.contains(vehicle.id) && state.comparisons.count >= 3)
            }.searchable(text:$query,prompt:"搜索具体型号").navigationTitle("添加对比车型").navigationBarTitleDisplayMode(.inline)
                .toolbar {ToolbarItem(placement:.confirmationAction) {Button("完成") {dismiss()}}}
        }.preferredColorScheme(.dark).tint(.white)
    }
}
struct AtlasDetailScreen: View {
    @ObservedObject var state: AtlasAppState
    let router: AtlasRouter
    let initialID: String
    @State private var selectedID: String?
    @State private var selectedPhoto = 0
    @State private var gallery = false
    @State private var share = false
    @State private var photoCategory = "all"
    private var vehicle: AtlasVehicle {state.catalog.byID[selectedID ?? initialID] ?? state.catalog.byID[initialID]!}
    var body: some View {
        ScrollView {
            VStack(alignment:.leading,spacing:26) {
                heading
                if let family = state.catalog.familyByVehicle[vehicle.id], family.members.count > 1 { variants(family) }
                actions
                if !vehicle.photos.isEmpty { hero }
                metrics
                prose("简介",vehicle.overview)
                prose("发展历史",vehicle.development)
                prose("技术特点",vehicle.features)
                specifications
                organizations
                prose("车型关系",vehicle.relationship)
                if !vehicle.photos.isEmpty { photoGrid }
                references
                related
            }.padding(.horizontal,20).padding(.top,10).padding(.bottom,36)
        }.background(Color.black).tint(.white)
            .sheet(isPresented:$gallery) { AtlasGallery(photos:vehicle.photos,initial:selectedPhoto) }
            .sheet(isPresented:$share) { AtlasShareSheet(items:[vehicle.name,URL(string:"https://railatlas-6ae4931a.gongziming2025.chatgpt.site/#/series/\(vehicle.id)?variant=\(vehicle.id)")!]) }
    }
    private var heading: some View {
        VStack(alignment:.leading,spacing:14) {
            Text(vehicle.code).font(.caption.monospaced()).foregroundStyle(.secondary)
            Text(vehicle.name).font(.system(size:28,weight:.semibold)).fixedSize(horizontal:false,vertical:true)
            if !vehicle.englishName.isEmpty {Text(vehicle.englishName).font(.subheadline).foregroundStyle(.secondary)}
            Text(vehicle.summary).font(.subheadline).foregroundStyle(Color(white:0.68)).lineSpacing(5)
            Text(vehicle.countries.map {state.catalog.countryNames[$0] ?? $0}.joined(separator:" / ") + " · " + vehicle.categoryName).font(.caption).foregroundStyle(.secondary)
        }
    }
    private func variants(_ family: AtlasFamily) -> some View {
        ScrollView(.horizontal,showsIndicators:false) {
            HStack(spacing:8) {
                ForEach(family.members) { member in
                    Button {selectedID = member.id; selectedPhoto = 0; photoCategory = "all"; router.updateTitle(member.code)} label: {
                        Text(member.code).font(.subheadline.weight(.medium)).padding(.horizontal,16).padding(.vertical,11)
                            .background(member.id == vehicle.id ? Color.white : Color(white:0.11),in:Capsule()).foregroundStyle(member.id == vehicle.id ? .black : .white)
                    }.buttonStyle(.plain).accessibilityLabel("子型号 " + member.code)
                }
            }
        }
    }
    private var actions: some View {
        HStack(spacing:10) {
            Button {state.toggleFavorite(vehicle.id)} label: {Label(state.favorites.contains(where:{$0.id == vehicle.id}) ? "已收藏" : "收藏车型",systemImage:state.favorites.contains(where:{$0.id == vehicle.id}) ? "bookmark.fill" : "bookmark").frame(maxWidth:.infinity)}
            Button {state.toggleComparison(vehicle.id)} label: {Label(state.comparisons.contains(vehicle.id) ? "已加入对比" : "加入对比",systemImage:"arrow.left.arrow.right").frame(maxWidth:.infinity)}
            Button {share = true} label: {Image(systemName:"square.and.arrow.up")}.accessibilityLabel("分享车型")
        }.font(.caption).atlasGlassButtons().controlSize(.large).tint(.white)
    }
    private var hero: some View {
        VStack(alignment:.leading,spacing:10) {
            let photo = vehicle.photos[min(selectedPhoto,vehicle.photos.count-1)]
            Button {gallery = true} label: {AtlasImage(address:photo.full,full:true,fit:true).aspectRatio(4/3,contentMode:.fit).background(Color(white:0.05)).clipShape(RoundedRectangle(cornerRadius:16))}.buttonStyle(.plain).accessibilityLabel("查看车型照片")
            Text(photo.author + " · " + photo.license).font(.caption2).foregroundStyle(.secondary)
            if vehicle.photos.count > 1 {
                ScrollView(.horizontal,showsIndicators:false) {
                    HStack(spacing:8) {
                        ForEach(Array(vehicle.photos.enumerated()),id:\.element.id) { index,p in
                            Button {selectedPhoto = index} label: {AtlasImage(address:p.thumbnail).frame(width:86,height:64).clipShape(RoundedRectangle(cornerRadius:9)).overlay(RoundedRectangle(cornerRadius:9).stroke(index == selectedPhoto ? Color.white : .clear,lineWidth:2))}.buttonStyle(.plain).accessibilityLabel("照片 \(index+1)")
                        }
                    }.padding(2)
                }
            }
        }
    }
    private var metrics: some View {
        let keys = ["speed_operating","power_total","seats","cars"]
        let rows = keys.compactMap {key in state.catalog.specs.first(where:{$0.key == key})}.filter {vehicle.value(for:$0) != nil}
        return LazyVGrid(columns:[GridItem(.flexible()),GridItem(.flexible())],alignment:.leading,spacing:12) {
            ForEach(rows) { spec in VStack(alignment:.leading,spacing:8) {Text(spec.name).font(.caption).foregroundStyle(.secondary);Text(vehicle.value(for:spec) ?? "").font(.headline).fixedSize(horizontal:false,vertical:true)}.frame(maxWidth:.infinity,alignment:.leading).padding(16).background(Color(white:0.065),in:RoundedRectangle(cornerRadius:14)) }
        }
    }
    @ViewBuilder private func prose(_ title:String,_ text:String) -> some View {
        if !text.isEmpty { VStack(alignment:.leading,spacing:12) {Text(title).font(.title3.weight(.semibold));Text(text).font(.subheadline).foregroundStyle(Color(white:0.7)).lineSpacing(6).textSelection(.enabled)} }
    }
    private var specifications: some View {
        VStack(alignment:.leading,spacing:20) {
            ForEach(AtlasCatalog.groupNames,id:\.0) { group in
                let specs = state.catalog.specs.filter {$0.group == group.0 && vehicle.value(for:$0) != nil}
                if !specs.isEmpty {
                    VStack(alignment:.leading,spacing:0) {
                        Text(group.1).font(.title3.weight(.semibold)).padding(.bottom,10)
                        ForEach(specs) { spec in
                            HStack(alignment:.top,spacing:16) {Text(spec.name).font(.caption).foregroundStyle(.secondary).frame(width:104,alignment:.leading);Text(vehicle.value(for:spec) ?? "").font(.subheadline).frame(maxWidth:.infinity,alignment:.leading).textSelection(.enabled)}.padding(.vertical,13)
                            Divider().overlay(Color(white:0.12))
                        }
                    }
                }
            }
        }
    }
    private var organizations: some View {
        VStack(alignment:.leading,spacing:14) {
            if !vehicle.manufacturers.isEmpty {prose("制造商",vehicle.manufacturers.joined(separator:" / "))}
            if !vehicle.operators.isEmpty {prose("运营商",vehicle.operators.joined(separator:" / "))}
        }
    }
    private var photoGrid: some View {
        VStack(alignment:.leading,spacing:14) {
            Text("图片").font(.title3.weight(.semibold))
            Picker("图片类型",selection:$photoCategory) {
                Text("全部").tag("all")
                ForEach(Array(Set(vehicle.photos.map(\.category))).sorted(),id:\.self) { key in Text(["exterior":"外观","interior":"内部","cab":"驾驶室","detail":"机械细节","livery":"涂装","history":"历史照片","drawing":"图纸"][key] ?? key).tag(key) }
            }.pickerStyle(.menu).tint(.white)
            LazyVGrid(columns:[GridItem(.flexible()),GridItem(.flexible())],spacing:10) {
                ForEach(Array(vehicle.photos.enumerated()).filter {photoCategory == "all" || $0.element.category == photoCategory},id:\.element.id) { index,photo in
                    Button {selectedPhoto = index; gallery = true} label: {AtlasImage(address:photo.thumbnail).aspectRatio(4/3,contentMode:.fit).clipShape(RoundedRectangle(cornerRadius:12))}.buttonStyle(.plain).accessibilityLabel(photo.caption)
                }
            }
        }
    }
    private var references: some View {
        VStack(alignment:.leading,spacing:12) {
            if !vehicle.sources.isEmpty {
                Text("参考资料").font(.title3.weight(.semibold))
                ForEach(vehicle.sources) { source in
                    VStack(alignment:.leading,spacing:5) {
                        if let url = URL(string:source.url), ["http","https"].contains(url.scheme ?? "") {Link(source.title,destination:url).font(.subheadline)}
                        else {Text(source.title).font(.subheadline)}
                        Text(source.publisher).font(.caption).foregroundStyle(.secondary)
                    }.padding(.vertical,5)
                }
            }
        }
    }
    private var related: some View {
        let vehicles = vehicle.related.compactMap {state.catalog.byID[$0]}
        return VStack(alignment:.leading,spacing:14) {
            if !vehicles.isEmpty {
                Text("相关车型").font(.title3.weight(.semibold))
                LazyVGrid(columns:[GridItem(.flexible()),GridItem(.flexible())],spacing:12) {
                    ForEach(vehicles) {related in Button {router.showVehicle(related.id)} label: {AtlasVehicleCard(vehicle:related,subtitle:related.categoryName)}.buttonStyle(.plain)}
                }
            }
        }
    }
}
struct AtlasAboutScreen: View {
    let models: Int
    let photos: Int
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            List {
                Section {Text("RailAtlas").font(.title.weight(.semibold));Text("全球铁路车辆资料库").foregroundStyle(.secondary);Text("\(models) 款车型 · \(photos) 张照片")}
                Section("图片来源") {Text("每张图片的作者、许可及原文件链接均保留在图片查看器中。点击车型照片即可查看。").font(.subheadline)}
                Section("此设备") {Text("收藏和对比保存在此设备。车型资料可离线浏览；图片浏览后由系统缓存。").font(.subheadline)}
                Section {Text("版本 \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "") (\(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""))").foregroundStyle(.secondary)}
            }.navigationTitle("关于").navigationBarTitleDisplayMode(.inline).toolbar {ToolbarItem(placement:.confirmationAction) {Button("完成") {dismiss()}}}
        }.preferredColorScheme(.dark).tint(.white)
    }
}
