// Les gestes du Finder : copier, créer, compresser, étiqueter, éjecter, vider la corbeille. Toujours après un oui de l'humain.
// Même copie que le Finder, sous un nom provisoire caché, renommée une fois entière.
import AppKit

/// Un long travail qu'on peut couper.
final class Arret { private let v = NSLock(); private var oui = false; var demande: Bool { v.lock(); defer { v.unlock() }; return oui }; func demander() { v.lock(); oui = true; v.unlock() } }
final class Arrets {
    private let v = NSLock(); private var l: [Int: Arret] = [:]
    func ouvrir(_ id: Int) -> Arret { let a = Arret(); v.lock(); l[id] = a; v.unlock(); return a }
    func fermer(_ id: Int) { v.lock(); l[id] = nil; v.unlock() }
    func couper(_ id: Int) { v.lock(); l[id]?.demander(); v.unlock() }
}

func existe(_ c: String) -> Bool { var s = stat(); return lstat(c, &s) == 0 }
func taille(_ n: Int64) -> String {
    let l: [(Double, String)] = [(1e12, "To"), (1e9, "Go"), (1e6, "Mo"), (1e3, "ko")]; let x = Double(n)
    for (k, u) in l where x >= k { let v = x / k; return (v >= 100 ? String(Int(v.rounded())) : String(format: "%.1f", v).replacingOccurrences(of: ".0", with: "").replacingOccurrences(of: ".", with: ",")) + " " + u }
    return "\(n) octets"
}

/// Ce qui ne se jette, ne se déplace et ne se renomme jamais : un disque, un compte, les dossiers du Mac.
func intouchable(_ c: String) -> Bool {
    let m = NSHomeDirectory(), n = (c as NSString).standardizingPath; if ["/", "/Users", "/System", "/Library", "/Applications", "/Volumes", "/private", "/usr", "/bin", "/sbin", "/etc", "/var", "/tmp", "/opt", m].contains(n) { return true }
    if (n as NSString).deletingLastPathComponent == "/Users" || n.hasPrefix("/System/") { return true }
    if (n as NSString).deletingLastPathComponent == m, ["Desktop", "Documents", "Downloads", "Library", "Movies", "Music", "Pictures", "Public", ".Trash"].contains((n as NSString).lastPathComponent) { return true }
    // Le premier niveau de Bibliothèque, et la racine de chaque nuage : iCloud Drive, Google Drive, kDrive…
    let b = m + "/Library/"; if n.hasPrefix(b) { let r = n.dropFirst(b.count).split(separator: "/").map(String.init); if r.count == 1 || r.count == 2 && ["Mobile Documents", "CloudStorage"].contains(r[0]) || r.count == 3 && r[0] == "Mobile Documents" && ["Documents", "Desktop"].contains(r[2]) { return true } }
    return (try? URL(fileURLWithPath: n).resourceValues(forKeys: [.isVolumeKey]))?.isVolume == true
}

/// « rapport 2.pdf » si « rapport.pdf » est pris.
func nomLibre(_ dossier: String, _ nom: String) -> String {
    let base = dossier == "/" ? "/" : dossier + "/"; if !existe(base + nom) { return base + nom }
    var e = (nom as NSString).pathExtension, b = (nom as NSString).deletingPathExtension; if e.contains(" ") || e.count > 12 || b.isEmpty { e = ""; b = nom }
    var i = 2; while true { let c = base + "\(b) \(i)" + (e.isEmpty ? "" : "." + e); if !existe(c) { return c }; i += 1 }
}

/// Change le nom ou la place, sans jamais prendre celle d'un autre fichier.
func renommerSansRemplacer(_ de: String, _ vers: String) throws {
    if intouchable(de) { throw Refus("ce dossier ne se déplace pas") }
    if renamex_np(de, vers, UInt32(RENAME_EXCL)) == 0 { return }; var code = errno; var a = stat(), b = stat()
    // « photo » devient « Photo » : pour le Mac, c'est déjà lui.
    if code == EEXIST || code == ENOTSUP || code == EINVAL, de != vers, (de as NSString).deletingLastPathComponent == (vers as NSString).deletingLastPathComponent, lstat(de, &a) == 0, lstat(vers, &b) == 0, a.st_ino == b.st_ino, a.st_dev == b.st_dev, a.st_nlink == 1 || a.st_mode & S_IFMT == S_IFDIR { if rename(de, vers) == 0 { return }; code = errno }
    // Les clés USB (FAT, exFAT) n'ont pas ce changement de nom prudent : on regarde juste avant.
    if code == ENOTSUP || code == EINVAL { if existe(vers) { code = EEXIST } else { if rename(de, vers) == 0 { return }; code = errno } }
    if code == EPERM, lstat(de, &a) == 0, a.st_flags & UInt32(UF_IMMUTABLE | UF_APPEND) != 0 { throw Refus("ce fichier est verrouillé", "verrou") }
    throw code == EEXIST ? Refus("un fichier porte déjà ce nom à l'arrivée", "pris") : code == EXDEV ? Refus("l'arrivée est sur un autre disque", "disque") : refus(code, de)
}

