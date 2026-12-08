import SwiftUI
import UIKit

struct AtlasGallery: View {
    let photos: [AtlasPhoto]
    let initial: Int
    @Environment(\.dismiss) private var dismiss
    @State private var index: Int
    @State private var sharing = false
    init(photos:[AtlasPhoto],initial:Int) {self.photos = photos; self.initial = initial; _index = State(initialValue:min(max(initial,0),max(0,photos.count-1)))}
    var body: some View {
        VStack(spacing:0) {
            HStack {
                Button {dismiss()} label: {Image(systemName:"xmark").frame(width:44,height:44)}.accessibilityLabel("关闭图片")
                Spacer()
                Text("\(index+1) / \(photos.count)").font(.caption).foregroundStyle(.secondary)
                Spacer()
                Button {sharing = true} label: {Image(systemName:"square.and.arrow.up").frame(width:44,height:44)}.accessibilityLabel("分享照片")
            }.padding(.horizontal,12)
            TabView(selection:$index) {
                ForEach(Array(photos.enumerated()),id:\.element.id) { i,photo in AtlasZoomPhoto(photo:photo).tag(i) }
            }.tabViewStyle(.page(indexDisplayMode:.never))
            if photos.indices.contains(index) {
                let photo = photos[index]
                VStack(alignment:.leading,spacing:9) {
                    Text(photo.caption).font(.subheadline).textSelection(.enabled)
                    Text(photo.author + " · " + photo.license + (photo.date.isEmpty ? "" : " · " + photo.date)).font(.caption).foregroundStyle(.secondary)
                    HStack(spacing:24) {
                        if let url = URL(string:photo.sourceURL), ["http","https"].contains(url.scheme ?? "") {Link("原文件与作者",destination:url)}
                        if let url = URL(string:photo.licenseURL), ["http","https"].contains(url.scheme ?? "") {Link("许可协议",destination:url)}
                    }.font(.caption)
                }.frame(maxWidth:.infinity,alignment:.leading).padding(20)
            }
        }.background(Color.black).preferredColorScheme(.dark).tint(.white)
        .sheet(isPresented:$sharing) { if photos.indices.contains(index), let url = URL(string:photos[index].sourceURL) {AtlasShareSheet(items:[photos[index].caption,url])} }
    }
}
struct AtlasZoomPhoto: View {
    let photo: AtlasPhoto
    @State private var image: UIImage?
    @State private var failed = false
    var body: some View {
        ZStack {
            Color.black
            if let image = image { AtlasZoomScroll(image:image) }
            else if failed {AtlasEmpty(symbol:"photo",title:"图片暂时无法载入",message:"可以稍后重试或查看原文件。")}
            else {ProgressView().tint(.gray)}
        }.task(id:photo.id) {
            let value = await AtlasImageRepository.shared.image(photo.full,full:true)
            if !Task.isCancelled {image = value; failed = value == nil}
        }
    }
}
struct AtlasZoomScroll: UIViewRepresentable {
    let image: UIImage
    func makeUIView(context:Context) -> NativeZoomScroll {let view = NativeZoomScroll(); view.imageView.image = image; return view}
    func updateUIView(_ view:NativeZoomScroll,context:Context) {view.imageView.image = image}
}
final class NativeZoomScroll: UIScrollView, UIScrollViewDelegate {
    let imageView = UIImageView()
    override init(frame:CGRect) {
        super.init(frame:frame)
        delegate = self; minimumZoomScale = 1; maximumZoomScale = 5
        showsHorizontalScrollIndicator = false; showsVerticalScrollIndicator = false
        imageView.contentMode = .scaleAspectFit
        addSubview(imageView)
        let doubleTap = UITapGestureRecognizer(target:self,action:#selector(toggleZoom(_:)))
        doubleTap.numberOfTapsRequired = 2; addGestureRecognizer(doubleTap)
    }
    required init?(coder:NSCoder) {fatalError("init(coder:) has not been implemented")}
    override func layoutSubviews() {
        super.layoutSubviews()
        if zoomScale == 1 {imageView.frame = CGRect(origin:.zero,size:bounds.size); contentSize = bounds.size}
    }
    func viewForZooming(in scrollView:UIScrollView) -> UIView? {imageView}
    @objc private func toggleZoom(_ tap:UITapGestureRecognizer) {
        if zoomScale > 1 {setZoomScale(1,animated:true)}
        else {let center = tap.location(in:imageView); zoom(to:CGRect(x:center.x-bounds.width/6,y:center.y-bounds.height/6,width:bounds.width/3,height:bounds.height/3),animated:true)}
    }
}
