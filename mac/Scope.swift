import AppKit
import WebKit
import UniformTypeIdentifiers

@MainActor final class Scope: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    let base = URL(string: "http://127.0.0.1:52139/")!
    let root = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Projects/InterviewScope")
    let backend = Process()
    var closing = false
    var window: NSWindow!
    var view: WKWebView!

    func menu() {
        let bar = NSMenu()
        let main = bar.addItem(withTitle:"Interview Scope", action:nil, keyEquivalent:"")
        let app = NSMenu()
        main.submenu = app
        app.addItem(withTitle:"About Interview Scope", action:#selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent:"")
        app.addItem(.separator())
        app.addItem(withTitle:"Hide Interview Scope", action:#selector(NSApplication.hide(_:)), keyEquivalent:"h")
        app.addItem(withTitle:"Quit Interview Scope", action:#selector(NSApplication.terminate(_:)), keyEquivalent:"q")
        let file = NSMenu(title:"File")
        bar.addItem(withTitle:"File", action:nil, keyEquivalent:"").submenu = file
        file.addItem(withTitle:"New review", action:#selector(reset), keyEquivalent:"n").target = self
        file.addItem(withTitle:"Close", action:#selector(NSWindow.performClose(_:)), keyEquivalent:"w")
        let edit = NSMenu(title:"Edit")
        bar.addItem(withTitle:"Edit", action:nil, keyEquivalent:"").submenu = edit
        for (title, selector, key) in [("Undo","undo:","z"),("Cut","cut:","x"),("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")] {
            edit.addItem(withTitle:title, action:Selector(selector), keyEquivalent:key)
        }
        let win = NSMenu(title:"Window")
        bar.addItem(withTitle:"Window", action:nil, keyEquivalent:"").submenu = win
        win.addItem(withTitle:"Minimize", action:#selector(NSWindow.performMiniaturize(_:)), keyEquivalent:"m")
        win.addItem(withTitle:"Zoom", action:#selector(NSWindow.performZoom(_:)), keyEquivalent:"")
        NSApp.mainMenu = bar
    }

    @objc func reset() {
        let prompt = NSAlert()
        prompt.messageText = "Start a new review?"
        prompt.informativeText = "This will clear the open video and its report."
        prompt.addButton(withTitle:"Cancel")
        prompt.addButton(withTitle:"New review")
        if prompt.runModal() == .alertSecondButtonReturn { view.load(URLRequest(url:base)) }
    }
    func fail(_ hint:String) {
        if closing {return}
        closing = true
        let alert = NSAlert()
        alert.messageText = "Interview Scope could not start"
        alert.informativeText = hint
        alert.runModal()
        NSApp.terminate(nil)
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        menu()
        let config = WKWebViewConfiguration()
        config.preferences.isElementFullscreenEnabled = true
        config.mediaTypesRequiringUserActionForPlayback = []
        view = WKWebView(frame:.zero, configuration:config)
        view.uiDelegate = self
        view.navigationDelegate = self
        view.underPageBackgroundColor = NSColor(red:0.03,green:0.07,blue:0.1,alpha:1)
        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width:1280,height:860)
        window = NSWindow(contentRect:NSRect(x:0,y:0,width:min(1350,screen.width*0.93),height:min(900,screen.height*0.90)),styleMask:[.titled,.closable,.resizable,.miniaturizable], backing:.buffered, defer:false)
        window.isReleasedWhenClosed = false
        window.title = "Interview Scope"
        window.appearance = NSAppearance(named:.darkAqua)
        window.contentMinSize = NSSize(width:700,height:560)
        window.contentView = view
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        view.loadHTMLString("<body style='background:#081422;color:#67e4f7;display:grid;place-items:center;font:600 23px system-ui'>Interview Scope</body>",baseURL:nil)
        do {
            var env = ["HOME": NSHomeDirectory(), "PATH":"/opt/homebrew/bin:/usr/bin:/bin", "TMPDIR":NSTemporaryDirectory(), "PORT":"52139","SCOPE_PARENT":String(ProcessInfo.processInfo.processIdentifier)]
            let shell = Process()
            shell.executableURL = URL(fileURLWithPath:"/bin/zsh")
            shell.arguments = ["-ic", #"print -rn -- $'\n'SCOPE_KEY="$OPENAI_API_KEY""#]
            shell.currentDirectoryURL = FileManager.default.homeDirectoryForCurrentUser
            shell.standardInput = FileHandle.nullDevice
            let capture = Pipe()
            shell.standardOutput = capture
            shell.standardError = FileHandle.nullDevice
            try shell.run()
            let data = capture.fileHandleForReading.readDataToEndOfFile()
            shell.waitUntilExit()
            if let entry = String(decoding:data,as:UTF8.self).components(separatedBy:"\nSCOPE_KEY=").last, entry.hasPrefix("sk-") {
                env["OPENAI_API_KEY"] = String(entry.prefix(while:{!$0.isWhitespace}))
            }
            backend.currentDirectoryURL = root
            backend.executableURL = URL(fileURLWithPath:"/opt/homebrew/bin/node")
            backend.environment = env
            backend.arguments = ["server.mjs","--production"]
            backend.standardInput = FileHandle.nullDevice
            let startup = Pipe()
            backend.standardOutput = startup
            backend.standardError = FileHandle.nullDevice
            backend.terminationHandler = { [weak self] _ in
                DispatchQueue.main.async { [weak self] in self?.fail("Check that port 52139 is free and ~/Projects/InterviewScope is installed.") }
            }
            try backend.run()
            DispatchQueue.global().async { [weak self] in
                let msg = String(decoding:startup.fileHandleForReading.availableData, as:UTF8.self)
                DispatchQueue.main.async { [weak self] in
                    guard let self, !self.closing, msg.contains(self.base.host!) else { return }
                    self.view.load(URLRequest(url:self.base,cachePolicy:.reloadIgnoringLocalCacheData))
                }
            }
        } catch {fail(error.localizedDescription)}
    }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = ["mp4","webm","mov"].compactMap {UTType(filenameExtension:$0)}
        panel.allowsMultipleSelection = false
        panel.beginSheetModal(for:window){ result in completionHandler(result == .OK ? panel.urls : nil) }
    }
    func webView(_ webView:WKWebView, decidePolicyFor action:WKNavigationAction, decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        guard let url = action.request.url else {decisionHandler(.cancel);return}
        if url.scheme=="blob" && action.shouldPerformDownload {decisionHandler(.download);return}
        if url.scheme=="https" && action.navigationType == .linkActivated {NSWorkspace.shared.open(url)}
        decisionHandler((url.absoluteString=="about:blank" || url.absoluteString.hasPrefix(base.absoluteString)) ? .allow : .cancel)
    }
    func webView(_ webView:WKWebView,navigationAction:WKNavigationAction,didBecome download:WKDownload){ download.delegate=self }
    func download(_ download:WKDownload,decideDestinationUsing response:URLResponse,suggestedFilename:String,completionHandler:@escaping(URL?)->Void){
        let dialog = NSSavePanel()
        dialog.nameFieldStringValue = (suggestedFilename as NSString).lastPathComponent
        dialog.beginSheetModal(for:window){result in completionHandler(result == .OK ? dialog.url:nil)}
    }
    func download(_ download:WKDownload,didFailWithError error:Error,resumeData:Data?){
        if (error as NSError).code != NSURLErrorCancelled {NSAlert(error:error).runModal()}
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool { true }
    func applicationWillTerminate(_ notification:Notification){
        closing=true
        if backend.isRunning { backend.terminate() }
    }
}
MainActor.assumeIsolated {
let app = NSApplication.shared
let delegate = Scope()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
}
