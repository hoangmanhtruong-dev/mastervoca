mod store;

/// Mở trang đánh giá ứng dụng trên Microsoft Store (chỉ gọi sau khi phụ huynh vượt qua cổng toán học)
#[tauri::command]
fn store_request_review() -> Result<(), String> {
  #[cfg(windows)]
  {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new("cmd")
      .args(["/C", "start", "", "ms-windows-store://review/?ProductId=9NNJ9VXMGX2B"])
      .creation_flags(CREATE_NO_WINDOW)
      .spawn()
      .map_err(|e| e.to_string())?;
    Ok(())
  }
  #[cfg(not(windows))]
  {
    Err("unsupported".into())
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_notification::init())
    .invoke_handler(tauri::generate_handler![
      store::store_purchase,
      store::store_licenses,
      store_request_review
    ])
    .plugin(tauri_plugin_clipboard_manager::init())
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      // Phím tắt toàn cục (đăng ký từ giao diện): chỉ có trên máy tính
      #[cfg(desktop)]
      app.handle().plugin(tauri_plugin_global_shortcut::Builder::new().build())?;
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
