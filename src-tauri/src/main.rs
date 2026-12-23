mod files;

use files::DataFile;
use std::{fs::File, io, path::PathBuf, sync::Mutex};
use tauri::{
    menu::{AboutMetadata, Menu, MenuBuilder, MenuItem, SubmenuBuilder},
    AppHandle, Manager, State, Wry,
};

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

const QUIT: &str = "esci";

/// Il menu predefinito uscirebbe senza avvisare la pagina, che può avere ancora qualcosa da salvare.
fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let quit = MenuItem::with_id(app, QUIT, "Esci da LearnPoker", true, Some("CmdOrCtrl+Q"))?;
    MenuBuilder::new(app)
        .item(
            &SubmenuBuilder::new(app, "LearnPoker")
                .about_with_text("Informazioni su LearnPoker", Some(AboutMetadata::default()))
                .separator()
                .hide_with_text("Nascondi LearnPoker")
                .hide_others_with_text("Nascondi altre")
                .show_all_with_text("Mostra tutte")
                .separator()
                .item(&quit)
                .build()?,
        )
        .item(
            &SubmenuBuilder::new(app, "Modifica")
                .undo_with_text("Annulla")
                .redo_with_text("Ripeti")
                .separator()
                .cut_with_text("Taglia")
                .copy_with_text("Copia")
                .paste_with_text("Incolla")
                .select_all_with_text("Seleziona tutto")
                .build()?,
        )
        .item(
            &SubmenuBuilder::new(app, "Finestra")
                .minimize_with_text("Contrai")
                .close_window_with_text("Chiudi")
                .build()?,
        )
        .build()
}

fn main() {
    tauri::Builder::default()
        .manage(Data { dir: files::data_dir(), lock: Mutex::default() })
        .menu(menu)
        .on_menu_event(|app, event| {
            if event.id() == QUIT {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![open_data, read_file, write_file, set_aside])
        .run(tauri::generate_context!())
        .expect("LearnPoker non parte");
}
