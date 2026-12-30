#if ESSAI
import AppKit
import AVFoundation
import WebKit

/// Seulement dans la version d'essai : essais/pilote.mjs conduit la vraie fenêtre, loin de l'écran, et lui fait entendre des sons enregistrés. Jamais le micro.
@MainActor final class Pilote {
    unowned let a: Application; let theatre = Theatre(), garde = Factice(); var film: Film?; let sansMoteur = ProcessInfo.processInfo.environment["ECLAIREUR_SANS_MOTEUR"] != nil
    init(_ a: Application) { self.a = a }
    /// Vrai si l'essai apporte son propre moteur et donne l'adresse.
    func prendre() -> Bool {
        NSApp.setActivationPolicy(.accessory); a.oreille.source = { [theatre] in theatre.neuf() }; a.accords.gardien = garde
        a.page.perform(NSSelectorFromString("_setWindowOcclusionDetectionEnabled:"), with: nil) // hors de l'écran, la page doit vivre comme si on la voyait
        let muet = NSSelectorFromString("_setPageMuted:"); unsafeBitCast(a.page.method(for: muet), to: (@convention(c) (AnyObject, Selector, UInt) -> Void).self)(a.page, muet, 1) // aucun essai ne fait de bruit dans la pièce
        let c = a.page.configuration.userContentController; c.add(Erreurs(self), name: "erreurs")
        c.addUserScript(WKUserScript(source: "addEventListener('error', e => webkit.messageHandlers.erreurs.postMessage(String(e.error?.stack || e.message || ('introuvable : ' + (e.target?.src || e.target?.href)))), true); addEventListener('unhandledrejection', e => webkit.messageHandlers.erreurs.postMessage('promesse : ' + (e.reason?.stack || e.reason)));", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        var reste = Data()
        FileHandle.standardInput.readabilityHandler = { h in
            let d = h.availableData; if d.isEmpty { h.readabilityHandler = nil; DispatchQueue.main.async { NSApp.terminate(nil) }; return }; reste.append(d)
            while let i = reste.firstIndex(of: 10) { let l = Data(reste[reste.startIndex..<i]); reste = Data(reste[(i + 1)...]); if let m = try? JSONSerialization.jsonObject(with: l) as? [String: Any] { DispatchQueue.main.async { MainActor.assumeIsolated { self.faire(m) } } } }
        }
        a.fenetre.styleMask = [.borderless]; a.fenetre.setFrame(NSRect(x: -9000, y: 200, width: 1400, height: 880), display: true); a.fenetre.orderBack(nil); a.fenetre.makeFirstResponder(a.page); ecrire(["pilote": 1])
        if !sansMoteur { a.moteur.surMessage = { [unowned self] m in ecrire(["moteur": m]); if m["choisir"] == nil { a.duMoteur(m) } }; a.moteur.surArret = { [unowned self] in a.moteurTombe() }; a.demarrer() }
        return true
    }
    func ecrire(_ d: [String: Any]) { if var l = try? JSONSerialization.data(withJSONObject: d) { l.append(10); try? FileHandle.standardOutput.write(contentsOf: l) } }
    func faire(_ m: [String: Any]) {
        let id = m["id"] as? Int ?? 0, v = a.page, n = a.fenetre.windowNumber; func fini(_ r: Any = NSNull()) { ecrire(["id": id, "r": r]) }
        let x = m["x"] as? Double ?? 0, y = m["y"] as? Double ?? 0, ou = NSPoint(x: x, y: v.bounds.height - y), t = ProcessInfo.processInfo.systemUptime
        func souris(_ k: NSEvent.EventType) -> NSEvent { let e = NSEvent.mouseEvent(with: k, location: ou, modifierFlags: [], timestamp: t, windowNumber: n, context: nil, eventNumber: 0, clickCount: k == .mouseMoved ? 0 : 1, pressure: k == .leftMouseDown || k == .leftMouseDragged ? 1 : 0)!; e.cgEvent?.setIntegerValueField(.mouseEventDeltaX, value: 1); return e }
        // Le Mac mêle le vrai bouton de la souris à ces faux clics : si l'humain clique ailleurs au même instant, le clic d'essai se perd. On attend qu'il ait relâché.
        if ["mousePressed", "mouseReleased"].contains(m["faire"] as? String), NSEvent.pressedMouseButtons != 0 { nonisolated(unsafe) let encore = m; DispatchQueue.main.asyncAfter(deadline: .now() + 0.02) { MainActor.assumeIsolated { self.faire(encore) } }; return }
        switch m["faire"] as? String {
        case "aller": a.porte = URL(string: m["url"] as! String)!.port ?? 80; v.load(URLRequest(url: URL(string: m["url"] as! String)!)); fini()
        case "avant": v.configuration.userContentController.addUserScript(WKUserScript(source: m["js"] as! String, injectionTime: .atDocumentStart, forMainFrameOnly: true)); fini()
        case "js": v.callAsyncJavaScript("const r = await (\(m["js"] as! String)); return JSON.stringify(r === undefined ? null : r)", arguments: [:], in: nil, in: .page) { [self] r in switch r { case .success(let s): fini(s ?? "null"); case .failure(let e): ecrire(["id": id, "erreur": ((e as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String) ?? e.localizedDescription]) } }
        case "taille": a.fenetre.setFrame(NSRect(x: -9000, y: 200, width: m["w"] as! Double, height: m["h"] as! Double), display: true); fini()
        case "mouseMoved": v.mouseMoved(with: souris(.mouseMoved)); fini()
        case "mousePressed": v.mouseDown(with: souris(.leftMouseDown)); fini()
        case "mouseTenu": v.mouseDragged(with: souris(.leftMouseDragged)); fini()
        case "mouseReleased": v.mouseUp(with: souris(.leftMouseUp)); fini()
        case "molette": let c = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: Int32(-(m["dy"] as? Double ?? 0)), wheel2: 0, wheel3: 0)!; c.location = CGPoint(x: ou.x, y: NSScreen.screens[0].frame.height - ou.y); if let e = NSEvent(cgEvent: c) { v.scrollWheel(with: e) }; fini()
        case "touche": for k in [NSEvent.EventType.keyDown, .keyUp] { if let e = NSEvent.keyEvent(with: k, location: .zero, modifierFlags: [], timestamp: t, windowNumber: n, context: nil, characters: m["lettre"] as! String, charactersIgnoringModifiers: m["lettre"] as! String, isARepeat: false, keyCode: UInt16(m["code"] as! Int)) { k == .keyDown ? v.keyDown(with: e) : v.keyUp(with: e) } }; fini()
        case "photo": v.takeSnapshot(with: nil) { i, _ in if let i, let d = i.tiffRepresentation, let b = NSBitmapImageRep(data: d), let p = b.representation(using: .png, properties: [:]) { try? p.write(to: URL(fileURLWithPath: m["ou"] as! String)) }; MainActor.assumeIsolated { fini() } }
        case "filmer": film = Film(v, URL(fileURLWithPath: m["ou"] as! String), m["l"] as! Int, m["h"] as! Int); film!.tourner { fini($0) }
        case "coupez": let f = film; film = nil; if let f { f.finir { fini($0) } } else { fini() }
        case "fond": theatre.fond = (m["fichier"] as? String).flatMap(theatre.lire); theatre.force = Float(m["force"] as? Double ?? 0); fini(theatre.fond != nil)
        case "son": theatre.jouer(m["fichier"] as! String); fini()
        case "choisi": a.moteur.dire(["choisi": m["n"] as! Int, "chemin": m["chemin"] as! String]); fini()
        case "titre": fini(a.fenetre.title)
        case "accords": garde.regler(m["met"] as? [String: Any] ?? [:]); fini(garde.journal)
        case "menu": let i = a.menu().items.compactMap(\.submenu).flatMap(\.items).first { $0.title == m["titre"] as? String }; if let i, let s = i.action { NSApp.sendAction(s, to: a, from: nil) }; fini(i != nil)
        case "panneau": let o = NSOpenPanel(); o.directoryURL = URL(fileURLWithPath: m["chemin"] as! String); a.choisir(m["n"] as! Int, o); DispatchQueue.main.asyncAfter(deadline: .now() + 1) { MainActor.assumeIsolated { let vue = o.isVisible && self.a.fenetre.attachedSheet === o; self.a.fenetre.endSheet(o, returnCode: .OK); fini(vue) } } // la vraie fenêtre de choix, comme si on cliquait sur « Montrer »
        case "fermer": fini(); a.fenetre.performClose(nil); if a.fenetre.isVisible { a.fenetre.close() } // comme le bouton rouge
        default: ecrire(["id": id, "erreur": "inconnu"]) }
    }
}
/// Un faux Mac pour les autorisations : aucun essai n'ouvre une vraie fenêtre d'autorisation, ni les vrais réglages. Sans consigne, tout est accordé.
@MainActor final class Factice: Gardien {
    var micro = "oui", disque = true, dossiers: [String] = [], reponse = "oui", journal: [String] = []
    init() { if let t = ProcessInfo.processInfo.environment["ECLAIREUR_ACCORDS"], let d = try? JSONSerialization.jsonObject(with: Data(t.utf8)) as? [String: Any] { regler(d) } }
    func regler(_ d: [String: Any]) { micro = d["micro"] as? String ?? micro; disque = d["disque"] as? Bool ?? disque; dossiers = d["fermes"] as? [String] ?? dossiers; reponse = d["reponse"] as? String ?? reponse }
    func demanderMicro() async { journal.append("micro ?"); try? await Task.sleep(for: .milliseconds(400)); micro = reponse; journal.append("micro : \(reponse)") }
    func fermes() async -> [String] { journal.append("dossiers ?"); try? await Task.sleep(for: .milliseconds(200)); return dossiers }
    func reglages(_ page: String) { journal.append("réglages \(page)") }
    func rouvrir() { LeMac.relancer(ProcessInfo.processInfo.environment["ECLAIREUR_OUVRIR"] ?? "/usr/bin/true", Bundle.main.bundlePath) }
}
/// Filme la page elle-même, image par image, à leur heure exacte (video/filmer.mjs). Ni l'écran de l'humain, ni une autre fenêtre.
@MainActor final class Film {
    let v: WKWebView, w: AVAssetWriter, e: AVAssetWriterInput, p: AVAssetWriterInputPixelBufferAdaptor, l: Int, h: Int; var debut: Double?, images = 0, tourne = true, dernier = 0.0, fin: ((Any) -> Void)?
    init(_ v: WKWebView, _ ou: URL, _ l: Int, _ h: Int) {
        try? FileManager.default.removeItem(at: ou); self.v = v; self.l = l; self.h = h; w = try! AVAssetWriter(outputURL: ou, fileType: .mp4)
        e = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: l, AVVideoHeightKey: h, AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 60_000_000, AVVideoMaxKeyFrameIntervalKey: 30]]); e.expectsMediaDataInRealTime = true
        p = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: e, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: l, kCVPixelBufferHeightKey as String: h]); w.add(e); w.startWriting(); w.startSession(atSourceTime: .zero)
    }
    func tourner(_ pret: @escaping (Any) -> Void) {
        guard tourne else { e.markAsFinished(); let r: [String: Any] = ["images": images, "duree": dernier]; w.finishWriting { DispatchQueue.main.async { MainActor.assumeIsolated { self.fin?(r) } } }; return }
        let la = Date().timeIntervalSince1970, c = WKSnapshotConfiguration(); c.afterScreenUpdates = false
        v.takeSnapshot(with: c) { i, _ in MainActor.assumeIsolated {
            var t = la; if let i, let g = i.cgImage(forProposedRect: nil, context: nil, hints: nil), self.e.isReadyForMoreMediaData, let bassin = self.p.pixelBufferPool {
                if self.debut == nil { self.debut = la; pret(["debut": la * 1000, "l": g.width, "h": g.height]) }; t = la - self.debut!; var b: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, bassin, &b)
                if let b { CVPixelBufferLockBaseAddress(b, []); let x = CGContext(data: CVPixelBufferGetBaseAddress(b), width: self.l, height: self.h, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b), space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!; x.interpolationQuality = .high; x.draw(g, in: CGRect(x: 0, y: 0, width: self.l, height: self.h)); CVPixelBufferUnlockBaseAddress(b, []); if self.images == 0 || t > self.dernier { self.p.append(b, withPresentationTime: CMTime(seconds: t, preferredTimescale: 90000)); self.dernier = t; self.images += 1 } } }
            let reste = max(0.001, 1.0 / 30 - (Date().timeIntervalSince1970 - la)); DispatchQueue.main.asyncAfter(deadline: .now() + reste) { MainActor.assumeIsolated { self.tourner(pret) } } } }
    }
    func finir(_ f: @escaping (Any) -> Void) { fin = f; tourne = false }
}
final class Erreurs: NSObject, WKScriptMessageHandler { unowned let p: Pilote; init(_ p: Pilote) { self.p = p }; func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { p.ecrire(["probleme": String(describing: m.body)]) } }

