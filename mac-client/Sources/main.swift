import AppKit
import WebKit

let flow = FlowClient()
let app = NSApplication.shared
app.setActivationPolicy(.regular)
app.delegate = flow
app.run()
