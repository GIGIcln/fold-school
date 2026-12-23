mod files;

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("LearnPoker non parte");
}
