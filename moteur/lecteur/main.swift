// Lecteur : transforme n'importe quel fichier lisible en pages, avec la place exacte de chaque mot.
// Reste ouvert et reçoit une demande JSON par ligne ; répond { id, ok, … } ou { id, erreur }.
import AppKit
import CoreText
import PDFKit
import QuickLookThumbnailing
import Vision

struct Refus: Error { let texte: String, code: String?; init(_ t: String, _ c: String? = nil) { texte = t; code = c } }
typealias Dico = [String: Any]

// MARK: parcours du disque

let horsJeu: Set<String> = ["node_modules", "DerivedData", "__pycache__", "Pods"]

/// Ce qui signale un programme en construction : ses fichiers ne sont pas des papiers.
let signesProjet: Set<String> = ["package.json", "Cargo.toml", "Package.swift", "pyproject.toml", "go.mod", "composer.json", "pom.xml", "build.gradle", ".git"]
let papiers: Set<String> = ["pdf", "doc", "docx", "xls", "xlsx", "xlsm", "csv", "txt", "rtf", "odt", "ods", "pages", "numbers", "key", "ppt", "pptx", "md", "eml"]
let photos: Set<String> = ["jpg", "jpeg", "heic", "heif", "png", "webp", "tif", "tiff"]

/// « lieux » : plusieurs endroits sous la même racine, ouverts ensemble. Au-delà de « max » fichiers, garde les plus utiles : hors programmes, papiers d'abord, récents d'abord.
func parcourir(_ racine: String, max: Int, lieux: [String]) throws -> Dico {
    // « .eclaireur-donnees » marque les copies de travail d'Éclaireur : on n'y entre jamais.
    let fm = FileManager.default
    var estDossier: ObjCBool = false
    guard fm.fileExists(atPath: racine, isDirectory: &estDossier), estDossier.boolValue else { throw Refus("dossier introuvable") }
    let maison = NSHomeDirectory()
    var dossiers: [Dico] = [], fichiers: [(d: Dico, rang: Int, date: Int)] = [], trop = false, projets: Set<String> = []
    var pile: [(String, Bool)] = lieux.isEmpty ? [("", false)] : lieux.reversed().map { ($0, false) }
    while let (rel, dansProjet) = pile.popLast(), !trop {
        let dossier = rel.isEmpty ? racine : racine + "/" + rel
        guard let noms = try? fm.contentsOfDirectory(atPath: dossier) else { if rel.isEmpty || lieux == [rel] { throw Refus("le Mac refuse l'accès à ce dossier") }; continue }
        let projet = dansProjet || (!rel.isEmpty && !lieux.contains(rel) && noms.contains { signesProjet.contains($0) || $0.hasSuffix(".xcodeproj") })
        if projet && !dansProjet { projets.insert(rel) }
        for nom in noms.sorted(by: { $0.localizedStandardCompare($1) == .orderedAscending }) where !nom.hasPrefix(".") {
            let r = rel.isEmpty ? nom : rel + "/" + nom, chemin = racine + "/" + r
            var s = stat()
            guard lstat(chemin, &s) == 0 else { continue }
            let genre = s.st_mode & S_IFMT
            if genre == S_IFLNK { continue }
            if s.st_flags & UInt32(UF_HIDDEN) != 0 { continue }
            var dossierVrai = genre == S_IFDIR
            // Une application n'est pas un fichier à montrer : Éclaireur fait comme si elle n'était pas là.
            if dossierVrai && nom.lowercased().hasSuffix(".app") { continue }
            if dossierVrai && NSWorkspace.shared.isFilePackage(atPath: chemin) { dossierVrai = false }
            if dossierVrai && (horsJeu.contains(nom) || chemin == maison + "/Library" || access(chemin + "/.eclaireur-donnees", F_OK) == 0) { continue }
            if dossiers.count + fichiers.count >= 200_000 { trop = true; break }
            let e: Dico = ["r": r, "d": dossierVrai, "t": Int(s.st_size), "m": Int(s.st_mtimespec.tv_sec), "i": "\(s.st_ino)",
                           "enLigne": s.st_flags & 0x4000_0000 != 0, "paquet": genre == S_IFDIR && !dossierVrai]
            if dossierVrai { dossiers.append(e); pile.append((r, projet)); continue }
            let ext = (nom as NSString).pathExtension.lowercased()
            fichiers.append((e, (projet ? 3 : 0) + (papiers.contains(ext) ? 0 : photos.contains(ext) ? 1 : 2), Int(s.st_mtimespec.tv_sec)))
        }
    }
    let total = fichiers.count, coupe = trop || total > max
    if total > max {
        let bons = Set(fichiers.indices.sorted { (fichiers[$0].rang, -fichiers[$0].date) < (fichiers[$1].rang, -fichiers[$1].date) }.prefix(max))
        fichiers = fichiers.enumerated().filter { bons.contains($0.offset) }.map(\.element)
    }
    return ["elements": dossiers + fichiers.map(\.d), "coupe": coupe, "total": total, "projets": projets.sorted()]
}