// MARK: copier

private func memeDisque(_ a: String, _ b: String) -> Bool { var x = stat(), y = stat(); return lstat(a, &x) == 0 && stat(b, &y) == 0 && x.st_dev == y.st_dev }
/// Même disque, qui sait partager les données : rien n'est vraiment recopié.
private func instantanee(_ de: String, _ dossier: String) -> Bool { memeDisque(de, dossier) && (try? URL(fileURLWithPath: dossier).resourceValues(forKeys: [.volumeSupportsFileCloningKey]))?.volumeSupportsFileCloning == true }
private func libre(_ dossier: String) -> Int64? {
    let v = try? URL(fileURLWithPath: dossier).resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey, .volumeAvailableCapacityKey]); let l = max(v?.volumeAvailableCapacityForImportantUsage ?? 0, Int64(v?.volumeAvailableCapacity ?? -1)); return l >= 0 ? l : nil
}
/// Le dossier d'arrivée est-il dans ce qu'on copie ? Sans cela, la copie se copierait elle-même, sans fin.
private func contient(_ de: String, _ dossier: String) -> Bool {
    var s = stat(); guard lstat(de, &s) == 0, s.st_mode & S_IFMT == S_IFDIR else { return false }
    var c = (dossier as NSString).resolvingSymlinksInPath; while true { var x = stat(); if stat(c, &x) == 0, x.st_dev == s.st_dev, x.st_ino == s.st_ino { return true }; if c == "/" || c.isEmpty { return false }; c = (c as NSString).deletingLastPathComponent }
}
private func sansDroitsParticuliers(_ c: String) { guard let rien = acl_init(0) else { return }; acl_set_link_np(c, ACL_TYPE_EXTENDED, rien); acl_free(UnsafeMutableRawPointer(rien)) }

/// Faux sur les clés FAT et exFAT : le Mac y range les étiquettes dans des fichiers « ._nom » à côté.
private func attributsNatifs(_ c: String) -> Bool {
    var disque = statfs(); guard statfs(c, &disque) == 0 || statfs((c as NSString).deletingLastPathComponent, &disque) == 0 else { return true }
    var q = attrlist(); q.bitmapcount = u_short(ATTR_BIT_MAP_COUNT); q.volattr = attrgroup_t(ATTR_VOL_INFO) | attrgroup_t(ATTR_VOL_CAPABILITIES); var recu = [UInt32](repeating: 0, count: 9)
    let r = withUnsafePointer(to: &disque.f_mntonname) { p in p.withMemoryRebound(to: CChar.self, capacity: Int(MAXPATHLEN)) { getattrlist($0, &q, &recu, recu.count * 4, 0) } }
    return r != 0 || recu[2] & UInt32(VOL_CAP_INT_EXTENDED_ATTR) != 0
}

private struct Marque: Equatable { let o: Int64, m: Int, mn: Int, c: Int, cn: Int; init(_ i: stat) { o = Int64(i.st_size); m = i.st_mtimespec.tv_sec; mn = i.st_mtimespec.tv_nsec; c = i.st_ctimespec.tv_sec; cn = i.st_ctimespec.tv_nsec } }

