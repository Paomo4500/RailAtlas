import AppKit
import ImageIO
import UniformTypeIdentifiers

// Reuses the train mark in app.js; no external artwork or image license added.
let image = NSImage(size: NSSize(width: 1024, height: 1024))
image.lockFocus()
NSColor.black.setFill()
NSRect(x: 0, y: 0, width: 1024, height: 1024).fill()
let context = NSGraphicsContext.current!.cgContext
context.translateBy(x: 128, y: 896)
context.scaleBy(x: 32, y: -32)
NSColor.white.setStroke()
let body = NSBezierPath(roundedRect: NSRect(x: 6, y: 3, width: 12, height: 16), xRadius: 4, yRadius: 4)
body.lineWidth = 1.3
body.stroke()
let lines = NSBezierPath()
lines.lineWidth = 1.3
lines.lineCapStyle = .round
for points: [NSPoint] in [
    [NSPoint(x: 9, y: 3), NSPoint(x: 9, y: 10), NSPoint(x: 15, y: 10), NSPoint(x: 15, y: 3)],
    [NSPoint(x: 6, y: 12), NSPoint(x: 18, y: 12)],
    [NSPoint(x: 8, y: 22), NSPoint(x: 10, y: 19)],
    [NSPoint(x: 16, y: 22), NSPoint(x: 14, y: 19)]
] {
    lines.move(to: points[0])
    for point in points.dropFirst() { lines.line(to: point) }
}
lines.stroke()
NSColor.white.setFill()
for x in [8.3, 14.3] { NSBezierPath(ovalIn: NSRect(x: x, y: 14.3, width: 1.4, height: 1.4)).fill() }
image.unlockFocus()
let bitmap = NSBitmapImageRep(data: image.tiffRepresentation!)!
let output = CGContext(data: nil, width: 1024, height: 1024, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
output.draw(bitmap.cgImage!, in: CGRect(x: 0, y: 0, width: 1024, height: 1024))
let destination = CGImageDestinationCreateWithURL(URL(fileURLWithPath: CommandLine.arguments[1]) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(destination, output.makeImage()!, nil)
guard CGImageDestinationFinalize(destination) else { fatalError("Cannot write icon") }