// MARK: texte et tableaux mis en pages

let A4 = CGSize(width: 595, height: 842)

func ecrirePDF(_ chemin: String, _ taille: CGSize, _ dessin: (CGContext, () -> Void) -> Void) throws {
    var boite = CGRect(origin: .zero, size: taille)
    guard let c = CGContext(URL(fileURLWithPath: chemin) as CFURL, mediaBox: &boite, nil) else { throw Refus("impossible de préparer les pages") }
    c.beginPDFPage(nil)
    dessin(c) { c.endPDFPage(); c.beginPDFPage(nil) }
    c.endPDFPage(); c.closePDF()
}

/// Rend faux si tout n'a pas tenu dans le nombre de pages permis.
func paginer(_ texte: NSAttributedString, vers chemin: String, pagesMax: Int = 300) throws -> Bool {
    var debut = 0
    let cadre = CGRect(x: 58, y: 60, width: A4.width - 116, height: A4.height - 122)
    let f = CTFramesetterCreateWithAttributedString(texte)
    try ecrirePDF(chemin, A4) { c, suivante in
        var n = 0
        while debut < texte.length && n < pagesMax {
            if n > 0 { suivante() }
            let fr = CTFramesetterCreateFrame(f, CFRange(location: debut, length: 0), CGPath(rect: cadre, transform: nil), nil)
            c.textMatrix = .identity; CTFrameDraw(fr, c)
            let vu = CTFrameGetVisibleStringRange(fr)
            if vu.length <= 0 { break }
            debut += vu.length; n += 1
        }
    }
    return debut >= texte.length
}

let encre = NSColor(srgbRed: 0.10, green: 0.12, blue: 0.15, alpha: 1)

/// Un paragraphe immense (fichier sans retour à la ligne) bloquerait la mise en page : il est coupé à une espace tous les 1 500 signes.
func aerer(_ t: String) -> String {
    var sortie = "", n = 0; sortie.reserveCapacity(t.utf8.count)
    for c in t { if c.isNewline { n = 0 } else { n += 1 }; if n > 3000 || (n > 1500 && c == " ") { sortie.append("\n"); n = 0; if c == " " { continue } }; sortie.append(c) }
    return sortie
}

