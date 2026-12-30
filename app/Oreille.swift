import AVFoundation
import Speech

/// Écoute en français et rend du texte. Tout se passe sur ce Mac, avec la dictée d'Apple.
/// Le micro n'est ouvert qu'entre `allumer` et `couper`. Rien n'est enregistré.
@MainActor final class Oreille {
    /// Ce qui part vers la page : ecoute, phrase, fin, refusee, sourde.
    var dire: ([String: Any]) -> Void = { _ in }
    var source: () -> Source = { Micro() }
    private var ecoute: Ecoute?, tour = 0

    func allumer(_ n: Int, mots: [String]) {
        couper(); tour += 1; let ici = tour
        Task {
            let e = Ecoute(source: source()) { [weak self] m in guard let self, self.tour == ici else { return }; self.dire(m.merging(["n": n]) { a, _ in a }) }
            do {
                guard await e.source.permise() else { if tour == ici { dire(["quoi": "refusee", "n": n]) }; return }
                guard tour == ici else { return } // coupé pendant la question du Mac
                ecoute = e; try await e.ouvrir(mots); if tour != ici { e.fermer() }
            } catch { e.fermer(); if tour == ici { ecoute = nil; dire(["quoi": "sourde", "n": n, "pourquoi": (error as? Muette)?.raison ?? "Le Mac n’a pas pu écouter."]) } }
        }
    }
    func apprendre(_ mots: [String]) { ecoute?.apprendre(mots) }
    /// La dernière phrase commençait par « Ana » : sa force est celle de la voix à suivre.
    func reconnue() { ecoute?.porte.reconnue() }
    func couper() { tour += 1; ecoute?.fermer(); ecoute = nil }
}

struct Muette: Error { let raison: String }
protocol Source: AnyObject { func permise() async -> Bool; func ouvrir(_ pousser: @escaping (AVAudioPCMBuffer) -> Void, _ perdue: @escaping () -> Void) throws; func fermer() }

/// Le vrai micro du Mac.
final class Micro: Source {
    private let moteur = AVAudioEngine(); private var veille: NSObjectProtocol?
    func permise() async -> Bool { await AVCaptureDevice.requestAccess(for: .audio) } // le Mac ne pose sa question que la première fois
    func ouvrir(_ pousser: @escaping (AVAudioPCMBuffer) -> Void, _ perdue: @escaping () -> Void) throws {
        let e = moteur.inputNode, f = e.outputFormat(forBus: 0); guard f.sampleRate > 0, f.channelCount > 0 else { throw Muette(raison: "Je ne trouve pas de micro sur ce Mac.") }
        // Casque branché ou débranché : on repart avec le nouveau micro.
        veille = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: moteur, queue: .main) { _ in perdue() }
        e.installTap(onBus: 0, bufferSize: 2048, format: f) { b, _ in pousser(b) }; moteur.prepare(); try moteur.start()
    }
    func fermer() { if let veille { NotificationCenter.default.removeObserver(veille) }; veille = nil; moteur.inputNode.removeTap(onBus: 0); moteur.stop() }
}

/// Une écoute, du premier son au dernier.
@MainActor final class Ecoute {
    let source: Source; private let dire: ([String: Any]) -> Void
    private var analyse: SpeechAnalyzer?, robinet: AsyncStream<AnalyzerInput>.Continuation?, taches: [Task<Void, Never>] = [], fermee = false
    private var texte = "", change = ContinuousClock.now, bouclee = ContinuousClock.now, rang = 0; private let bruit = Bruit(); let porte = Porte()
    /// Le temps de silence au bout duquel la phrase est finie.
    static let silence = Duration.milliseconds(700)
    init(source: Source, dire: @escaping ([String: Any]) -> Void) { self.source = source; self.dire = dire }

