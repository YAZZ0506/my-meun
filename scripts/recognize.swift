import Foundation
import Vision

// 只从标准输入取这一次的 JPEG。独立进程结束后不保留图片或识别结果。
do {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["zh-Hans", "en-US"]
    request.usesLanguageCorrection = true
    let handler = VNImageRequestHandler(data: data, options: [:])
    try handler.perform([request])
    let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
    FileHandle.standardOutput.write(Data(lines.joined(separator: "\n").utf8))
} catch {
    exit(1)
}