func habiller(_ texte: String, ext: String) -> NSAttributedString {
    let brut = aerer(texte)
    let sortie = NSMutableAttributedString()
    func style(_ taille: CGFloat, _ gras: NSFont.Weight = .regular, avant: CGFloat = 0, apres: CGFloat = 4, retrait: CGFloat = 0, mono: Bool = false) -> [NSAttributedString.Key: Any] {
        let p = NSMutableParagraphStyle(); p.lineHeightMultiple = 1.22; p.paragraphSpacingBefore = avant; p.paragraphSpacing = apres; p.headIndent = retrait
        let police = mono ? NSFont.monospacedSystemFont(ofSize: taille, weight: gras) : (NSFont(name: gras == .bold ? "HelveticaNeue-Bold" : "HelveticaNeue", size: taille) ?? .systemFont(ofSize: taille, weight: gras))
        return [.font: police, .foregroundColor: encre, .paragraphStyle: p]
    }
    let prose: Set<String> = ["txt", "md", "markdown", "eml", "text", "log", ""]
    if !prose.contains(ext) { return NSAttributedString(string: brut.isEmpty ? " " : brut, attributes: style(10.5, mono: true)) }
    let md = ext == "md" || ext == "markdown"
    brut.enumerateLines { l, _ in
        var ligne = l, s = style(14)
        if md {
            let dieses = l.prefix(while: { $0 == "#" }).count
            if dieses > 0, dieses < 7, l.dropFirst(dieses).hasPrefix(" ") {
                ligne = String(l.dropFirst(dieses + 1)); s = style(dieses == 1 ? 26 : dieses == 2 ? 18 : 15, .bold, avant: dieses == 1 ? 0 : 10, apres: 6)
            } else if l.hasPrefix("- ") || l.hasPrefix("* ") { ligne = "•  " + l.dropFirst(2); s = style(14, retrait: 14) }
            ligne = ligne.replacingOccurrences(of: "**", with: "")
        }
        sortie.append(NSAttributedString(string: ligne + "\n", attributes: s))
    }
    if sortie.length == 0 { sortie.append(NSAttributedString(string: " ", attributes: style(14))) }
    return sortie
}

func dessinerTableaux(_ tables: [(nom: String, lignes: [[String]])], vers chemin: String) throws {
    let corps = CTFontCreateWithName("HelveticaNeue" as CFString, 12, nil), gras = CTFontCreateWithName("HelveticaNeue-Bold" as CFString, 12, nil)
    func trait(_ s: String, _ f: CTFont) -> CTLine { CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: [.font: f, .foregroundColor: encre])) }
    func largeur(_ l: CTLine) -> CGFloat { CGFloat(CTLineGetTypographicBounds(l, nil, nil, nil)) }
    func colonnes(_ lignes: [[String]]) -> [CGFloat] {
        let n = min(lignes.map(\.count).max() ?? 1, 40)
        var cols = [CGFloat](repeating: 36, count: max(n, 1))
        for (i, l) in lignes.prefix(400).enumerated() { for (j, c) in l.prefix(n).enumerated() { cols[j] = min(260, max(cols[j], largeur(trait(String(c.prefix(80)), i == 0 ? gras : corps)) + 22)) } }
        return cols
    }
    /// Un texte trop long passe à la ligne : rien n'est coupé, ni pour l'humain ni pour l'IA.
    func couper(_ t: String, _ f: CTFont, _ w: CGFloat) -> [CTLine] {
        let entier = trait(t.replacingOccurrences(of: "\n", with: " "), f); if largeur(entier) <= w { return [entier] }
        let a = NSAttributedString(string: t, attributes: [.font: f, .foregroundColor: encre]), c = CTTypesetterCreateWithAttributedString(a); var i = 0, l: [CTLine] = []
        while i < a.length { let k = max(1, CTTypesetterSuggestLineBreak(c, i, Double(w))); l.append(CTTypesetterCreateLine(c, CFRange(location: i, length: k))); i += k }
        return l
    }
    let toutes = tables.map { colonnes($0.lignes) }
    let W = max(A4.width, (toutes.map { $0.reduce(0, +) }.max() ?? 0) + 80), H = W * 1.3, inter: CGFloat = 15
    let nombre = { (s: String) in !s.isEmpty && s.allSatisfy { "0123456789.,-− \u{a0}\u{202f}€%".contains($0) } }
    try ecrirePDF(chemin, CGSize(width: W, height: H)) { c, suivante in
        var y = H - 48
        func ligne(_ l: [String], _ cols: [CGFloat], _ f: CTFont, entete: [String]?) {
            let cases = cols.indices.map { j in j < l.count && !l[j].isEmpty ? couper(l[j], f, cols[j] - 14) : [] }, total = max(1, cases.map(\.count).max() ?? 1)
            var fait = 0
            while fait < total {
                if y - 10 - inter * CGFloat(min(total - fait, 4)) < 48 { suivante(); y = H - 48; if let e = entete { ligne(e, cols, gras, entete: nil) } }
                let n = max(1, min(total - fait, Int((y - 10 - 48) / inter))); var x: CGFloat = 40
                for j in cols.indices {
                    for k in 0..<n where fait + k < cases[j].count { let s = cases[j][fait + k]; c.textPosition = CGPoint(x: nombre(l[j]) ? x + cols[j] - 14 - largeur(s) : x, y: y - 16 - inter * CGFloat(k)); CTLineDraw(s, c) }
                    x += cols[j]
                }
                fait += n; y -= inter * CGFloat(n) + 10
            }
            c.setStrokeColor(CGColor(gray: 0.82, alpha: 1)); c.setLineWidth(f === gras ? 1.4 : 0.6)
            c.move(to: CGPoint(x: 40, y: y + 1)); c.addLine(to: CGPoint(x: W - 40, y: y + 1)); c.strokePath()
        }
        for (t, table) in tables.enumerated() {
            if t > 0 { suivante(); y = H - 48 }
            if tables.count > 1 { let s = CTLineCreateWithAttributedString(NSAttributedString(string: table.nom, attributes: [.font: CTFontCreateWithName("HelveticaNeue-Bold" as CFString, 18, nil), .foregroundColor: encre])); c.textPosition = CGPoint(x: 40, y: y - 14); CTLineDraw(s, c); y -= 34 }
            for (i, l) in table.lignes.enumerated() { ligne(l, toutes[t], i == 0 ? gras : corps, entete: i == 0 ? nil : table.lignes[0]) }
        }
    }
}

