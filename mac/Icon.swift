import AppKit
let dir = URL(fileURLWithPath:".local/Scope.iconset", isDirectory:true)
try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
for size in [16,32,128,256,512] {
  for scale in 1...2 {
    let n = size * scale
    let image = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:image)
    let t=NSAffineTransform()
    t.scale(by:CGFloat(n)/1024)
    t.concat()
    let p=NSBezierPath(roundedRect:NSRect(x:92,y:92,width:840,height:840),xRadius:186,yRadius:186)
    NSGradient(starting:NSColor(red:0.016,green:0.06,blue:0.14,alpha:1),ending:NSColor(red:0.06,green:0.24,blue:0.32,alpha:1))!.draw(in:p,angle:70)
    NSColor(red:0.24,green:0.6,blue:0.7,alpha:0.5).setStroke()
    p.lineWidth=7
    p.stroke()
    for (i,h) in [96,260,432,150,317,516,237,119].enumerated(){
      let x=512+CGFloat(i)*83-7*41.5
      let bar=NSBezierPath(roundedRect:NSRect(x:x-25,y:512-CGFloat(h)/2,width:50,height:CGFloat(h)),xRadius:25,yRadius:25)
      NSColor(red:0.38,green:0.87+CGFloat(i)*0.012,blue:1-CGFloat(i)*0.035,alpha:1).setFill()
      bar.fill()
    }
    let name = "icon_\(size)x\(size)"+(scale==2 ? "@2x":"")+".png"
    try image.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent(name))
  }
}