private final class Copieur {
    let arret: Arret, deNatif: Bool, versNatif: Bool, dire: (Int64) -> Void; var ignores = 0, bouge = false, elements = 0; private var finis: Int64 = 0, code: Int32 = 0, vus: [(String, Marque, Bool)] = []
    init(_ arret: Arret, deNatif: Bool, versNatif: Bool, dire: @escaping (Int64) -> Void) { self.arret = arret; self.deNatif = deNatif; self.versNatif = versNatif; self.dire = dire }
    /// Avant de jeter l'original, tout est relu une dernière fois : un fichier modifié ou ajouté pendant une longue copie se voit ici.
    func intact() -> Bool { for (c, m, rep) in vus { var s = stat(); guard lstat(c, &s) == 0 else { return false }; let n = Marque(s); if rep ? n.m != m.m || n.mn != m.mn : n != m { return false } }; return true }
    func copier(_ s: String, _ d: String) throws {
        if arret.demande { throw Refus("arrêté", "arrete") }; var i = stat(); guard lstat(s, &i) == 0 else { throw refus(errno, s) }; elements += 1; vus.append((s, Marque(i), i.st_mode & S_IFMT == S_IFDIR))
        switch i.st_mode & S_IFMT {
        case S_IFDIR:
            let noms = try lister(s); guard mkdir(d, 0o700) == 0 else { throw refus(errno, d) }; for n in noms { try copier(s + "/" + n, d + "/" + n) }
            // Ses droits et ses dates en dernier : un dossier verrouillé n'accepterait plus son contenu.
            guard copyfile(s, d, nil, copyfile_flags_t(COPYFILE_METADATA | COPYFILE_NOFOLLOW)) == 0 || errno == ENOTSUP else { throw refus(errno, s) }
            var j = stat(); if lstat(s, &j) != 0 || j.st_mtimespec.tv_sec != i.st_mtimespec.tv_sec || j.st_mtimespec.tv_nsec != i.st_mtimespec.tv_nsec { bouge = true }
        case S_IFREG, S_IFLNK:
            try fichier(s, d); finis += Int64(i.st_size); dire(finis); var j = stat(); if lstat(s, &j) != 0 || Marque(j) != Marque(i) { bouge = true } // modifié pendant la copie : l'original ne partira pas
        default: ignores += 1 // une prise de communication d'un programme ouvert, sans contenu
        }
    }
    private func lister(_ s: String) throws -> [String] {
        guard let f = opendir(s) else { throw refus(errno, s) }; defer { closedir(f) }; var l: [String] = []; errno = 0
        while let e = readdir(f) { let n = withUnsafePointer(to: &e.pointee.d_name) { $0.withMemoryRebound(to: CChar.self, capacity: Int(MAXPATHLEN)) { String(cString: $0) } }; if n != ".", n != ".." { l.append(n) }; errno = 0 }
        guard errno == 0 else { throw refus(errno, s) }; guard !(deNatif && versNatif), l.contains(where: { $0.hasPrefix("._") }) else { return l }
        // « ._photo.jpg » à côté de « photo.jpg » : ses étiquettes, rangées à part. Depuis une clé, elles suivent toutes seules ; vers une clé, elles passent d'abord.
        let la = Set(l); var a: [String] = [], b: [String] = []; for n in l { if n.hasPrefix("._"), la.contains(String(n.dropFirst(2))), Self.appleDouble(s + "/" + n) { a.append(n) } else { b.append(n) } }; return deNatif ? a + b : b
    }
    private static func appleDouble(_ c: String) -> Bool { guard let f = FileHandle(forReadingAtPath: c) else { return false }; defer { try? f.close() }; return (try? f.read(upToCount: 4)) == Data([0, 5, 0x16, 7]) }
    private func fichier(_ s: String, _ d: String) throws {
        let etat = copyfile_state_alloc(); defer { copyfile_state_free(etat) }
        let rappel: copyfile_callback_t = { quoi, etape, etat, _, _, ctx in
            guard let ctx else { return COPYFILE_CONTINUE }; let c = Unmanaged<Copieur>.fromOpaque(ctx).takeUnretainedValue(); if etape == COPYFILE_ERR { c.code = errno; return COPYFILE_QUIT }
            if quoi == COPYFILE_COPY_DATA, etape == COPYFILE_PROGRESS { var o: off_t = 0; copyfile_state_get(etat, UInt32(COPYFILE_STATE_COPIED), &o); c.dire(c.finis + o) }
            return c.arret.demande ? COPYFILE_QUIT : COPYFILE_CONTINUE
        }
        copyfile_state_set(etat, UInt32(COPYFILE_STATE_STATUS_CB), unsafeBitCast(rappel, to: UnsafeRawPointer.self)); copyfile_state_set(etat, UInt32(COPYFILE_STATE_STATUS_CTX), Unmanaged.passUnretained(self).toOpaque()); code = 0
        let (r, brut) = withExtendedLifetime(self) { () -> (Int32, Int32) in let r = copyfile(s, d, etat, copyfile_flags_t(COPYFILE_CLONE | COPYFILE_ACL)); return (r, errno) }; guard r != 0 else { return }
        if arret.demande { throw Refus("arrêté", "arrete") }; let c = code != 0 ? code : brut; throw c == EEXIST ? Refus("deux fichiers ont le même nom pour ce disque : « \((s as NSString).lastPathComponent) »") : refus(c, s)
    }
}

