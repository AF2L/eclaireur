// Parcourir le Mac comme avec le Finder : les disques, le contenu d'un dossier, les informations, les poids, la recherche par nom.
// Tout est en lecture seule ici. Les gestes sont dans gestes.swift.
import AppKit
import CoreServices
import DiskArbitration

/// Le Mac a dit non. « acces » : il faut l'Accès complet au disque ; « droits » : le fichier est à quelqu'un d'autre.
func refus(_ code: Int32, _ chemin: String) -> Refus {
    switch code {
    case EPERM: return Refus("le Mac ne me laisse pas entrer ici", "acces")
    case EACCES: return Refus("ce dossier est réservé à un autre compte du Mac", "droits")
    case ENOENT, ENOTDIR: return Refus("ce n'est plus là", "parti")
    case EROFS: return Refus("ce disque ne se laisse pas écrire", "lecture")
    case ENOSPC: return Refus("il n'y a plus de place sur ce disque", "place")
    case EBUSY: return Refus("un programme s'en sert en ce moment", "occupe")
    case EFBIG: return Refus("ce fichier est trop gros pour ce disque")
    case EIO, ENXIO, ENODEV: return Refus("ce disque ne répond plus", "parti")
    default: return Refus("le Mac refuse (\(String(cString: strerror(code))))")
    }
}

/// Vrai si l'humain a donné l'Accès complet au disque : ce fichier du Mac ne s'ouvre qu'avec lui. Il est ouvert, jamais lu.
func accesComplet() -> Bool {
    let d = open("/Library/Application Support/com.apple.TCC/TCC.db", O_RDONLY); guard d >= 0 else { return false }; close(d); return true
}

/// Sans l'accès complet, entrer ici ferait surgir une demande du Mac par application. Un calcul de poids ou une recherche les laisse de côté et le dit.
func reserve(_ chemin: String, _ complet: Bool) -> Bool {
    if complet { return false }; let b = NSHomeDirectory() + "/Library/"
    if chemin.hasPrefix(b) { return ["Containers", "Group Containers", "Daemon Containers", "CloudStorage", "Mobile Documents", "Calendars", "Reminders", "Mail", "Messages", "Safari", "Cookies", "HomeKit", "IdentityServices", "Suggestions", "Application Support/AddressBook", "Application Support/com.apple.TCC", "Application Support/MobileSync"].contains(String(chemin.dropFirst(b.count))) }
    return ["photoslibrary", "musiclibrary", "tvlibrary", "photolibrary"].contains((chemin as NSString).pathExtension.lowercased()) || chemin == NSHomeDirectory() + "/.Trash"
}

// MARK: les disques

func unDisque(_ u: URL) -> Dico? {
    let cles: Set<URLResourceKey> = [.volumeLocalizedNameKey, .volumeTotalCapacityKey, .volumeAvailableCapacityKey, .volumeAvailableCapacityForImportantUsageKey, .volumeLocalizedFormatDescriptionKey, .volumeIsRootFileSystemKey, .volumeIsInternalKey, .volumeIsLocalKey, .volumeIsReadOnlyKey]
    guard let v = try? u.resourceValues(forKeys: cles) else { return nil }
    let total = Int64(v.volumeTotalCapacity ?? 0), large = v.volumeAvailableCapacityForImportantUsage ?? 0, libre = min(large > 0 ? large : Int64(v.volumeAvailableCapacity ?? 0), total)
    let x = DASessionCreate(nil).flatMap { DADiskCreateFromVolumePath(nil, $0, u as CFURL) }.flatMap { DADiskCopyDescription($0) as? [String: Any] } ?? [:]
    let racine = v.volumeIsRootFileSystem ?? (u.path == "/"), image = x[kDADiskDescriptionDeviceProtocolKey as String] as? String == "Virtual Interface" || x[kDADiskDescriptionDeviceModelKey as String] as? String == "Disk Image"
    let genre = racine ? "mac" : v.volumeIsLocal == false ? "reseau" : image ? "image" : v.volumeIsInternal == true ? "interne" : x[kDADiskDescriptionMediaRemovableKey as String] as? Bool == true ? "cle" : "externe"
    return ["c": u.path, "nom": v.volumeLocalizedName ?? u.lastPathComponent, "total": total, "libre": libre, "format": v.volumeLocalizedFormatDescription ?? "", "genre": genre, "lecture": v.volumeIsReadOnly ?? false]
}

