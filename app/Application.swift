import AppKit
import WebKit

/// Éclaireur : une fenêtre, le moteur derrière, et l'écoute du Mac. Fermer la fenêtre arrête tout.
@main @MainActor final class Application: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    static let nuit = NSColor(srgbRed: 0.0521, green: 0.1093, blue: 0.1274, alpha: 1)
    let moteur = Moteur(), oreille = Oreille(), accords = Accords(Application.donnees), page: Page, fenetre: NSWindow
    var porte = 0, relances = 0
    #if ESSAI
    var pilote: Pilote?
    #endif

    static func main() { let a = Application(); NSApplication.shared.delegate = a; withExtendedLifetime(a) { NSApplication.shared.run() } }

    override init() {
        let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); c.mediaTypesRequiringUserActionForPlayback = [] // rien n'est gardé sur le disque par la fenêtre
        page = Page(frame: NSRect(x: 0, y: 0, width: 1400, height: 880), configuration: c)
        fenetre = NSWindow(contentRect: page.frame, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        super.init()
        c.userContentController.add(self, name: "oreille"); c.userContentController.add(self, name: "accords"); page.navigationDelegate = self; page.underPageBackgroundColor = Self.nuit; page.allowsMagnification = false; page.allowsLinkPreview = false
        fenetre.title = "Éclaireur"; fenetre.titlebarAppearsTransparent = true; fenetre.appearance = NSAppearance(named: .darkAqua); fenetre.backgroundColor = Self.nuit; fenetre.contentMinSize = NSSize(width: 760, height: 520)
        fenetre.isReleasedWhenClosed = false; fenetre.tabbingMode = .disallowed; fenetre.contentView = page; fenetre.delegate = self
        oreille.dire = { [weak self] m in self?.versPage("oreille", m) }; accords.dire = { [weak self] m in self?.versPage("accords", m) }
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        #if ESSAI
        pilote = Pilote(self); if pilote!.prendre() { return }
        #endif
        NSApp.mainMenu = menu()
        if let e = NSScreen.main?.visibleFrame { fenetre.setFrame(NSRect(x: e.midX - e.width * 0.45, y: e.midY - e.height * 0.45, width: e.width * 0.9, height: e.height * 0.9), display: false) }
        fenetre.setFrameAutosaveName("Éclaireur"); fenetre.makeKeyAndOrderFront(nil); fenetre.makeFirstResponder(page); NSApp.activate()
        moteur.surMessage = { [weak self] m in self?.duMoteur(m) }; moteur.surArret = { [weak self] in self?.moteurTombe() }; demarrer()
    }

    // MARK: le moteur

    static var donnees: URL {
        #if ESSAI
        if let d = ProcessInfo.processInfo.environment["ECLAIREUR_DONNEES"] { return URL(fileURLWithPath: d) }
        #endif
        return URL.applicationSupportDirectory.appending(path: "Éclaireur")
    }
    func demarrer() {
        let b = Bundle.main.bundleURL.appending(path: "Contents"), r = b.appending(path: "Resources"), d = Self.donnees; var a = [r.appending(path: "eclaireur/moteur/serveur.mjs").path, "--donnees", d.path, "--programme", b.appending(path: "Helpers/eclaireur-lecteur").path, "--exemple", r.appending(path: "exemple").path, "--accueil"]
        #if ESSAI
        a += ["--port", ProcessInfo.processInfo.environment["ECLAIREUR_PORT"] ?? "0"]; if let m = ProcessInfo.processInfo.environment["ECLAIREUR_MAISON"] { a += ["--maison", m] }
        #endif
        do { try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700]); try moteur.lancer(b.appending(path: "Helpers/eclaireur-moteur"), a, journal: d.appending(path: "journal.txt")) } catch { arretNet("Le moteur d’Éclaireur n’a pas démarré.", error.localizedDescription) }
    }
    func duMoteur(_ m: [String: Any]) {
        if let p = m["pret"] as? Int, let cle = m["cle"] as? String { porte = p; page.load(URLRequest(url: URL(string: "http://127.0.0.1:\(p)/?cle=\(cle)")!)) }
        else if let n = m["choisir"] as? Int { choisir(n) }
        else if m["occupe"] != nil { moteur.surArret = {}; arretNet("Éclaireur est déjà ouvert, ou un autre programme a pris sa place.", "Ferme l’autre Éclaireur, puis rouvre celui-ci.") }
    }
    /// Le moteur est tombé tout seul : on le relance une fois, puis on le dit.
    func moteurTombe() { oreille.couper(); relances += 1; relances < 3 ? demarrer() : arretNet("Le moteur d’Éclaireur s’est arrêté.", "Rouvre Éclaireur. Tes fichiers n’ont pas bougé.") }
    func arretNet(_ t: String, _ d: String) {
        #if ESSAI
        pilote?.ecrire(["arret": t])
        #else
        let a = NSAlert(); a.messageText = t; a.informativeText = d; a.addButton(withTitle: "Fermer"); a.runModal()
        #endif
        NSApp.terminate(nil)
    }
    func choisir(_ n: Int, _ o: NSOpenPanel = NSOpenPanel()) {
        o.canChooseDirectories = true; o.canChooseFiles = false; o.message = "Quel dossier veux-tu voir dans Éclaireur ?"; o.prompt = "Montrer"
        o.beginSheetModal(for: fenetre) { r in self.moteur.dire(["choisi": n, "chemin": r == .OK ? o.url?.path ?? "" : ""]) }
    }

    // MARK: la page

    /// La fenêtre ne montre que l'écran d'Éclaireur : aucune autre adresse ne s'y ouvre.
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy { let u = a.request.url; return u?.scheme == "http" && u?.host == "127.0.0.1" && u?.port == porte ? .allow : .cancel }
    func webView(_ w: WKWebView, didStartProvisionalNavigation n: WKNavigation!) { oreille.couper() } // le micro ne survit jamais à la page
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { oreille.couper(); w.reload() }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { fenetre.makeFirstResponder(page) }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == "127.0.0.1", m.frameInfo.securityOrigin.port == porte, let d = m.body as? [String: Any], let faire = d["faire"] as? String else { return }
        if m.name == "accords" { return accords.recevoir(faire) }
        let mots = Array((d["mots"] as? [String] ?? []).prefix(300))
        switch faire { case "allumer": oreille.allumer(d["n"] as? Int ?? 0, mots: mots); case "apprendre": oreille.apprendre(mots); case "reconnue": oreille.reconnue(); case "couper": oreille.couper(); default: break }
    }
    func versPage(_ qui: String, _ m: [String: Any]) { page.callAsyncJavaScript("window.\(qui)?.(m)", arguments: ["m": m], in: nil, in: .page) { _ in } }

    @objc func autorisations() { fenetre.makeKeyAndOrderFront(nil); accords.repondre(ouvrir: true) }

    // MARK: fermer

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationShouldTerminate(_ s: NSApplication) -> NSApplication.TerminateReply { oreille.couper(); moteur.arreter(); return .terminateNow }

    func menu() -> NSMenu {
        let m = NSMenu(); func groupe(_ t: String, _ l: [NSMenuItem]) { let i = NSMenuItem(), s = NSMenu(title: t); s.items = l; i.submenu = s; m.addItem(i) }
        func a(_ t: String, _ s: Selector, _ k: String, _ o: NSEvent.ModifierFlags = .command) -> NSMenuItem { let i = NSMenuItem(title: t, action: s, keyEquivalent: k); i.keyEquivalentModifierMask = o; return i }
        groupe("Éclaireur", [a("À propos d’Éclaireur", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""), .separator(), a("Autorisations…", #selector(autorisations), ""), .separator(), a("Masquer Éclaireur", #selector(NSApplication.hide(_:)), "h"), a("Masquer les autres", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), .separator(), a("Quitter Éclaireur", #selector(NSApplication.terminate(_:)), "q")])
        groupe("Fenêtre", [a("Fermer", #selector(NSWindow.performClose(_:)), "w"), a("Réduire", #selector(NSWindow.performMiniaturize(_:)), "m"), a("Plein écran", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        return m
    }
}

/// La page, sans le menu du clic droit (« Recharger ») qui n'a pas de sens ici.
final class Page: WKWebView {
    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) { menu.removeAllItems() }
    #if ESSAI
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    #endif
}