// MARK: lecture des pages

func arrondi(_ v: CGFloat) -> Double { (Double(v) * 10000).rounded() / 10000 }

func motsDe(_ t: String, _ boite: (NSRange) -> CGRect?) -> [[Double]] {
    var mots: [[Double]] = []
    let ns = t as NSString
    ns.enumerateSubstrings(in: NSRange(location: 0, length: ns.length), options: [.byComposedCharacterSequences, .substringNotRequired]) { _, _, _, _ in }
    var i = 0
    while i < ns.length {
        while i < ns.length, let u = Unicode.Scalar(ns.character(at: i)), CharacterSet.whitespacesAndNewlines.contains(u) { i += 1 }
        let d = i
        while i < ns.length { if let u = Unicode.Scalar(ns.character(at: i)), CharacterSet.whitespacesAndNewlines.contains(u) { break }; i += 1 }
        if i > d, let b = boite(NSRange(location: d, length: i - d)), b.width.isFinite, b.minX.isFinite { mots.append([Double(d), Double(i), arrondi(b.minX), arrondi(b.maxX)]) }
    }
    return mots
}

/// La première fois, le Mac prépare sa reconnaissance de texte pour ce programme (une demi-minute) et garde le résultat. Si on ferme pendant ce temps, il garde un reste abîmé et lit ensuite de travers : dans ce cas, on l'efface et il recommence.
let preparationSaine: Void = {
    let c = URL.cachesDirectory.appending(path: ProcessInfo.processInfo.processName).appending(path: "com.apple.e5rt.e5bundlecache"), l = FileManager.default.enumerator(at: c, includingPropertiesForKeys: nil)
    while let u = l?.nextObject() as? URL { if let m = u.lastPathComponent.firstMatch(of: #/\.tmp\.(\d+)_/#), let p = pid_t(m.1), kill(p, 0) != 0 { try? FileManager.default.removeItem(at: c); return } }
}()

func reconnaitre(_ image: CGImage) throws -> [Dico] {
    _ = preparationSaine
    let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate; r.recognitionLanguages = ["fr-FR", "en-US"]; r.usesLanguageCorrection = true
    try VNImageRequestHandler(cgImage: image).perform([r])
    let vus = (r.results ?? []).compactMap { o -> (VNRecognizedText, CGRect)? in guard let t = o.topCandidates(1).first, t.confidence > 0.29 else { return nil }; return (t, o.boundingBox) }
    // Ce qui est à la même hauteur se lit sur la même ligne, de gauche à droite.
    var rangees: [[(VNRecognizedText, CGRect)]] = []
    for v in vus.sorted(by: { $0.1.midY > $1.1.midY }) {
        if let d = rangees.last?.first, abs(d.1.midY - v.1.midY) < min(d.1.height, v.1.height) * 0.45 { rangees[rangees.count - 1].append(v) } else { rangees.append([v]) }
    }
    return rangees.map { rang in
        var texte = "", mots: [[Double]] = [], boite = CGRect.null
        for (t, b) in rang.sorted(by: { $0.1.minX < $1.1.minX }) {
            if !texte.isEmpty { texte += "   " }
            let base = Double((texte as NSString).length)
            mots += motsDe(t.string) { n in Range(n, in: t.string).flatMap { try? t.boundingBox(for: $0)?.boundingBox } }.map { [$0[0] + base, $0[1] + base, $0[2], $0[3]] }
            texte += t.string; boite = boite.union(b)
        }
        return ["t": texte, "b": [arrondi(boite.minX), arrondi(1 - boite.maxY), arrondi(boite.width), arrondi(boite.height)], "m": mots]
    }
}

func dessiner(_ page: PDFPage, largeur: Int) throws -> CGImage {
    let b = page.bounds(for: .cropBox), tourne = page.rotation % 180 != 0
    let w = tourne ? b.height : b.width, h = tourne ? b.width : b.height
    guard w > 1, h > 1 else { throw Refus("page vide") }
    let k = CGFloat(largeur) / w, H = min(Int((h * k).rounded()), 12000)
    guard let c = CGContext(data: nil, width: largeur, height: max(1, H), bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { throw Refus("page trop grande") }
    c.setFillColor(.white); c.fill(CGRect(x: 0, y: 0, width: largeur, height: H)); c.interpolationQuality = .high
    c.scaleBy(x: k, y: k); page.draw(with: .cropBox, to: c)
    guard let i = c.makeImage() else { throw Refus("page illisible") }
    return i
}

func pagesPDF(_ chemin: String, max: Int) throws -> Dico {
    guard let doc = PDFDocument(url: URL(fileURLWithPath: chemin)) else { throw Refus("PDF illisible") }
    if doc.isLocked { throw Refus("PDF protégé par un mot de passe") }
    var pages: [Dico] = [], ocr = 0, sansLecture = 0
    for i in 0..<min(doc.pageCount, max) {
        try autoreleasepool {
            guard let p = doc.page(at: i) else { return }
            let b = p.bounds(for: .cropBox), tourne = p.rotation % 180 != 0
            let w = tourne ? b.height : b.width, h = tourne ? b.width : b.height
            let tr = p.transform(for: .cropBox)
            func norme(_ r: CGRect) -> CGRect { let q = r.applying(tr); return CGRect(x: q.minX / w, y: 1 - q.maxY / h, width: q.width / w, height: q.height / h) }
            var lignes: [Dico] = []
            if let tout = p.selection(for: b) {
                for l in tout.selectionsByLine() {
                    guard let t0 = l.string, l.numberOfTextRanges(on: p) > 0 else { continue }
                    let plage = l.range(at: 0, on: p), t = t0.trimmingCharacters(in: .newlines)
                    if t.trimmingCharacters(in: .whitespaces).isEmpty { continue }
                    let q = norme(l.bounds(for: p))
                    let mots = l.numberOfTextRanges(on: p) == 1 ? motsDe(t) { n in p.selection(for: NSRange(location: plage.location + n.location, length: n.length)).map { norme($0.bounds(for: p)) } } : []
                    lignes.append(["t": t, "b": [arrondi(q.minX), arrondi(q.minY), arrondi(q.width), arrondi(q.height)], "m": mots])
                }
            }
            if lignes.reduce(0, { $0 + ($1["t"] as! String).count }) < 12 { if ocr >= 60 { sansLecture += 1 } else { ocr += 1; if let vu = try? reconnaitre(dessiner(p, largeur: 1800)), !vu.isEmpty { lignes = vu } } }
            pages.append(["w": Double(w), "h": Double(h), "l": lignes])
        }
    }
    var r: Dico = ["pages": pages, "total": doc.pageCount, "ocr": ocr]
    if sansLecture > 0 { r["avis"] = "\(sansLecture) pages scannées n'ont pas été lues" }
    return r
}

func chargerImage(_ chemin: String, cote: Int) throws -> CGImage {
    guard let s = CGImageSourceCreateWithURL(URL(fileURLWithPath: chemin) as CFURL, nil),
          let i = CGImageSourceCreateThumbnailAtIndex(s, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: cote] as CFDictionary) else { throw Refus("image illisible") }
    return i
}

let images: Set<String> = ["jpg", "jpeg", "png", "heic", "heif", "webp", "gif", "tif", "tiff", "bmp"]
let riches: Set<String> = ["docx", "doc", "rtf", "rtfd", "odt"]

func ouvrir(_ d: Dico) throws -> Dico {
    guard let f = d["f"] as? String else { throw Refus("fichier manquant") }
    let ext = (f as NSString).pathExtension.lowercased(), max = d["max"] as? Int ?? 300
    if ext == "pdf" { return try pagesPDF(f, max: max) }
    if images.contains(ext) {
        let i = try chargerImage(f, cote: 3000)
        return ["pages": [["w": Double(i.width), "h": Double(i.height), "l": (try? reconnaitre(i)) ?? []] as Dico], "total": 1, "image": true]
    }
    guard let pdf = d["pdf"] as? String else { throw Refus("sortie manquante") }
    var avis = ""
    if let t = d["tableaux"] as? [Dico] { try dessinerTableaux(t.map { let l = $0["lignes"] as? [[String]] ?? []; return (nom: $0["nom"] as? String ?? "", lignes: l.isEmpty ? [[" "]] : l) }, vers: pdf) }
    else if riches.contains(ext) {
        guard let a = try? NSAttributedString(url: URL(fileURLWithPath: f), options: [:], documentAttributes: nil) else { throw Refus("document illisible") }
        let m = NSMutableAttributedString(attributedString: a.length == 0 ? NSAttributedString(string: " ") : a)
        m.enumerateAttribute(.font, in: NSRange(location: 0, length: m.length)) { v, r, _ in if let p = v as? NSFont, p.pointSize < 13 { m.addAttribute(.font, value: NSFontManager.shared.convert(p, toSize: 13), range: r) } }
        if try !paginer(m, vers: pdf) { avis = "document trop long, la fin n'est pas lue" }
    } else {
        let tout = try Data(contentsOf: URL(fileURLWithPath: f), options: .mappedIfSafe); var data = Data(tout.prefix(2_000_000)); let coupe = tout.count > data.count
        // La coupe peut tomber au milieu d'une lettre accentuée : on retire ce bout-là, sinon tout le texte passerait pour de l'ancien codage.
        if coupe { while let d = data.last, d & 0xC0 == 0x80 { data.removeLast() }; if let d = data.last, d >= 0xC0 { data.removeLast() } }
        let utf16 = data.starts(with: [0xFF, 0xFE]) || data.starts(with: [0xFE, 0xFF])
        guard utf16 || !data.prefix(4096).contains(0), let s = utf16 ? String(data: data, encoding: .utf16) : String(data: data, encoding: .utf8) ?? String(data: data, encoding: .windowsCP1252) else { throw Refus("ce fichier ne contient pas de texte") }
        if try !paginer(habiller(s, ext: ext), vers: pdf) || coupe { avis = "texte trop long, la fin n'est pas lue" }
    }
    var r = try pagesPDF(pdf, max: max); r["pdf"] = pdf; if !avis.isEmpty { r["avis"] = avis }; return r
}

// MARK: images pour l'écran

func ecrireJPEG(_ i: CGImage, _ chemin: String) throws {
    let tmp = chemin + ".\(UInt32.random(in: 0...UInt32.max))"
    guard let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: tmp) as CFURL, "public.jpeg" as CFString, 1, nil) else { throw Refus("écriture impossible") }
    CGImageDestinationAddImage(d, i, [kCGImageDestinationLossyCompressionQuality: 0.86] as CFDictionary)
    guard CGImageDestinationFinalize(d), rename(tmp, chemin) == 0 else { throw Refus("écriture impossible") }
}

