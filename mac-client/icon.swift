import AppKit
import Foundation
let imageText = try String(contentsOfFile:CommandLine.arguments[1],encoding:.utf8)
    .replacingOccurrences(of:"currentColor",with:"#FFFFFF")
    .replacingOccurrences(of:"viewBox=",with:"width=\"860\" height=\"600\" viewBox=")
guard let mark = NSImage(data: Data(imageText.utf8)) else{fatalError("RF logo")}
let folder=URL(fileURLWithPath:CommandLine.arguments[2])
try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
for dimension in [16,32,128,256,512] {
    for density in [1,2] {
        let dim=dimension*density, scale=CGFloat(dim)/1024
        let bitmap=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:dim,pixelsHigh:dim,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:bitmap)
        NSGraphicsContext.current?.cgContext.scaleBy(x:scale,y:scale)
        let tile=NSBezierPath(roundedRect:NSRect(x:78,y:78,width:868,height:868),xRadius:209,yRadius:209)
        let light=NSColor(srgbRed:0.24,green:0.51,blue:0.40,alpha:1)
        let dark=NSColor(srgbRed:0.045,green:0.27,blue:0.215,alpha:1)
        NSGradient(starting:light,ending:dark)!.draw(in:tile,angle:-82)
        mark.draw(in:NSRect(x:203,y:296,width:618,height:432))
        NSGraphicsContext.restoreGraphicsState()
        let name = "icon_\(dimension)x\(dimension)" + (density==2 ? "@2x" : "") + ".png"
        try bitmap.representation(using:.png,properties:[:])!.write(to:folder.appendingPathComponent(name))
    }
}
