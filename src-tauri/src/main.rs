mod files;

use files::DataFile;
use std::{fs::File, io, path::PathBuf, sync::Mutex};
use tauri::State;

struct Data {
    dir: PathBuf,
    /// Presente da quando la cartella è nostra.
    lock: Mutex<Option<File>>,
}

impl Data {
    fn problem(&self, doing: &str, error: io::Error) -> String {
        format!("Non riesco a {doing} nella cartella {} ({error}).", self.dir.display())
    }
}

/// Prende la cartella dei dati e ne restituisce il percorso. Si può richiamare: chi la tiene già la tiene ancora.
#[tauri::command]
fn open_data(data: State<Data>) -> Result<String, String> {
    let mut held = data.lock.lock().unwrap();
    if held.is_none() {
        *held = Some(files::lock(&data.dir).map_err(|error| match error.kind() {
            io::ErrorKind::WouldBlock => "LearnPoker è già aperto in un’altra finestra: usa quella e chiudi questa.".into(),
            _ => data.problem("scrivere", error),
        })?);
    }
    Ok(data.dir.display().to_string())
}

#[tauri::command]
fn read_file(data: State<Data>, file: DataFile) -> Result<Option<String>, String> {
    files::read(&data.dir, file).map_err(|error| data.problem("leggere", error))
}

#[tauri::command]
fn write_file(data: State<Data>, file: DataFile, text: &str) -> Result<(), String> {
    files::write(&data.dir, file, text).map_err(|error| data.problem("scrivere", error))
}

#[tauri::command]
fn set_aside(data: State<Data>, file: DataFile) -> Result<String, String> {
    files::set_aside(&data.dir, file).map_err(|error| data.problem("scrivere", error))
}

fn main() {
    tauri::Builder::default()
        .manage(Data { dir: files::data_dir(), lock: Mutex::default() })
        .invoke_handler(tauri::generate_handler![open_data, read_file, write_file, set_aside])
        .run(tauri::generate_context!())
        .expect("LearnPoker non parte");
}
