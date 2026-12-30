import Foundation

/// Le moteur d'Éclaireur (moteur/serveur.mjs), lancé par l'application. Les deux se parlent par un fil privé.
/// Si l'application s'arrête, même d'un coup, le fil se coupe et le moteur s'arrête avec elle.
@MainActor final class Moteur {
    var surMessage: ([String: Any]) -> Void = { _ in }, surArret: () -> Void = {}
    private var p: Process?, fil: FileHandle?, voulu = false

    func lancer(_ programme: URL, _ arguments: [String], journal: URL) throws {
        let p = Process(), entree = Pipe(), sortie = Pipe(); voulu = false
        p.executableURL = programme; p.arguments = arguments; p.standardInput = entree; p.standardOutput = sortie
        FileManager.default.createFile(atPath: journal.path, contents: nil, attributes: [.posixPermissions: 0o600]); p.standardError = try? FileHandle(forWritingTo: journal)
        var reste = Data()
        sortie.fileHandleForReading.readabilityHandler = { h in
            let d = h.availableData; if d.isEmpty { h.readabilityHandler = nil; return }; reste.append(d)
            while let i = reste.firstIndex(of: 10) { let l = reste[reste.startIndex..<i]; reste = Data(reste[(i + 1)...]); if let m = try? JSONSerialization.jsonObject(with: l) as? [String: Any] { DispatchQueue.main.async { MainActor.assumeIsolated { self.surMessage(m) } } } }
        }
        p.terminationHandler = { q in DispatchQueue.main.async { MainActor.assumeIsolated { guard self.p === q else { return }; self.p = nil; self.fil = nil; if !self.voulu { self.surArret() } } } }
        try p.run(); self.p = p; fil = entree.fileHandleForWriting
    }
    func dire(_ d: [String: Any]) { guard let fil, var l = try? JSONSerialization.data(withJSONObject: d) else { return }; l.append(10); try? fil.write(contentsOf: l) }
    /// Demande l'arrêt et attend que tout soit rangé, trois secondes au plus. Attente simple, sans rendre la main : elle marche aussi quand l'application se ferme après une panne.
    func arreter() {
        voulu = true; guard let p else { return }; try? fil?.close(); fil = nil
        for _ in 0..<150 where p.isRunning { usleep(20000) }; if p.isRunning { p.terminate() }
    }
}
