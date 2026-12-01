import AppKit
import PDFKit
import Foundation

final class PrintAppDelegate: NSObject, NSApplicationDelegate {
    let pdfPath: String
    let jobTitle: String
    let landscape: Bool

    init(pdfPath: String, jobTitle: String, landscape: Bool) {
        self.pdfPath = pdfPath
        self.jobTitle = jobTitle
        self.landscape = landscape
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        DispatchQueue.main.async {
            self.runPrintDialog()
        }
    }

    private func runPrintDialog() {
        let url = URL(fileURLWithPath: pdfPath)
        guard let doc = PDFDocument(url: url) else {
            fputs("tooword-print: failed to load PDF at \(pdfPath)\n", stderr)
            exit(1)
        }

        let printInfo = (NSPrintInfo.shared.copy() as? NSPrintInfo) ?? NSPrintInfo()
        printInfo.orientation = landscape ? .landscape : .portrait
        printInfo.horizontalPagination = .fit
        printInfo.verticalPagination = .fit
        printInfo.isHorizontallyCentered = true
        printInfo.isVerticallyCentered = true
        printInfo.topMargin = 0
        printInfo.bottomMargin = 0
        printInfo.leftMargin = 0
        printInfo.rightMargin = 0

        guard let op = doc.printOperation(for: printInfo, scalingMode: .pageScaleNone, autoRotate: true) else {
            fputs("tooword-print: failed to create NSPrintOperation\n", stderr)
            exit(1)
        }

        op.jobTitle = jobTitle
        op.showsPrintPanel = true
        op.showsProgressPanel = true
        op.printPanel.options = [
            .showsCopies,
            .showsPageRange,
            .showsPaperSize,
            .showsOrientation,
            .showsScaling,
            .showsPreview
        ]

        NSApp.activate(ignoringOtherApps: true)
        let ok = op.run()
        exit(ok ? 0 : 2)
    }
}

let args = CommandLine.arguments
guard args.count >= 2 else {
    fputs("Usage: tooword-print <pdf-path> [job-title] [portrait|landscape]\n", stderr)
    exit(1)
}

let pdfPath = args[1]
let jobTitle = args.count >= 3 && !args[2].isEmpty ? args[2] : "Tooword"
let landscape = args.count >= 4 && args[3].lowercased() == "landscape"

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = PrintAppDelegate(pdfPath: pdfPath, jobTitle: jobTitle, landscape: landscape)
app.delegate = delegate
app.run()