/// Un micro de théâtre : un léger souffle en continu, et les sons qu'on lui donne, à la vraie vitesse.
@MainActor final class Theatre {
    private var file: [AVAudioPCMBuffer] = []; static let f = AVAudioFormat(standardFormatWithSampleRate: 48000, channels: 2)!
    /// Un bruit de fond qui tourne sans arrêt derrière la voix : une conversation, de la musique.
    var fond: AVAudioPCMBuffer?, force: Float = 0; private var tour = 0
    func jouer(_ chemin: String) { if let r = lire(chemin) { file.append(r) } }
    func lire(_ chemin: String) -> AVAudioPCMBuffer? { guard let a = try? AVAudioFile(forReading: URL(fileURLWithPath: chemin)), let c = AVAudioConverter(from: a.processingFormat, to: AVAudioFormat(standardFormatWithSampleRate: 48000, channels: 1)!) else { return nil }
        let b = AVAudioPCMBuffer(pcmFormat: a.processingFormat, frameCapacity: AVAudioFrameCount(a.length))!; try? a.read(into: b); let r = AVAudioPCMBuffer(pcmFormat: c.outputFormat, frameCapacity: AVAudioFrameCount(Double(a.length) * 48000 / a.processingFormat.sampleRate) + 64)!; var d = false; c.convert(to: r, error: nil) { _, e in if d { e.pointee = .endOfStream; return nil }; d = true; e.pointee = .haveData; return b }; return r }
    func neuf() -> Source { Scene(self) }
    private var ou = 0
    fileprivate func suite(_ n: Int) -> AVAudioPCMBuffer { let b = AVAudioPCMBuffer(pcmFormat: Self.f, frameCapacity: AVAudioFrameCount(n))!; b.frameLength = AVAudioFrameCount(n)
        for i in 0..<n { var x = Float.random(in: -0.0004...0.0004); if let f = fond { x += f.floatChannelData![0][tour] * force; tour = (tour + 1) % Int(f.frameLength) }; if let s = file.first { x += s.floatChannelData![0][ou]; ou += 1; if ou >= Int(s.frameLength) { file.removeFirst(); ou = 0 } }; b.floatChannelData![0][i] = x; b.floatChannelData![1][i] = x }; return b }
    final class Scene: Source { let t: Theatre; var horloge: Timer?; init(_ t: Theatre) { self.t = t }
        func permise() async -> Bool { ProcessInfo.processInfo.environment["ECLAIREUR_REFUS"] == nil }
        func ouvrir(_ pousser: @escaping (AVAudioPCMBuffer) -> Void, _ perdue: @escaping () -> Void) throws { var fait = 0; let debut = Date(); horloge = Timer.scheduledTimer(withTimeInterval: 0.04, repeats: true) { _ in MainActor.assumeIsolated { let du = Int(Date().timeIntervalSince(debut) * 48000); if du > fait { pousser(self.t.suite(du - fait)); fait = du } } } }
        func fermer() { horloge?.invalidate(); horloge = nil } }
}
#endif