func vignetteDuMac(_ f: String, _ l: Int) throws -> CGImage {
    let q = QLThumbnailGenerator.Request(fileAt: URL(fileURLWithPath: f), size: CGSize(width: l, height: l), scale: 1, representationTypes: .thumbnail)
    let attente = DispatchSemaphore(value: 0); var image: CGImage?
    QLThumbnailGenerator.shared.generateBestRepresentation(for: q) { r, _ in image = r?.cgImage; attente.signal() }
    if attente.wait(timeout: .now() + 6) == .success, let image { return image }
    var r = CGRect(x: 0, y: 0, width: min(l, 512), height: min(l, 512))
    guard let i = NSWorkspace.shared.icon(forFile: f).cgImage(forProposedRect: &r, context: nil, hints: nil), let c = CGContext(data: nil, width: Int(r.width), height: Int(r.height), bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { throw Refus("pas d'image") }
    c.setFillColor(CGColor(gray: 0.95, alpha: 1)); c.fill(r); c.draw(i, in: r.insetBy(dx: r.width * 0.16, dy: r.height * 0.16))
    return c.makeImage()!
}

func image(_ d: Dico) throws -> Dico {
    guard let f = d["f"] as? String, let s = d["sortie"] as? String else { throw Refus("demande incomplète") }
    let l = min(max(d["l"] as? Int ?? 800, 40), 4000), ext = (f as NSString).pathExtension.lowercased()
    let i: CGImage
    if ext == "pdf" {
        guard let doc = PDFDocument(url: URL(fileURLWithPath: f)), !doc.isLocked, let p = doc.page(at: d["p"] as? Int ?? 0) else { throw Refus("page introuvable") }
        i = try dessiner(p, largeur: l)
    } else if images.contains(ext) {
        let brut = try chargerImage(f, cote: 4000), k = Double(brut.height) / Double(brut.width)
        i = brut.width <= l ? brut : try chargerImage(f, cote: Int(Double(l) * Swift.max(1, k)))
    } else { i = try vignetteDuMac(f, l) }
    try ecrireJPEG(i, s)
    return ["w": i.width, "h": i.height]
}

// MARK: gestes sur les fichiers (toujours après un oui)

func deplacer(_ d: Dico) throws -> Dico {
    guard let de = d["de"] as? String, let vers = d["vers"] as? String else { throw Refus("demande incomplète") }
    try FileManager.default.createDirectory(atPath: (vers as NSString).deletingLastPathComponent, withIntermediateDirectories: true)
    try renommerSansRemplacer(de, vers); return [:]
}

func jeter(_ d: Dico) throws -> Dico {
    guard let f = d["f"] as? String else { throw Refus("fichier manquant") }; if intouchable(f) { throw Refus("ce dossier ne se jette pas") }
    if let essai = d["corbeille"] as? String { let n = (f as NSString).lastPathComponent, vers = nomLibre(essai, n); try FileManager.default.moveItem(atPath: f, toPath: vers); return ["ou": vers] }
    var ou: NSURL?
    do { try FileManager.default.trashItem(at: URL(fileURLWithPath: f), resultingItemURL: &ou) } catch let e as NSError {
        if e.domain == NSCocoaErrorDomain, e.code == NSFeatureUnsupportedError { throw Refus("ce disque n'a pas de corbeille, je n'y supprime rien", "corbeille") }
        let p = (e.userInfo[NSUnderlyingErrorKey] as? NSError).flatMap { $0.domain == NSPOSIXErrorDomain ? Int32($0.code) : nil }; throw p.map { refus($0, f) } ?? Refus(e.localizedDescription)
    }
    return ["ou": ou?.path ?? ""]
}

// MARK: boucle

let sortieVerrou = NSLock()
func repondre(_ o: Dico) {
    guard let d = try? JSONSerialization.data(withJSONObject: o) else { return }
    sortieVerrou.lock(); FileHandle.standardOutput.write(d + Data([10])); sortieVerrou.unlock()
}
/// Les longs travaux (copies, poids, recherches) ont leur propre file : ils ne retardent jamais l'affichage. « arreter » les coupe.
let chantiers = OperationQueue(); chantiers.maxConcurrentOperationCount = 4
let arrets = Arrets()
let file = OperationQueue(); file.maxConcurrentOperationCount = max(2, ProcessInfo.processInfo.activeProcessorCount - 2)
// Si le moteur tombe d'un coup, le lecteur s'arrête aussitôt, même au milieu d'une longue lecture.
let moteur = DispatchSource.makeProcessSource(identifier: getppid(), eventMask: .exit, queue: .global(qos: .userInteractive)); moteur.setEventHandler { _exit(0) }; moteur.resume()
while let l = readLine() {
    guard let d = try? JSONSerialization.jsonObject(with: Data(l.utf8)) as? Dico, let id = d["id"], let quoi = d["quoi"] as? String else { continue }
    if quoi == "arreter" { arrets.couper(d["vise"] as? Int ?? -1); continue }
    let arret = arrets.ouvrir(id as? Int ?? -1), long = ["copier", "poids", "fouiller", "compresser", "deballer", "vider", "nommer"].contains(quoi)
    func avance(_ x: Dico) { repondre(["id": id, "avance": x]) }
    let o = BlockOperation {
        autoreleasepool {
            do {
                var r: Dico
                switch quoi {
                case "parcourir": r = try parcourir(d["racine"] as? String ?? "", max: d["max"] as? Int ?? 5000, lieux: d["lieux"] as? [String] ?? [])
                case "ouvrir": r = try ouvrir(d)
                case "image": r = try image(d)
                case "reperer": r = try reperer(d)
                case "nommer": r = try nommer(d, arret)
                case "deplacer": r = try deplacer(d)
                case "jeter": r = try jeter(d)
                case "protege": r = ["oui": intouchable(d["c"] as? String ?? "/")]
                case "disques": r = disques(d)
                case "lister": r = try lister(d)
                case "suivre": r = try suivre(d)
                case "infos": r = try infos(d)
                case "detailler": r = detailler(d)
                case "fouiller": r = try fouiller(d, arret)
                case "poids": let p = peser(d["c"] as? String ?? "", arret) { avance(["octets": $0, "fichiers": $1]) }; r = ["octets": p.octets, "place": p.place, "fichiers": p.fichiers, "dossiers": p.dossiers, "refus": p.refus, "arrete": arret.demande]
                case "copier": r = try copier(d, arret, avance)
                case "ranger": r = try ranger(d)
                case "creer": r = try creer(d)
                case "compresser": r = try compresser(d, arret)
                case "deballer": r = try deballer(d, arret)
                case "etiqueter": r = try etiqueter(d)
                case "depuis": r = depuis(d)
                case "alias": r = try raccourci(d)
                case "ejecter": r = try ejecter(d)
                case "corbeilles": r = ["l": corbeilles()]
                case "vider": r = try vider(d, arret, avance)
                case "balayer": r = balayer(d)
                default: throw Refus("demande inconnue")
                }
                r["id"] = id; r["ok"] = true; repondre(r)
            } catch { var e: Dico = ["id": id, "erreur": (error as? Refus)?.texte ?? error.localizedDescription]; e["code"] = (error as? Refus)?.code; repondre(e) }
            arrets.fermer(id as? Int ?? -1)
        }
    }
    o.queuePriority = d["presse"] as? Bool == true ? .veryHigh : .normal
    (long ? chantiers : file).addOperation(o)
}
file.waitUntilAllOperationsAreFinished(); chantiers.waitUntilAllOperationsAreFinished()
_exit(0)