let PREFIXE = ".eclaireur-copie-"
/// Un travail à part, interrompu : ses protections sont levées, puis il est effacé. Jamais rien d'autre.
func effacerAtelier(_ c: String) {
    guard (c as NSString).lastPathComponent.hasPrefix(PREFIXE), existe(c) else { return }; try? effacer(c)
}
/// Efface pour de bon. Réservé aux copies provisoires et à la corbeille.
private func effacer(_ c: String) throws {
    if (try? FileManager.default.removeItem(atPath: c)) != nil || !existe(c) { return }; liberer(c); do { try FileManager.default.removeItem(atPath: c) } catch { if arracher(c) || !existe(c) { return }; throw error }
}
/// Sur une clé exFAT, le Mac rend « é » écrit autrement que sur le disque, puis dit que le fichier n'existe pas : on essaie les deux écritures.
private func arracher(_ c: String) -> Bool {
    var s = stat(); guard lstat(c, &s) == 0 else { return true }; let rep = s.st_mode & S_IFMT == S_IFDIR; if rep { for n in (try? FileManager.default.contentsOfDirectory(atPath: c)) ?? [] { _ = arracher(c + "/" + n) } }
    let d = (c as NSString).deletingLastPathComponent, n = (c as NSString).lastPathComponent; for x in [n, n.precomposedStringWithCanonicalMapping, n.decomposedStringWithCanonicalMapping] { if (rep ? rmdir(d + "/" + x) : unlink(d + "/" + x)) == 0 { return true }; if errno != ENOENT { return false } }; return false
}
func liberer(_ c: String) {
    var i = stat(); guard lstat(c, &i) == 0 else { return }; if i.st_mode & S_IFMT == S_IFREG, i.st_nlink > 1 { return } // le même fichier existe ailleurs sous un autre nom : on ne touche pas à son verrou
    if i.st_flags != 0 { lchflags(c, 0) }; guard i.st_mode & S_IFMT != S_IFLNK else { return }; sansDroitsParticuliers(c)
    guard i.st_mode & S_IFMT == S_IFDIR else { return }; chmod(c, 0o700); for n in (try? FileManager.default.contentsOfDirectory(atPath: c)) ?? [] { liberer(c + "/" + n) }
}
/// Donne son vrai nom à un travail fini, sans jamais prendre la place d'un autre. Un fichier verrouillé le reste.
func poser(_ c: String, _ dossier: String, _ nom: String) throws -> String {
    var i = stat(); guard lstat(c, &i) == 0 else { throw refus(errno, c) }; let verrous = UInt32(UF_IMMUTABLE | UF_APPEND), rep = i.st_mode & S_IFMT == S_IFDIR
    if i.st_flags & verrous != 0 { lchflags(c, i.st_flags & ~verrous) }; let droits = acl_get_link_np(c, ACL_TYPE_EXTENDED); defer { if let droits { acl_free(UnsafeMutableRawPointer(droits)) } }
    if droits != nil { sansDroitsParticuliers(c) }; if rep, i.st_mode & 0o700 != 0o700 { chmod(c, i.st_mode & 0o7777 | 0o700) }
    while true {
        let vers = nomLibre(dossier, nom)
        do { try renommerSansRemplacer(c, vers) } catch let e as Refus where e.code == "pris" { continue }
        if rep, i.st_mode & 0o700 != 0o700 { chmod(vers, i.st_mode & 0o7777) }; if let droits { acl_set_link_np(vers, ACL_TYPE_EXTENDED, droits) }; if i.st_flags & verrous != 0 { lchflags(vers, i.st_flags) }
        return vers
    }
}
private func demandeCopie(_ d: Dico) throws -> (vers: String, atelier: String) {
    guard let vers = d["vers"] as? String, let a = d["atelier"] as? String, a.hasPrefix(PREFIXE), !a.contains("/") else { throw Refus("demande incomplète") }; var s = stat(); guard stat(vers, &s) == 0, s.st_mode & S_IFMT == S_IFDIR else { throw Refus("le dossier d'arrivée n'est plus là", "parti") }
    guard access(vers, W_OK) == 0 else { throw refus(errno, vers) }; return (vers, (vers == "/" ? "" : vers) + "/" + a)
}