func disques(_ d: Dico) -> Dico {
    // Les disques techniques (Recovery, simulateurs d'iPhone…) restent cachés, comme dans le Finder.
    let l = (FileManager.default.mountedVolumeURLs(includingResourceValuesForKeys: nil, options: [.skipHiddenVolumes]) ?? []).filter { $0.path == "/" || $0.path.hasPrefix("/Volumes/") }.compactMap(unDisque)
    let complet = accesComplet(), maison = d["maison"] as? String ?? NSHomeDirectory(); var nuages: [String] = []
    if complet || maison != NSHomeDirectory() { let c = maison + "/Library/CloudStorage"; nuages = ((try? FileManager.default.contentsOfDirectory(atPath: c)) ?? []).filter { !$0.hasPrefix(".") }.sorted().map { c + "/" + $0 } }
    return ["disques": l, "complet": complet, "nuages": nuages]
}

// MARK: le contenu d'un dossier

func etiquettes(_ chemin: String) -> [String] {
    let n = "com.apple.metadata:_kMDItemUserTags", t = getxattr(chemin, n, nil, 0, 0, XATTR_NOFOLLOW); guard t > 0 else { return [] }
    var b = Data(count: t); guard b.withUnsafeMutableBytes({ getxattr(chemin, n, $0.baseAddress, t, 0, XATTR_NOFOLLOW) }) == t else { return [] }
    return (try? PropertyListSerialization.propertyList(from: b, format: nil)) as? [String] ?? []
}

/// Une ligne de la liste. Rien n'est ouvert : le nom, le genre, la taille et les dates suffisent.
func uneLigne(_ dossier: String, _ nom: String) -> Dico? {
    let c = dossier == "/" ? "/" + nom : dossier + "/" + nom; var s = stat(); guard lstat(c, &s) == 0 else { return nil }
    var genre = s.st_mode & S_IFMT, lien = false
    if genre == S_IFLNK { lien = true; var v = stat(); if stat(c, &v) == 0 { genre = v.st_mode & S_IFMT; if genre == S_IFREG { s.st_size = v.st_size } } }
    let dossierVrai = genre == S_IFDIR, ext = (nom as NSString).pathExtension
    let paquet = dossierVrai && !ext.isEmpty && NSWorkspace.shared.isFilePackage(atPath: c)
    // Un raccourci du Finder est un petit fichier marqué « alias ».
    if !lien, genre == S_IFREG, s.st_size < 1_000_000 { var i = [UInt8](repeating: 0, count: 32); if getxattr(c, "com.apple.FinderInfo", &i, 32, 0, XATTR_NOFOLLOW) == 32, i[8] & 0x80 != 0 { lien = true } }
    var e: Dico = ["n": nom, "d": dossierVrai && !paquet, "t": Int64(s.st_size), "m": Int(s.st_mtimespec.tv_sec), "c": Int(s.st_birthtimespec.tv_sec)]
    if paquet { e["p"] = true }; if lien { e["a"] = true }; if s.st_flags & 0x4000_0000 != 0 { e["l"] = true }; if s.st_flags & UInt32(UF_IMMUTABLE) != 0 { e["v"] = true }
    if nom.hasPrefix(".") || s.st_flags & UInt32(UF_HIDDEN) != 0 { e["k"] = true }
    let t = etiquettes(c); if !t.isEmpty { e["e"] = t }
    return e
}

func lister(_ d: Dico) throws -> Dico {
    guard let c = d["c"] as? String else { throw Refus("dossier manquant") }; let caches = d["caches"] as? Bool ?? false, max = d["max"] as? Int ?? 20_000
    guard let flux = opendir(c) else { throw refus(errno, c) }; defer { closedir(flux) }
    var l: [Dico] = [], applications = 0, invisibles = 0, total = 0
    while true {
        errno = 0; guard let x = readdir(flux) else { break } // les vérifications de la ligne d'avant laissent parfois une erreur qui n'est pas la nôtre
        let n = withUnsafePointer(to: &x.pointee.d_name) { $0.withMemoryRebound(to: CChar.self, capacity: Int(MAXPATHLEN)) { String(cString: $0) } }
        if [".", "..", ".DS_Store", ".localized"].contains(n) || n.hasPrefix("._") || n.hasPrefix(".eclaireur-copie-") { continue }
        guard let e = uneLigne(c, n) else { continue }
        if n.lowercased().hasSuffix(".app") { applications += 1; continue }
        if e["k"] != nil, !caches { invisibles += 1; continue }
        total += 1; if l.count < max { l.append(e) }
    }
    if errno != 0 { throw refus(errno, c) }
    let v = unDisque((try? URL(fileURLWithPath: c).resourceValues(forKeys: [.volumeURLKey]))?.volume ?? URL(fileURLWithPath: "/"))
    return ["elements": l, "total": total, "applications": applications, "caches": invisibles, "disque": v ?? [:], "ecrire": access(c, W_OK) == 0]
}

