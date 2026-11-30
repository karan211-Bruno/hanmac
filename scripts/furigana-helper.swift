import Foundation
import CoreFoundation

struct TokenOutput: Codable {
    let surface: String
    let reading: String?
}

let input = FileHandle.standardInput.readDataToEndOfFile()
guard let text = String(data: input, encoding: .utf8), !text.isEmpty else {
    print("[]")
    exit(0)
}

let cfText = text as CFString
let totalLen = CFStringGetLength(cfText)
let locale = CFLocaleCreate(kCFAllocatorDefault, CFLocaleIdentifier("ja_JP" as CFString))
guard let tokenizer = CFStringTokenizerCreate(
    kCFAllocatorDefault,
    cfText,
    CFRangeMake(0, totalLen),
    kCFStringTokenizerUnitWordBoundary,
    locale
) else {
    print("[]")
    exit(0)
}

var results: [TokenOutput] = []
var cursor = 0

while CFStringTokenizerAdvanceToNextToken(tokenizer) != [] {
    let range = CFStringTokenizerGetCurrentTokenRange(tokenizer)
    if range.location > cursor {
        let gapRange = CFRangeMake(cursor, range.location - cursor)
        if let gapStr = CFStringCreateWithSubstring(kCFAllocatorDefault, cfText, gapRange) as String? {
            results.append(TokenOutput(surface: gapStr, reading: nil))
        }
    }
    if let tokenStr = CFStringCreateWithSubstring(kCFAllocatorDefault, cfText, range) as String? {
        var readingStr: String? = nil
        if let latin = CFStringTokenizerCopyCurrentTokenAttribute(
            tokenizer,
            kCFStringTokenizerAttributeLatinTranscription
        ) as? String, !latin.isEmpty {
            let mutable = NSMutableString(string: latin) as CFMutableString
            CFStringTransform(mutable, nil, kCFStringTransformLatinHiragana, false)
            readingStr = mutable as String
        }
        results.append(TokenOutput(surface: tokenStr, reading: readingStr))
    }
    cursor = range.location + range.length
}

if cursor < totalLen {
    let tailRange = CFRangeMake(cursor, totalLen - cursor)
    if let tailStr = CFStringCreateWithSubstring(kCFAllocatorDefault, cfText, tailRange) as String? {
        results.append(TokenOutput(surface: tailStr, reading: nil))
    }
}

let encoder = JSONEncoder()
if let data = try? encoder.encode(results), let json = String(data: data, encoding: .utf8) {
    print(json)
} else {
    print("[]")
}