/// Copie un fichier ou un dossier entier dans « vers ». En cas d'arrêt ou d'erreur, il ne reste rien à l'arrivée et l'original n'a pas bougé.
func copier(_ d: Dico, _ arret: Arret, _ avance: @escaping (Dico) -> Void) throws -> Dico {
    guard let de = d["de"] as? String else { throw Refus("demande incomplète") }; let (vers, atelier) = try demandeCopie(d); guard existe(de) else { throw Refus("ce fichier n'est plus là", "parti") }
    if contient(de, vers) { throw Refus("un dossier ne peut pas se copier dans lui-même") }
    var total: Int64 = 0; if !instantanee(de, vers) { total = peser(de, arret).octets; if arret.demande { throw Refus("arrêté", "arrete") }; if let l = libre(vers), total > l { throw Refus("il n'y a pas assez de place : il faut \(taille(total)), il reste \(taille(l))", "place") } }
    var dit = Date.distantPast; let c = Copieur(arret, deNatif: attributsNatifs(de), versNatif: attributsNatifs(vers)) { o in if Date().timeIntervalSince(dit) > 0.2 { dit = Date(); avance(["fait": o, "total": total]) } }
    do {
        try c.copier(de, atelier); if c.ignores > 0, !existe(atelier) { throw Refus("ce fichier n'a pas de contenu à copier") }
        return ["ou": try poser(atelier, vers, d["nom"] as? String ?? (de as NSString).lastPathComponent), "bouge": c.bouge || c.ignores > 0 || d["part"] as? Bool == true && !c.intact(), "octets": total, "elements": c.elements]
    } catch { effacerAtelier(atelier); throw error }
}
/// Au démarrage : efface ce qu'une coupure aurait laissé à moitié copié. Seuls les noms provisoires d'Éclaireur sont acceptés.
func balayer(_ d: Dico) -> Dico {
    var restes: [String] = []; for c in d["chemins"] as? [String] ?? [] { let n = (c as NSString).lastPathComponent; guard n.hasPrefix(PREFIXE), UUID(uuidString: String(n.dropFirst(PREFIXE.count))) != nil else { continue }; if existe(c) { effacerAtelier(c); if existe(c) { restes.append(c) } } else if !existe((c as NSString).deletingLastPathComponent) { restes.append(c) } }; return ["restes": restes]
}

// MARK: créer, compresser, déballer, étiqueter

func creer(_ d: Dico) throws -> Dico {
    guard let dans = d["dans"] as? String, let nom = d["nom"] as? String, !nom.isEmpty, !nom.contains("/") else { throw Refus("demande incomplète") }; let c = (dans == "/" ? "" : dans) + "/" + nom
    guard mkdir(c, 0o755) == 0 else { throw errno == EEXIST ? Refus("« \(nom) » existe déjà ici", "pris") : refus(errno, dans) }; return ["ou": c]
}

