//! I due file dell'utente: lettura, scrittura atomica, file messi da parte.
use std::{
    fs::{self, File, OpenOptions},
    io::{self, Write},
    os::unix::fs::OpenOptionsExt,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

/// Gli unici file che la pagina può nominare: nessun altro percorso arriva fin qui.
#[derive(Clone, Copy, Debug, PartialEq, serde::Deserialize)]
pub enum DataFile {
    #[serde(rename = "progressi.json")]
    Progress,
    #[serde(rename = "mani.json")]
    Hands,
}

impl DataFile {
    fn name(self) -> &'static str {
        match self {
            DataFile::Progress => "progressi.json",
            DataFile::Hands => "mani.json",
        }
    }
}

/// La cartella di sempre, o quella in `FOLDSCHOOL_DATI`.
pub fn data_dir() -> PathBuf {
    match std::env::var_os("FOLDSCHOOL_DATI") {
        Some(dir) => dir.into(),
        None => Path::new(&std::env::var_os("HOME").expect("HOME manca")).join("Library/Application Support/Fold School"),
    }
}

pub fn read(dir: &Path, file: DataFile) -> io::Result<Option<String>> {
    match fs::read(dir.join(file.name())) {
        // Un file rovinato deve arrivare fino al controllo, che lo mette da parte.
        Ok(bytes) => Ok(Some(String::from_utf8_lossy(&bytes).into_owned())),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

/// Scrive accanto e poi rinomina: un'interruzione non lascia mai un file a metà.
pub fn write(dir: &Path, file: DataFile, text: &str) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let temporary = dir.join(format!("{}.tmp", file.name()));
    let mut out = OpenOptions::new().write(true).create(true).truncate(true).mode(0o600).open(&temporary)?;
    out.write_all(text.as_bytes())?;
    out.sync_all()?;
    fs::rename(temporary, dir.join(file.name()))
}

pub fn set_aside(dir: &Path, file: DataFile) -> io::Result<String> {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |time| time.as_millis());
    let name = format!("{}.illeggibile-{now}", file.name());
    fs::rename(dir.join(file.name()), dir.join(&name))?;
    Ok(name)
}

/// Tiene la cartella finché il file restituito resta aperto. `WouldBlock` se la tiene già un'altra copia:
/// ognuna riscriverebbe i progressi dell'altra.
pub fn lock(dir: &Path) -> io::Result<File> {
    fs::create_dir_all(dir)?;
    let file = OpenOptions::new().write(true).create(true).truncate(false).mode(0o600).open(dir.join(".aperto"))?;
    file.try_lock()?;
    Ok(file)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde::{de::value::Error, de::IntoDeserializer, Deserialize};
    use std::os::unix::fs::PermissionsExt;
    use std::sync::atomic::{AtomicU32, Ordering};

    fn temp() -> PathBuf {
        static N: AtomicU32 = AtomicU32::new(0);
        let n = N.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("fold-school-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    fn names(dir: &Path) -> Vec<String> {
        let mut all: Vec<_> = fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        all.sort();
        all
    }

    #[test]
    fn un_file_che_non_esiste_non_e_un_errore() {
        assert_eq!(read(&temp(), DataFile::Hands).unwrap(), None);
    }

    #[test]
    fn scrive_e_rilegge_creando_la_cartella() {
        let dir = temp().join("nuova").join("cartella");
        write(&dir, DataFile::Progress, "{\"nome\":\"però ♠\"}").unwrap();
        write(&dir, DataFile::Progress, "{}").unwrap();
        assert_eq!(read(&dir, DataFile::Progress).unwrap().unwrap(), "{}");
        assert_eq!(names(&dir), ["progressi.json"], "nessun file temporaneo resta in giro");
        let mode = fs::metadata(dir.join("progressi.json")).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
    }

    #[test]
    fn se_la_scrittura_non_riesce_resta_il_file_di_prima() {
        let dir = temp();
        write(&dir, DataFile::Hands, "[1]").unwrap();
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o500)).unwrap();
        let result = write(&dir, DataFile::Hands, "[1,2]");
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o700)).unwrap();
        assert!(result.is_err());
        assert_eq!(read(&dir, DataFile::Hands).unwrap().unwrap(), "[1]");
    }

    #[test]
    fn un_file_temporaneo_rimasto_da_un_blocco_non_disturba() {
        let dir = temp();
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("mani.json.tmp"), "[1,2,3,4,5,6,7,8,9").unwrap();
        write(&dir, DataFile::Hands, "[1]").unwrap();
        assert_eq!(read(&dir, DataFile::Hands).unwrap().unwrap(), "[1]");
    }

    #[test]
    fn mette_da_parte_senza_perdere_il_contenuto() {
        let dir = temp();
        write(&dir, DataFile::Progress, "rotto").unwrap();
        let name = set_aside(&dir, DataFile::Progress).unwrap();
        assert!(name.starts_with("progressi.json.illeggibile-"), "{name}");
        assert_eq!(names(&dir), [name.clone()]);
        assert_eq!(fs::read_to_string(dir.join(name)).unwrap(), "rotto");
    }

    #[test]
    fn legge_anche_byte_che_non_sono_testo_cosi_il_file_si_mette_da_parte() {
        let dir = temp();
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("mani.json"), [b'[', 0xff, 0xfe]).unwrap();
        assert!(read(&dir, DataFile::Hands).unwrap().unwrap().starts_with('['));
    }

    #[test]
    fn una_seconda_copia_non_ottiene_la_cartella() {
        let dir = temp();
        let first = lock(&dir).unwrap();
        assert_eq!(lock(&dir).unwrap_err().kind(), io::ErrorKind::WouldBlock);
        drop(first);
        lock(&dir).unwrap();
    }

    #[test]
    fn accetta_solo_i_due_nomi_previsti() {
        let parse = |name: &'static str| DataFile::deserialize(IntoDeserializer::<Error>::into_deserializer(name));
        assert_eq!(parse("progressi.json").unwrap(), DataFile::Progress);
        assert_eq!(parse("mani.json").unwrap(), DataFile::Hands);
        for name in ["../mani.json", "/etc/passwd", "altro.json", ""] {
            assert!(parse(name).is_err(), "{name}");
        }
    }
}
