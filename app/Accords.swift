import AppKit
import AVFoundation

/// Ce que le Mac laisse faire à Éclaireur, et comment le lui demander.
@MainActor protocol Gardien: AnyObject {
    /// « oui », « non » ou « demander ».
    var micro: String { get }
    /// L'accès complet au disque. Aucune application ne peut le demander : l'humain l'allume lui-même dans les réglages.
    var disque: Bool { get }
    func demanderMicro() async
    /// Ceux qui restent fermés parmi Bureau, Documents et Téléchargements. La première fois, le Mac pose une question par dossier.
    func fermes() async -> [String]
    func reglages(_ page: String)
    func rouvrir()
}

/// Le vrai Mac.
@MainActor final class LeMac: Gardien {
    var micro: String { switch AVCaptureDevice.authorizationStatus(for: .audio) { case .authorized: "oui"; case .notDetermined: "demander"; default: "non" } }
    /// Ce fichier du Mac ne s'ouvre qu'avec l'accès complet. Il est ouvert, jamais lu.
    var disque: Bool { let d = open("/Library/Application Support/com.apple.TCC/TCC.db", O_RDONLY); guard d >= 0 else { return false }; close(d); return true }
    func demanderMicro() async { _ = await AVCaptureDevice.requestAccess(for: .audio) } // un accord, pas une écoute : le micro reste coupé
    func fermes() async -> [String] {
        await Task.detached { [("Bureau", URL.desktopDirectory), ("Documents", URL.documentsDirectory), ("Téléchargements", URL.downloadsDirectory)].filter { _, u in
            guard let d = opendir(u.path) else { return errno == EPERM || errno == EACCES }; closedir(d); return false }.map(\.0) }.value
    }
    func reglages(_ page: String) { NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?\(page)")!) }
    func rouvrir() { Self.relancer("/usr/bin/open", Bundle.main.bundlePath) }
    /// Attend que cette application soit vraiment fermée, puis la rouvre.
    static func relancer(_ programme: String, _ cible: String) {
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh"); p.arguments = ["-c", "while kill -0 \"$0\" 2>/dev/null; do sleep 0.2; done; exec \"$1\" \"$2\"", String(getpid()), programme, cible]
        do { try p.run() } catch { return }; NSApp.terminate(nil)
    }
}

/// L'écran des autorisations (page/js/accords.js) parle à cette classe. Rien n'est demandé au Mac sans un clic ou un ordre de l'humain.
@MainActor final class Accords {
    var gardien: Gardien = LeMac(), dire: ([String: Any]) -> Void = { _ in }
    private let ou: URL; private var vu = false, demandes = false, fermes: [String]?, occupe = false, regles = false
    init(_ dossier: URL) { ou = dossier.appending(path: "autorisations.json"); if let d = try? Data(contentsOf: ou), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Bool] { vu = j["vu"] ?? false; demandes = j["dossiers"] ?? false } }

    func recevoir(_ faire: String) {
        switch faire {
        case "etat": if demandes, fermes != [], !occupe { Task { await regarder() } }; repondre()
        case "micro": Task { if gardien.micro == "non" { gardien.reglages("Privacy_Microphone") } else { await gardien.demanderMicro() }; repondre() }
        case "dossiers": if let f = fermes, !f.isEmpty { gardien.reglages("Privacy_FilesAndFolders") } else if !occupe { Task { await regarder(); demandes = true; garder(); repondre() } }
        case "disque": ouvrirDisque(); repondre()
        // Une question à la fois : la fenêtre du micro d'abord, les réglages ensuite.
        case "tout": Task { if gardien.micro == "demander" { await gardien.demanderMicro() }; if !gardien.disque { ouvrirDisque() } else if gardien.micro == "non" { gardien.reglages("Privacy_Microphone") }; repondre() }
        case "vu": vu = true; garder()
        case "relancer": gardien.rouvrir()
        default: break }
    }
    func repondre(ouvrir: Bool = false) { dire(["micro": gardien.micro, "disque": gardien.disque, "dossiers": fermes == nil ? "demander" : fermes!.isEmpty ? "oui" : "non", "fermes": fermes ?? [], "vu": vu, "regles": regles, "ouvrir": ouvrir]) }
    private func ouvrirDisque() { regles = true; gardien.reglages("Privacy_AllFiles") }
    private func regarder() async { occupe = true; fermes = await gardien.fermes(); occupe = false }
    private func garder() { try? JSONSerialization.data(withJSONObject: ["vu": vu, "dossiers": demandes]).write(to: ou, options: .atomic) }
}