private func ditto(_ a: [String], _ arret: Arret) throws {
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/ditto"); p.arguments = a; p.standardError = FileHandle.nullDevice; p.standardOutput = FileHandle.nullDevice; try p.run()
    while p.isRunning { usleep(60_000); if arret.demande { p.terminate(); p.waitUntilExit(); throw Refus("arrêté", "arrete") } }; guard p.terminationStatus == 0 else { throw Refus("ce fichier est abîmé, ou il n'y a plus de place") }
}
/// Un élément : « rapport.pdf.zip ». Plusieurs : « Archive.zip ». L'archive est fabriquée à part, puis posée entière.
func compresser(_ d: Dico, _ arret: Arret) throws -> Dico {
    guard let l = d["chemins"] as? [String], let un = l.first else { throw Refus("demande incomplète") }; let (vers, atelier) = try demandeCopie(d); guard mkdir(atelier, 0o700) == 0 else { throw refus(errno, vers) }; defer { effacerAtelier(atelier) }
    let zip = atelier + "/archive.zip"; var s = stat()
    if l.count == 1, lstat(un, &s) == 0, s.st_mode & S_IFMT != S_IFLNK { try ditto(["-c", "-k", "--sequesterRsrc", "--keepParent", un, zip], arret) } else {
        let c = atelier + "/contenu"; mkdir(c, 0o700); for x in l { let k = Copieur(arret, deNatif: attributsNatifs(x), versNatif: attributsNatifs(vers)) { _ in }; try k.copier(x, nomLibre(c, (x as NSString).lastPathComponent)) }; try ditto(["-c", "-k", "--sequesterRsrc", c, zip], arret)
    }
    guard let nf = d["fini"] as? String, nf.hasPrefix(PREFIXE), !nf.contains("/") else { throw Refus("demande incomplète") }; let fini = (vers as NSString).appendingPathComponent(nf); try renommerSansRemplacer(zip, fini); return ["ou": try poser(fini, vers, l.count == 1 ? (un as NSString).lastPathComponent + ".zip" : "Archive.zip")]
}
/// Sort le contenu d'un ZIP dans un dossier neuf. Venu d'Internet, il le reste : le Mac continue de prévenir avant d'ouvrir ce qu'il contient.
func deballer(_ d: Dico, _ arret: Arret) throws -> Dico {
    guard let f = d["de"] as? String else { throw Refus("demande incomplète") }; let (vers, atelier) = try demandeCopie(d)
    do {
        try ditto(["-x", "-k", f, atelier], arret); let q = "com.apple.quarantine", n = getxattr(f, q, nil, 0, 0, 0)
        if n > 0 { var b = [UInt8](repeating: 0, count: n); getxattr(f, q, &b, n, 0, 0); setxattr(atelier, q, b, n, 0, XATTR_NOFOLLOW); if let e = FileManager.default.enumerator(atPath: atelier) { for case let r as String in e { setxattr(atelier + "/" + r, q, b, n, 0, XATTR_NOFOLLOW) } } }
        return ["ou": try poser(atelier, vers, ((f as NSString).lastPathComponent as NSString).deletingPathExtension)]
    } catch { effacerAtelier(atelier); throw error }
}
func etiqueter(_ d: Dico) throws -> Dico {
    guard let c = d["c"] as? String else { throw Refus("demande incomplète") }; var i = stat(); guard lstat(c, &i) == 0 else { throw refus(errno, c) }
    // Sur un lien, le Mac étiquetterait le vrai fichier, ailleurs.
    if i.st_mode & S_IFMT == S_IFLNK { throw Refus("« \((c as NSString).lastPathComponent) » est un raccourci, l'étiquette se met sur le vrai fichier") }
    let nom = { (t: String) in t.components(separatedBy: "\n")[0] }, avant = etiquettes(c); var l = d["noms"] as? [String] ?? avant; if let n = d["ajoute"] as? String { l = l.filter { nom($0) != n } + [n] }
    do { try (URL(fileURLWithPath: c) as NSURL).setResourceValue(l.map(nom) as NSArray, forKey: .tagNamesKey) } catch { throw Refus("ce fichier ne se laisse pas étiqueter") }
    // Le Mac oublie la couleur d'une étiquette qu'il ne connaît pas : elle est remise telle qu'elle était.
    let apres = etiquettes(c), voulu = apres.map { a in a.contains("\n") && !a.hasSuffix("\n0") ? a : l.first { nom($0) == nom(a) && $0.contains("\n") } ?? a }
    if voulu != apres, let b = try? PropertyListSerialization.data(fromPropertyList: voulu, format: .binary, options: 0) { _ = b.withUnsafeBytes { setxattr(c, "com.apple.metadata:_kMDItemUserTags", $0.baseAddress, b.count, 0, XATTR_NOFOLLOW) } }
    return ["avant": avant]
}
/// Ce qu'Éclaireur a créé a-t-il changé depuis ? « annule » le jetterait, avec ce que l'humain y a mis. Un simple passage du Finder ne compte pas.
func depuis(_ d: Dico) -> Dico {
    guard let c = d["c"] as? String, let t = d["t"] as? Double else { return ["oui": false] }; let apres = { (x: timespec) in Double(x.tv_sec) + Double(x.tv_nsec) / 1e9 > t + 2 }
    func neuf(_ c: String) -> Bool {
        var i = stat(); guard lstat(c, &i) == 0 else { return false }; guard i.st_mode & S_IFMT == S_IFDIR else { return apres(i.st_mtimespec) || apres(i.st_ctimespec) }
        var s = stat(); if apres(i.st_mtimespec), lstat(c + "/.DS_Store", &s) != 0 || !apres(s.st_ctimespec) { return true }
        for n in (try? FileManager.default.contentsOfDirectory(atPath: c)) ?? [] where n != ".DS_Store" && !n.hasPrefix("._") { if neuf(c + "/" + n) { return true } }; return false
    }
    return ["oui": neuf(c)]
}
/// « rapport.pdf alias », comme le Finder.
func raccourci(_ d: Dico) throws -> Dico {
    guard let c = d["c"] as? String, let vers = d["vers"] as? String else { throw Refus("demande incomplète") }; let u = URL(fileURLWithPath: c), ou = nomLibre(vers, u.lastPathComponent + " alias")
    do { try URL.writeBookmarkData(u.bookmarkData(options: .suitableForBookmarkFile, includingResourceValuesForKeys: nil, relativeTo: nil), to: URL(fileURLWithPath: ou)) } catch { throw Refus("je ne peux pas créer ce raccourci ici") }; return ["ou": ou]
}

