mod files;

use files::DataFile;
use std::{fs, fs::File, io, path::PathBuf, sync::Mutex};
use tauri::{
    menu::{AboutMetadata, Menu, MenuBuilder, MenuItem, SubmenuBuilder},
    AppHandle, Manager, State, WebviewWindow, Wry,
};
use tauri_plugin_dialog::DialogExt;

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
            io::ErrorKind::WouldBlock => "Fold School è già aperto in un’altra finestra: usa quella e chiudi questa.".into(),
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

/// Falso se l'utente annulla. È `async` perché la finestra Salva bloccherebbe il thread principale.
#[tauri::command]
async fn export_data(window: WebviewWindow, text: String) -> Result<bool, String> {
    let dialog = window.dialog().file().set_parent(&window).set_file_name("fold-school.json");
    let Some(chosen) = dialog.blocking_save_file() else { return Ok(false) };
    let path = chosen.into_path().map_err(|error| error.to_string())?;
    fs::write(&path, text).map_err(|error| format!("Non riesco a scrivere {} ({error}).", path.display()))?;
    Ok(true)
}

const QUIT: &str = "esci";

/// Il menu predefinito uscirebbe senza avvisare la pagina, che può avere ancora qualcosa da salvare.
fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let quit = MenuItem::with_id(app, QUIT, "Esci da Fold School", true, Some("CmdOrCtrl+Q"))?;
    MenuBuilder::new(app)
        .item(
            &SubmenuBuilder::new(app, "Fold School")
                .about_with_text("Informazioni su Fold School", Some(AboutMetadata::default()))
                .separator()
                .hide_with_text("Nascondi Fold School")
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
        .plugin(tauri_plugin_dialog::init())
        .manage(Data { dir: files::data_dir(), lock: Mutex::default() })
        .menu(menu)
        .on_menu_event(|app, event| {
            if event.id() == QUIT {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![open_data, read_file, write_file, set_aside, export_data])
        .run(tauri::generate_context!())
        .expect("Fold School non parte");
}
