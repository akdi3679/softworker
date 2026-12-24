use rusqlite::Connection;
use std::fs;
use std::path::Path;
fn key_hex(seed: u8) -> String { hex::encode([seed; 32]) }

fn open_keyed(path: &Path, key: &str) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    conn.execute_batch(&format!("PRAGMA key = \"x'{}'\";", key))?;
    conn.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0))?;
    Ok(conn)
}

fn is_plaintext(path: &Path) -> bool {
    let b = fs::read(path).unwrap_or_default();
    b.len() >= 16 && &b[..16] == b"SQLite format 3\0"
}

fn main() {
    let dir = std::env::temp_dir().join("sqlcipher-spike");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let db = dir.join("spike.db");
    let key = key_hex(0x42);

    let conn = Connection::open(&db).unwrap();
    conn.execute_batch(&format!("PRAGMA key = \"x'{}'\";", key)).unwrap();
    let ver: String = conn.query_row("PRAGMA cipher_version", [], |r| r.get(0)).unwrap_or_default();
    assert!(!ver.is_empty(), "bundled-sqlcipher NOT active");
    println!("MEASURE cipher_version: {ver}");
    conn.execute_batch("CREATE TABLE t(x TEXT); INSERT INTO t VALUES ('secret');").unwrap();
    drop(conn);

    let c = open_keyed(&db, &key).expect("correct key must open");
    let v: String = c.query_row("SELECT x FROM t", [], |r| r.get(0)).unwrap();
    assert_eq!(v, "secret");
    println!("PASS correct-key reopen");
    drop(c);

    assert!(open_keyed(&db, &key_hex(0x43)).is_err(), "wrong key must fail");
    println!("PASS wrong-key refused");

    let plain = Connection::open(&db).unwrap();
    assert!(plain.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0)).is_err());
    println!("PASS keyless open refused");
    drop(plain);

    assert!(!is_plaintext(&db), "DB must be ciphertext");
    println!("PASS ciphertext header assertion");

    // ADR-005: record VACUUM INTO behaviour; the ban stands regardless.
    let copy = dir.join("vacuum-copy.db");
    let c = open_keyed(&db, &key).unwrap();
    match c.execute_batch(&format!("VACUUM INTO '{}';", copy.display())) {
        Ok(_) => println!("MEASURE VACUUM INTO succeeded; plaintext={} (ban stands)", is_plaintext(&copy)),
        Err(e) => println!("MEASURE VACUUM INTO errored: {e} (ban stands)"),
    }
    drop(c);

    // The sanctioned backup path (Phase 7 depends on this).
    let backup = dir.join("export-copy.db");
    let c = open_keyed(&db, &key).unwrap();
    c.execute_batch(&format!(
        "ATTACH DATABASE '{}' AS backup KEY \"x'{}'\";
         SELECT sqlcipher_export('backup');
         DETACH DATABASE backup;", backup.display(), key)).unwrap();
    drop(c);
    assert!(!is_plaintext(&backup), "sqlcipher_export must stay ciphertext");
    let b = open_keyed(&backup, &key).unwrap();
    let v: String = b.query_row("SELECT x FROM t", [], |r| r.get(0)).unwrap();
    assert_eq!(v, "secret");
    println!("PASS sqlcipher_export: ciphertext + readable with key");
    println!("SQLCIPHER SPIKE: ALL CHECKS PASSED");
}
