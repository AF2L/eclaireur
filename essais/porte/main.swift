// Essaie la porte (app/Porte.swift) sur des sons fabriqués, sans micro. Lancé par essais/porte.mjs.
import Foundation
let F = 48000.0; var rates = 0, graine: UInt64 = 7
func hasard() -> Float { graine = graine &* 6364136223846793005 &+ 1442695040888963407; return Float(graine >> 40) / Float(1 << 24) * 2 - 1 }
/// Une « voix » : des syllabes de 180 ms et des creux de 70 ms, à la force voulue en décibels.
func voix(_ s: Double, _ db: Float) -> [Float] { let a = pow(10, db / 20) * 1.732; return (0..<Int(s * F)).map { i in let k = Double(i) / F, dans = k.truncatingRemainder(dividingBy: 0.25) < 0.18; return hasard() * (dans ? a : a * 0.05) } }
func plus(_ a: [Float], _ b: [Float], _ ou: Double) -> [Float] { var r = a; let d = Int(ou * F); for i in 0..<b.count where d + i < r.count { r[d + i] += b[i] }; return r }
func force(_ x: ArraySlice<Float>) -> Float { 10 * log10(max(x.reduce(0) { $0 + $1 * $1 } / Float(max(1, x.count)), 1e-12)) }
func passer(_ p: Porte, _ x: [Float]) -> [Float] { var r: [Float] = [], i = 0; while i < x.count { var t = Array(x[i..<min(i + 2048, x.count)]); i += 2048; p.passer(&t, F); r += t }; return r }
/// Apprend la voix, comme trois « Ana, … » dits dans une pièce calme.
func apprendre(_ db: Float) { Porte.oublier(); let p = Porte(); for _ in 0..<3 { _ = passer(p, voix(1.5, db)); p.phraseFinie(); p.reconnue() } }
func essai(_ nom: String, _ bon: Bool, _ detail: String = "") { if !bon { rates += 1 }; print("\(bon ? "✔" : "✖") \(nom)\(bon ? "" : " : \(detail)")") }
let souffle = -65 as Float

do { Porte.oublier(); let x = voix(30, -30), r = passer(Porte(), x); essai("tant qu'aucun « Ana » n'a été entendu, le son passe tel quel", r == Array(x.prefix(r.count)) && x.count - r.count < 480) }
do { apprendre(-30); let x = plus(voix(20, souffle), voix(3, -30), 12), r = passer(Porte(), x); essai("pièce calme : le son passe tel quel, sans retard", r == Array(x.prefix(r.count)) && x.count - r.count < 480) }
do { apprendre(-30); let x = voix(60, -30), r = passer(Porte(), x), d = force(r[(r.count / 2)...]) - force(x[(x.count / 2)...]); essai("il parle seul pendant une minute : jamais mis en sourdine", d > -1, "\(d) dB") }
do { apprendre(-30); let x = voix(60, -34), r = passer(Porte(), x), d = force(r[(r.count / 2)...]) - force(x[(x.count / 2)...]); essai("un peu moins fort que d'habitude : toujours entendu", d > -1, "\(d) dB") }
do { apprendre(-30); let p = Porte(), x = plus(voix(24, -46), voix(3, -30), 18), r = passer(p, x), avant = force(r[Int(14 * F)..<Int(17 * F)]) - force(x[Int(14 * F)..<Int(17 * F)]), pendant = force(r[Int(18.6 * F)..<Int(20.6 * F)]) - force(x[Int(18.4 * F)..<Int(20.4 * F)])
    essai("une conversation au fond de la pièce est mise en sourdine", avant < -35, "\(avant) dB"); essai("la voix, elle, passe en entier", pendant > -1.5, "\(pendant) dB"); let debut = force(r[Int(18.25 * F)..<Int(18.4 * F)]) - force(x[Int(18 * F)..<Int(18.15 * F)]); essai("le premier mot n'est pas coupé", debut > -2, "\(debut) dB") }
do { apprendre(-30); let r = passer(Porte(), plus(voix(30, -54), voix(3, -36), 24)), d = force(r[Int(24.6 * F)..<Int(26.6 * F)]); essai("il parle de plus loin, dans le bruit : encore entendu", d > -40, "\(d) dB") }
do { apprendre(-30); let p = Porte(); var x = voix(25, -46); x += voix(30, souffle); x += voix(3, -30); let r = passer(p, x), q = r[(r.count - Int(2.5 * F))...]; essai("le bruit s'arrête : la porte se retire, rien n'est perdu", !p.active && x.count - r.count < 480 && force(q) > -34, "active \(p.active), manque \(x.count - r.count), \(force(q)) dB") }
print(rates == 0 ? "\nLa porte : tout est bon" : "\n\(rates) ratés"); exit(rates == 0 ? 0 : 1)