// MARK: éjecter, vider la corbeille

func ejecter(_ d: Dico) throws -> Dico {
    guard let c = d["c"] as? String, c.hasPrefix("/Volumes/"), let x = unDisque(URL(fileURLWithPath: c)), x["genre"] as? String != "mac" else { throw Refus("ce disque ne s'éjecte pas") }
    // Le disque entier, comme le Finder : éjecter un seul volume laisserait le disque attaché, et ses autres volumes ouverts.
    let fini = DispatchSemaphore(value: 0); var erreur: Error?; FileManager.default.unmountVolume(at: URL(fileURLWithPath: c), options: x["genre"] as? String == "reseau" ? [.withoutUI] : [.withoutUI, .allPartitionsAndEjectDisk]) { erreur = $0; fini.signal() }; fini.wait()
    if erreur != nil { throw Refus("un programme s'en sert encore", "pris") }; return [:]
}
/// La corbeille du Mac, et celle de chaque disque branché.
func corbeilles() -> [String] { [NSHomeDirectory() + "/.Trash"] + ((try? FileManager.default.contentsOfDirectory(atPath: "/Volumes")) ?? []).map { "/Volumes/\($0)/.Trashes/\(getuid())" }.filter { existe($0) && !memeDisque($0, "/") } }
/// Le seul geste sans retour. N'accepte que de vraies corbeilles (ou celle de l'essai), et n'efface que ce que l'humain a vu : la liste de noms donnée.
func vider(_ d: Dico, _ arret: Arret, _ avance: @escaping (Dico) -> Void) throws -> Dico {
    guard let l = d["chemins"] as? [String] else { throw Refus("demande incomplète") }; let permis = Set((d["corbeille"] as? String).map { [$0] } ?? corbeilles()); var faits = 0, rates: [String] = []
    for c in l { if arret.demande { break }; guard permis.contains((c as NSString).deletingLastPathComponent), ![".", "..", ""].contains((c as NSString).lastPathComponent) else { throw Refus("ce n'est pas dans la corbeille") }
        do { try effacer(c) } catch { rates.append((c as NSString).lastPathComponent); continue }; faits += 1; avance(["fait": faits, "total": l.count]) }
    return ["faits": faits, "rates": rates, "arrete": arret.demande]
}

/// Déplace dans un dossier du même disque. Si le nom y est pris, le nouveau venu devient « nom 2 » : rien n'est jamais remplacé.
func ranger(_ d: Dico) throws -> Dico {
    guard let de = d["de"] as? String, let vers = d["vers"] as? String else { throw Refus("demande incomplète") }; let ici = ((de as NSString).deletingLastPathComponent as NSString).resolvingSymlinksInPath
    if ici == (vers as NSString).resolvingSymlinksInPath { throw Refus("il y est déjà", "la") }; if contient(de, vers) { throw Refus("un dossier ne peut pas aller dans lui-même") }
    while true { let ou = nomLibre(vers, (de as NSString).lastPathComponent); do { try renommerSansRemplacer(de, ou); return ["ou": ou] } catch let e as Refus where e.code == "pris" { continue } }
}