/// Où mène un raccourci, qu'il vienne du Finder ou d'un programme.
func suivre(_ d: Dico) throws -> Dico {
    guard let c = d["c"] as? String else { throw Refus("fichier manquant") }; var u = URL(fileURLWithPath: c)
    if let v = try? URL(resolvingAliasFileAt: u, options: [.withoutUI, .withoutMounting]) { u = v }
    var s = stat(); guard let vrai = realpath(u.path, nil), stat(vrai, &s) == 0 else { throw Refus("ce raccourci ne mène plus nulle part", "parti") }; let ou = String(cString: vrai); free(vrai)
    return ["c": ou, "d": s.st_mode & S_IFMT == S_IFDIR && !NSWorkspace.shared.isFilePackage(atPath: ou)]
}

// MARK: les informations

func infos(_ d: Dico) throws -> Dico {
    guard let c = d["c"] as? String else { throw Refus("fichier manquant") }; var s = stat(); guard lstat(c, &s) == 0 else { throw refus(errno, c) }
    let u = URL(fileURLWithPath: c), v = try? u.resourceValues(forKeys: [.contentAccessDateKey, .addedToDirectoryDateKey, .isVolumeKey, .totalFileAllocatedSizeKey, .hasHiddenExtensionKey])
    var r = uneLigne((c as NSString).deletingLastPathComponent, (c as NSString).lastPathComponent) ?? [:]; if c == "/" { r = ["n": "/", "d": true] }
    r["c"] = Int(s.st_birthtimespec.tv_sec); r["m"] = Int(s.st_mtimespec.tv_sec)
    r["ouvert"] = (v?.contentAccessDate).map { Int($0.timeIntervalSince1970) }; r["ajoute"] = (v?.addedToDirectoryDate).map { Int($0.timeIntervalSince1970) }
    r["place"] = Int64(v?.totalFileAllocatedSize ?? Int(s.st_blocks) * 512); r["ecrire"] = access(c, W_OK) == 0; r["proprietaire"] = getpwuid(s.st_uid).map { String(cString: $0.pointee.pw_name) } ?? ""; r["moi"] = s.st_uid == getuid(); r["droits"] = String(s.st_mode & 0o777, radix: 8)
    if v?.isVolume == true { r["disque"] = unDisque(u) }
    // Ce que le Mac sait déjà du fichier (Spotlight) : rien n'est ouvert.
    if s.st_mode & S_IFMT != S_IFDIR || r["p"] != nil, let m = MDItemCreateWithURL(nil, u as CFURL) {
        func lire(_ k: String) -> Any? { MDItemCopyAttribute(m, k as CFString) }
        if let x = lire("kMDItemPixelWidth") as? Int, let y = lire("kMDItemPixelHeight") as? Int { r["pixels"] = [x, y] }
        if let x = lire("kMDItemDurationSeconds") as? Double { r["duree"] = x }; if let x = lire("kMDItemNumberOfPages") as? Int { r["pages"] = x }
        if let x = lire("kMDItemWhereFroms") as? [String], let h = x.compactMap({ URL(string: $0)?.host() }).first { r["vient"] = h }
    }
    if r["d"] as? Bool != true, r["a"] == nil, let a = NSWorkspace.shared.urlForApplication(toOpen: u) { r["app"] = FileManager.default.displayName(atPath: a.path).replacingOccurrences(of: ".app", with: "") }
    return r
}

