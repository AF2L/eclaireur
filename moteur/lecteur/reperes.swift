import Foundation
import Vision

// Où sont les personnes, les visages, les chiens, les chats et ce qui se détache du fond : « zoome sur la personne du milieu ».
// C'est Vision, l'outil d'Apple installé avec macOS, qui regarde. Il donne des places, jamais des noms : il ne sait pas qui est sur la photo.

/// Chaque place est donnée de 0 à 1, depuis le coin en haut à gauche : gauche, haut, largeur, hauteur.
private func place(_ r: CGRect) -> [Double] { [arrondi(r.minX), arrondi(1 - r.maxY), arrondi(r.width), arrondi(r.height)] }

func reperer(_ d: Dico) throws -> Dico {
    guard let f = d["f"] as? String else { throw Refus("fichier manquant") }
    let i = try chargerImage(f, cote: 2000), corps = VNDetectHumanRectanglesRequest(), bustes = VNDetectHumanRectanglesRequest(), visages = VNDetectFaceRectanglesRequest(), betes = VNRecognizeAnimalsRequest()
    corps.upperBodyOnly = false; bustes.upperBodyOnly = true
    try VNImageRequestHandler(cgImage: i).perform([corps, bustes, visages, betes])
    var r: Dico = ["corps": (corps.results ?? []).map { place($0.boundingBox) }, "bustes": (bustes.results ?? []).map { place($0.boundingBox) }, "visages": (visages.results ?? []).filter { $0.confidence > 0.4 }.map { place($0.boundingBox) },
                   "betes": (betes.results ?? []).compactMap { o -> Dico? in guard let l = o.labels.first else { return nil }; return ["quoi": l.identifier == "Dog" ? "chien" : "chat", "b": place(o.boundingBox)] }]
    // Un dessin, une mascotte, une statue : Vision n'y voit pas toujours une personne, mais sait dire ce qui se détache du fond.
    if (corps.results ?? []).isEmpty, (bustes.results ?? []).isEmpty, (visages.results ?? []).isEmpty { r["objets"] = (try? detaches(i)) ?? [] }
    return r
}

private func detaches(_ i: CGImage) throws -> [[Double]] {
    let q = VNGenerateForegroundInstanceMaskRequest(); try VNImageRequestHandler(cgImage: i).perform([q])
    guard let m = q.results?.first?.instanceMask else { return [] }
    CVPixelBufferLockBaseAddress(m, .readOnly); defer { CVPixelBufferUnlockBaseAddress(m, .readOnly) }
    guard CVPixelBufferGetPixelFormatType(m) == kCVPixelFormatType_OneComponent8, let p = CVPixelBufferGetBaseAddress(m)?.assumingMemoryBound(to: UInt8.self) else { return [] }
    let W = CVPixelBufferGetWidth(m), H = CVPixelBufferGetHeight(m), pas = CVPixelBufferGetBytesPerRow(m); var b: [UInt8: (Int, Int, Int, Int)] = [:]
    for y in 0..<H { for x in 0..<W { let n = p[y * pas + x]; if n == 0 { continue }; let v = b[n] ?? (x, y, x, y); b[n] = (min(v.0, x), min(v.1, y), max(v.2, x), max(v.3, y)) } }
    return b.values.map { [arrondi(CGFloat($0.0) / CGFloat(W)), arrondi(CGFloat($0.1) / CGFloat(H)), arrondi(CGFloat($0.2 - $0.0 + 1) / CGFloat(W)), arrondi(CGFloat($0.3 - $0.1 + 1) / CGFloat(H))] }.filter { $0[2] * $0[3] > 0.002 }
}
