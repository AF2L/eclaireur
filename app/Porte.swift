import Foundation

/// Suit la voix la plus proche. Une conversation ou une télé plus faible, derrière elle, est mise en sourdine avant la dictée, qui sinon mélange tout.
/// Dans une pièce calme, ou tant qu'aucun « Ana » n'a donné la force de la voix à suivre, le son passe tel quel, sans retard.
final class Porte: @unchecked Sendable {
    /// La force, en décibels, des dernières phrases dites à Éclaireur. Gardée tant que l'application est ouverte, jamais écrite.
    private static let verrou = NSLock(); nonisolated(unsafe) private static var voix: [Float] = []
    /// De combien la voix doit dépasser la conversation, de combien elle peut faiblir, et à partir de quand la pièce est bruyante.
    /// Mesuré sur 48 phrases (essais/porte.mjs, essais/bruit.mjs) : le « Ana » le plus faible est 5 dB sous la force retenue, l'éclat le plus fort d'une conversation au fond de la pièce, 7 dB dessous.
    static let dessus: Float = 15, souplesse: Float = 6.5, calme: Float = 34
    private let verrou = NSLock(); private var passe: [Float] = [], ou = 0, phrase: [Float] = [], derniere: Float?, fond: Float = -90, attente: [Float] = [], reste: [Float] = [], derniers: [Float] = [], ouverte = 0, gain: Float = 1, tours = 0; private(set) var active = false
    /// La force d'une phrase : celle de ses sons forts, pas de ses silences.
    private static func force(_ l: [Float]) -> Float? { guard let h = l.max(), h > -60 else { return nil }; let v = l.filter { $0 > h - 25 }.sorted(); return v.count < 15 ? nil : v[Int(Float(v.count) * 0.7)] }
    func phraseFinie() { verrou.withLock { derniere = Self.force(phrase); phrase.removeAll(keepingCapacity: true) } }
    func reconnue() { guard let d = verrou.withLock({ derniere }) else { return }; Self.verrou.withLock { Self.voix.append(d); if Self.voix.count > 7 { Self.voix.removeFirst() } } }
    static var cible: Float? { verrou.withLock { voix.isEmpty ? nil : voix.sorted()[voix.count / 2] } }
    static func oublier() { verrou.withLock { voix = [] } }
    func passer(_ son: inout [Float], _ frequence: Double) { verrou.withLock {
        let pas = Int(frequence / 100), garde = 25; reste += son; son.removeAll(keepingCapacity: true); let voix = Self.cible
        while reste.count >= pas {
            let t = Array(reste.prefix(pas)); reste.removeFirst(pas); var e: Float = 0; for x in t { e += x * x }; let db = 10 * log10(max(e / Float(pas), 1e-9))
            if phrase.count < 3000 { phrase.append(db) }; if passe.count < 2000 { passe.append(db) } else { passe[ou] = db; ou = (ou + 1) % 2000 }
            tours += 1; if tours % 50 == 0 { let l = passe.sorted(); fond = l[Int(Float(l.count) * 0.6)] }
            // La force sur 70 millisecondes : un éclat isolé n'ouvre pas. Une fois ouverte, la fin des mots, plus douce, passe aussi.
            derniers.append(e / Float(pas)); if derniers.count > 7 { derniers.removeFirst() }; let lisse = 10 * log10(max(derniers.reduce(0, +) / Float(derniers.count), 1e-9))
            let seuil = voix.map { min(fond + Self.dessus, $0 - Self.souplesse) } ?? -200
            if lisse > (ouverte > garde ? seuil - 4 : seuil) { ouverte = 30 + garde } else if ouverte > 0 { ouverte -= 1 }
            // On ne change d'avis qu'entre deux phrases, pour ne jamais couper un mot.
            let bruyante = voix.map { fond > $0 - Self.calme } ?? false; if bruyante != active, ouverte == 0 || !active { active = bruyante; if active { ouverte = 30 + garde; gain = 1 } }
            attente += t; if !active { son += attente; attente.removeAll(keepingCapacity: true); continue }
            while attente.count >= pas * garde { let but: Float = ouverte > 0 ? 1 : 0.003, k = (but - gain) / Float(pas); for i in 0..<pas { gain += k; son.append(attente[i] * gain) }; gain = but; attente.removeFirst(pas) }
        }
    } }
}