/// Pèse un fichier ou un dossier entier, sans sortir de son disque et sans faire venir ce qui est resté en ligne.
func peser(_ c: String, _ arret: Arret, avance: ((Int64, Int) -> Void)? = nil) -> (octets: Int64, place: Int64, fichiers: Int, dossiers: Int, refus: Int) {
    let avant = getiopolicy_np(IOPOL_TYPE_VFS_MATERIALIZE_DATALESS_FILES, IOPOL_SCOPE_THREAD); setiopolicy_np(IOPOL_TYPE_VFS_MATERIALIZE_DATALESS_FILES, IOPOL_SCOPE_THREAD, IOPOL_MATERIALIZE_DATALESS_FILES_OFF)
    defer { if avant >= 0 { setiopolicy_np(IOPOL_TYPE_VFS_MATERIALIZE_DATALESS_FILES, IOPOL_SCOPE_THREAD, avant) } }
    var octets: Int64 = 0, place: Int64 = 0, fichiers = 0, dossiers = 0, refuses = 0, tours = 0, vus = Set<UInt64>(), dit = Date(); let complet = accesComplet()
    let p = strdup(c); defer { free(p) }; var a: [UnsafeMutablePointer<CChar>?] = [p, nil]
    guard let fts = fts_open(&a, FTS_PHYSICAL | FTS_NOCHDIR | FTS_XDEV, nil) else { return (0, 0, 0, 0, 1) }; defer { fts_close(fts) }
    while let e = fts_read(fts) {
        tours += 1; if tours & 1023 == 0 { if arret.demande { break }; if Date().timeIntervalSince(dit) > 0.3 { dit = Date(); avance?(octets, fichiers) } }
        switch Int32(e.pointee.fts_info) {
        case FTS_D: if e.pointee.fts_level > 0 { dossiers += 1 }; if reserve(String(cString: e.pointee.fts_path), complet) { fts_set(fts, e, FTS_SKIP); refuses += 1 }
        case FTS_F, FTS_SL, FTS_SLNONE, FTS_DEFAULT:
            guard let s = e.pointee.fts_statp?.pointee else { continue }; fichiers += 1
            if s.st_nlink > 1, !vus.insert(s.st_ino).inserted { continue } // le même contenu sous deux noms ne pèse qu'une fois
            octets += Int64(s.st_size); place += Int64(s.st_blocks) * 512
        case FTS_DNR, FTS_ERR, FTS_NS: refuses += 1
        default: break
        }
    }
    return (octets, place, fichiers, dossiers, refuses)
}

/// Cherche par nom, dossier après dossier, quand Spotlight ne connaît pas ce disque. Tous les mots doivent y être, sans compter les accents.
func fouiller(_ d: Dico, _ arret: Arret) throws -> Dico {
    let ext = Set(d["ext"] as? [String] ?? []); guard let c = d["c"] as? String, let mots = d["mots"] as? [String], !mots.isEmpty || !ext.isEmpty else { throw Refus("demande incomplète") }; let max = d["max"] as? Int ?? 300, complet = accesComplet(), q = mots.map(plat)
    let p = strdup(c); defer { free(p) }; var a: [UnsafeMutablePointer<CChar>?] = [p, nil], l: [String] = [], tours = 0
    guard let fts = fts_open(&a, FTS_PHYSICAL | FTS_NOCHDIR | FTS_XDEV, nil) else { throw refus(errno, c) }; defer { fts_close(fts) }
    while let e = fts_read(fts), l.count < max {
        tours += 1; if tours & 1023 == 0, arret.demande { break }; let quoi = Int32(e.pointee.fts_info); if quoi == FTS_DP || e.pointee.fts_level == 0 { continue }
        let f = String(cString: e.pointee.fts_path), n = (f as NSString).lastPathComponent
        if n.hasPrefix(".") || n.hasSuffix(".app") || horsJeu.contains(n) || f == NSHomeDirectory() + "/Library" || (quoi == FTS_D && reserve(f, complet)) { if quoi == FTS_D { fts_set(fts, e, FTS_SKIP) }; continue }
        if !ext.isEmpty && !ext.contains((n as NSString).pathExtension.lowercased()) { continue }; let x = plat(n); if q.allSatisfy({ x.contains($0) }) { l.append(f) }
    }
    return ["trouves": l, "arrete": arret.demande]
}
func plat(_ s: String) -> String { s.folding(options: [.diacriticInsensitive, .caseInsensitive, .widthInsensitive], locale: nil) }

/// Le détail des lignes trouvées par une recherche, dans le même ordre.
func detailler(_ d: Dico) -> Dico {
    ["elements": (d["chemins"] as? [String] ?? []).compactMap { c -> Dico? in guard !(c as NSString).lastPathComponent.lowercased().hasSuffix(".app"), var e = uneLigne((c as NSString).deletingLastPathComponent, (c as NSString).lastPathComponent), e["k"] == nil else { return nil }; e["ou"] = c; return e }]
}