    func ouvrir(_ mots: [String]) async throws {
        let ecrit = DictationTranscriber(locale: Locale(identifier: "fr-FR"), contentHints: [], transcriptionOptions: [], reportingOptions: [.volatileResults, .frequentFinalization], attributeOptions: [])
        guard await DictationTranscriber.installedLocales.contains(where: { $0.identifier(.bcp47) == "fr-FR" }) else { throw Muette(raison: "Le français de la dictée n’est pas installé sur ce Mac.") }
        let a = SpeechAnalyzer(modules: [ecrit], options: .init(priority: .userInitiated, modelRetention: .lingering)); analyse = a
        guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [ecrit]) else { throw Muette(raison: "Le Mac n’a pas pu écouter.") }
        try await a.setContext(contexte(mots)); try await a.prepareToAnalyze(in: format)
        let (flux, robinet) = AsyncStream<AnalyzerInput>.makeStream(); self.robinet = robinet; try await a.start(inputSequence: flux); if fermee { return }
        let pose = Mono(vers: format, porte: porte), bruit = bruit; try source.ouvrir({ b in if let x = pose.convertir(b) { bruit.mesurer(pose.force); robinet.yield(AnalyzerInput(buffer: x)) } }, { [weak self] in self?.perdue() })
        taches = [Task { [weak self] in do { for try await r in ecrit.results { self?.entendu(String(r.text.characters), r.isFinal) } } catch { self?.perdue() } }, Task { [weak self] in await self?.ponctuer() }]
        dire(["quoi": "ecoute"])
    }
    func apprendre(_ mots: [String]) { guard let analyse else { return }; Task { try? await analyse.setContext(contexte(mots)) } }
    private func contexte(_ mots: [String]) -> AnalysisContext { let c = AnalysisContext(); c.contextualStrings[.general] = mots; return c }
    private func entendu(_ t: String, _ finie: Bool) {
        if fermee { return }; if t != texte { change = .now }; let dit = t.trimmingCharacters(in: .whitespacesAndNewlines)
        if !dit.isEmpty { dire(["quoi": "phrase", "rang": rang, "texte": dit, "fin": finie]) }
        texte = finie ? "" : t; if finie { porte.phraseFinie() }; if finie && !dit.isEmpty { rang += 1 }
    }
    /// Personne ne dit « point ». La phrase est finie quand la voix s'est tue, ou, dans une pièce bruyante, quand plus aucun mot n'arrive. En silence, on fait le vide de temps en temps.
    private func ponctuer() async {
        while !fermee { try? await Task.sleep(for: .milliseconds(50)); let ici = ContinuousClock.now, tue = bruit.fin.map { $0 > bouclee && ici - $0 >= Self.silence } ?? false
            if fermee || !(tue || (texte.isEmpty ? ici - bouclee >= .seconds(15) : ici - change >= Self.silence && ici - bouclee >= .milliseconds(400))) { continue }
            bouclee = ici; do { try await analyse?.finalize(through: nil) } catch { return perdue() } }
    }
    /// L'écoute s'est arrêtée sans qu'on le demande : la page la relance.
    private func perdue() { if fermee { return }; fermer(); dire(["quoi": "fin"]) }
    func fermer() { if fermee { return }; fermee = true; source.fermer(); robinet?.finish(); taches.forEach { $0.cancel() }; if let analyse { Task { await analyse.cancelAndFinishNow() } } }
}

/// Repère quand quelqu'un parle, par rapport au bruit de fond de la pièce.
final class Bruit: @unchecked Sendable {
    private let verrou = NSLock(); private var fond: Float = 0.002, vu: ContinuousClock.Instant?, debut: ContinuousClock.Instant?
    /// La fin du dernier son de voix, s'il a duré assez pour être un mot.
    var fin: ContinuousClock.Instant? { verrou.withLock { vu } }
    func mesurer(_ force: Float) { verrou.withLock {
        let ici = ContinuousClock.now
        if force > max(0.006, fond * 3) { if debut == nil { debut = ici }; if let debut, ici - debut >= .milliseconds(80) { vu = ici }; fond += (force - fond) * 0.002 } else { debut = nil; fond += (force - fond) * (force < fond ? 0.2 : 0.02) }
    } }
}

/// Ramène le son de n'importe quel micro à une seule voie, au format attendu.
final class Mono {
    private let vers: AVAudioFormat, porte: Porte; private var pont: AVAudioConverter?, de: AVAudioFormat?; private(set) var force: Float = 0
    init(vers: AVAudioFormat, porte: Porte) { self.vers = vers; self.porte = porte }
    func convertir(_ b: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        guard b.frameLength > 0, let s = b.floatChannelData, let f = AVAudioFormat(standardFormatWithSampleRate: b.format.sampleRate, channels: 1), let m = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: b.frameLength) else { return nil }
        m.frameLength = b.frameLength; let d = m.floatChannelData![0], voies = Int(b.format.channelCount), pas = b.stride, separees = !b.format.isInterleaved
        for i in 0..<Int(b.frameLength) { var x: Float = 0; for v in 0..<voies { x += separees ? s[v][i * pas] : s[0][i * pas + v] }; d[i] = x / Float(voies) }
        var son = Array(UnsafeBufferPointer(start: d, count: Int(b.frameLength))); porte.passer(&son, b.format.sampleRate); guard !son.isEmpty, let m = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: AVAudioFrameCount(son.count)) else { return nil }
        m.frameLength = AVAudioFrameCount(son.count); son.withUnsafeBufferPointer { m.floatChannelData![0].update(from: $0.baseAddress!, count: son.count) }
        var e: Float = 0; for x in son { e += x * x }; force = (e / Float(son.count)).squareRoot()
        if de != f { de = f; pont = AVAudioConverter(from: f, to: vers) }
        guard let pont, let r = AVAudioPCMBuffer(pcmFormat: vers, frameCapacity: AVAudioFrameCount(Double(m.frameLength) * vers.sampleRate / f.sampleRate) + 64) else { return nil }
        var donne = false; pont.convert(to: r, error: nil) { _, etat in if donne { etat.pointee = .noDataNow; return nil }; donne = true; etat.pointee = .haveData; return m }
        return r.frameLength > 0 ? r : nil
    }
}
