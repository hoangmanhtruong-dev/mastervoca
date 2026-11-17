//! Cầu nối mua hàng Microsoft Store (Windows.Services.Store) cho gói Pro / Gia đình.
//! Chỉ hoạt động khi app được cài từ gói MSIX gắn với Store (hoặc cài thử đã ký đúng Identity); chạy .exe trực tiếp thì Store trả lỗi.

use serde::Serialize;

#[derive(Serialize)]
pub struct StoreOutcome {
  pub ok: bool,
  /// succeeded | already_purchased | not_purchased | network_error | server_error | unknown
  pub status: String,
}

#[derive(Serialize)]
pub struct LicenseInfo {
  /// Store ID của SKU, dạng `9XXXXXXXXXXX/0010`
  pub sku: String,
  pub active: bool,
  /// Hết hạn (giây Unix); None nếu mua một lần
  pub expires: Option<i64>,
}

#[cfg(windows)]
mod imp {
  use super::{LicenseInfo, StoreOutcome};
  use windows::core::{Interface, HSTRING};
  use windows::Services::Store::{StoreContext, StorePurchaseStatus};
  use windows::Win32::Foundation::HWND;
  use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};
  use windows::Win32::UI::Shell::IInitializeWithWindow;

  /// Số tick 100ns từ 1601-01-01 đến 1970-01-01
  const EPOCH_DIFF_SECS: i64 = 11_644_473_600;

  fn context(hwnd: isize) -> Result<StoreContext, String> {
    // Luồng chặn của tokio chưa khởi tạo COM; gọi lặp lại an toàn (trả S_FALSE)
    unsafe {
      let _ = RoInitialize(RO_INIT_MULTITHREADED);
    }
    let ctx = StoreContext::GetDefault().map_err(|e| e.to_string())?;
    let init: IInitializeWithWindow = ctx.cast().map_err(|e| e.to_string())?;
    unsafe {
      init.Initialize(HWND(hwnd as *mut _)).map_err(|e| e.to_string())?;
    }
    Ok(ctx)
  }

  pub fn purchase(hwnd: isize, store_id: &str) -> Result<StoreOutcome, String> {
    let ctx = context(hwnd)?;
    let result = ctx
      .RequestPurchaseAsync(&HSTRING::from(store_id))
      .map_err(|e| e.to_string())?
      .join()
      .map_err(|e| e.to_string())?;
    let status = result.Status().map_err(|e| e.to_string())?;
    let (ok, name) = match status {
      StorePurchaseStatus::Succeeded => (true, "succeeded"),
      StorePurchaseStatus::AlreadyPurchased => (true, "already_purchased"),
      StorePurchaseStatus::NotPurchased => (false, "not_purchased"),
      StorePurchaseStatus::NetworkError => (false, "network_error"),
      StorePurchaseStatus::ServerError => (false, "server_error"),
      _ => (false, "unknown"),
    };
    Ok(StoreOutcome { ok, status: name.to_string() })
  }

  pub fn licenses(hwnd: isize) -> Result<Vec<LicenseInfo>, String> {
    let ctx = context(hwnd)?;
    let app = ctx
      .GetAppLicenseAsync()
      .map_err(|e| e.to_string())?
      .join()
      .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for pair in app.AddOnLicenses().map_err(|e| e.to_string())? {
      let lic = pair.Value().map_err(|e| e.to_string())?;
      let ticks = lic.ExpirationDate().map(|d| d.UniversalTime).unwrap_or(0);
      let secs = ticks / 10_000_000 - EPOCH_DIFF_SECS;
      // Mua một lần: Store trả ngày rất xa (năm 9999) hoặc 0
      let expires = if ticks <= 0 || secs > 253_000_000_000 { None } else { Some(secs) };
      out.push(LicenseInfo {
        sku: lic.SkuStoreId().map_err(|e| e.to_string())?.to_string(),
        active: lic.IsActive().map_err(|e| e.to_string())?,
        expires,
      });
    }
    Ok(out)
  }
}

#[cfg(windows)]
fn hwnd_of(window: &tauri::WebviewWindow) -> Result<isize, String> {
  window.hwnd().map(|h| h.0 as isize).map_err(|e| e.to_string())
}

/// Mua một add-on theo Store ID (ví dụ `9XXXXXXXXXXX`)
#[tauri::command]
pub async fn store_purchase(window: tauri::WebviewWindow, store_id: String) -> Result<StoreOutcome, String> {
  #[cfg(windows)]
  {
    let hwnd = hwnd_of(&window)?;
    return tauri::async_runtime::spawn_blocking(move || imp::purchase(hwnd, &store_id))
      .await
      .map_err(|e| e.to_string())?;
  }
  #[cfg(not(windows))]
  {
    let _ = (window, store_id);
    Err("unsupported".into())
  }
}

/// Liệt kê giấy phép add-on của người dùng (để khôi phục giao dịch và đọc hạn thuê bao)
#[tauri::command]
pub async fn store_licenses(window: tauri::WebviewWindow) -> Result<Vec<LicenseInfo>, String> {
  #[cfg(windows)]
  {
    let hwnd = hwnd_of(&window)?;
    return tauri::async_runtime::spawn_blocking(move || imp::licenses(hwnd))
      .await
      .map_err(|e| e.to_string())?;
  }
  #[cfg(not(windows))]
  {
    let _ = window;
    Err("unsupported".into())
  }
}
