use tauri::Manager;

use state::AppState;

pub mod commands;
pub mod db;
pub mod domain;
pub mod error;
pub mod log;
pub mod repo;
pub mod services;
pub mod state;
#[cfg(test)]
mod test_support;
pub mod updater;

/// 1440 × 900, or 1280 × 800 zoomed to 8/9 when that doesn't fit the monitor's usable area
/// (ADR 0008, ARCHITECTURE §11). Runs before the window is shown.
fn fit_window(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    let Some(monitor) = window.current_monitor()? else {
        return Ok(());
    };
    let mut work = monitor.work_area().size;
    // Debug builds can pretend to be on a smaller screen, to see the fallback:
    // JV_WORK_AREA=1600x860 npm run tauri dev
    if cfg!(debug_assertions)
        && let Some((w, h)) = std::env::var("JV_WORK_AREA").ok().and_then(|v| {
            let (w, h) = v.split_once('x')?;
            Some((w.parse().ok()?, h.parse().ok()?))
        })
    {
        work = tauri::PhysicalSize::new(w, h);
    }
    // Created hidden at 1440 × 900 with no title bar (WIN-1), so its outer size is what that
    // takes on this monitor.
    let outer = window.outer_size()?;
    let fit = domain::window::window_fit((outer.width, outer.height), (work.width, work.height));
    if fit != domain::window::FULL {
        // Zoom first: if the resize then fails, the zoom goes back, so the page is never cut off.
        window.set_zoom(fit.zoom)?;
        if let Err(err) = window.set_size(tauri::LogicalSize::new(fit.width, fit.height)) {
            window.set_zoom(domain::window::FULL.zoom)?;
            return Err(err);
        }
        window.center()?;
    }
    Ok(())
}

/// Gives the window the `theme` setting's look (SET-5). WebView2 passes it on to
/// `prefers-color-scheme`, which `lib/theme.ts` follows (there's no title bar, WIN-1). `System`
/// hands it back to Windows. Best effort: a failure is logged and the window keeps its look.
pub(crate) fn apply_theme(app: &tauri::AppHandle, theme: services::settings::Theme) {
    use services::settings::Theme;
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let native = match theme {
        Theme::System => None,
        Theme::Light => Some(tauri::Theme::Light),
        Theme::Dark => Some(tauri::Theme::Dark),
    };
    if let Err(err) = window.set_theme(native) {
        log::record(
            &app.state::<AppState>().log_path,
            &error::AppError::Io {
                message: format!("window theme: {err}"),
            },
        );
    }
}

/// [`apply_theme`] with the theme stored in `conn`. If it can't be read, the window follows
/// Windows: it's only the look, so it never stops startup or a restore.
pub(crate) fn apply_stored_theme(app: &tauri::AppHandle, conn: &rusqlite::Connection) {
    if let Ok(settings) = services::settings::stored(conn) {
        apply_theme(app, settings.theme);
    }
}

pub fn run() {
    tauri::Builder::default()
        // Only Rust uses it: the frontend gets no updater permissions (ARCHITECTURE §10).
        .plugin(tauri_plugin_updater::Builder::new().build())
        // The frontend may use only its open and save pickers (capabilities/default.json).
        .plugin(tauri_plugin_dialog::init())
        .manage(updater::Pending::default())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let now = chrono::Local::now();
            app.manage(AppState::open(data_dir, &db::migrations(now.to_utc()), now));
            // Before the backup thread takes the connection, so the window never waits for it,
            // and before the page loads, so its first paint has the right theme. If startup
            // failed, the window follows Windows.
            if let Ok(conn) = app.state::<AppState>().conn() {
                apply_stored_theme(app.handle(), &conn);
            }
            // Setup goes on only once the backup thread holds the connection, so every screen
            // waits for today's backup and recurring dates rather than reading the state from
            // before them.
            let handle = app.handle().clone();
            let (locked, holding) = std::sync::mpsc::channel();
            std::thread::spawn(move || {
                handle.state::<AppState>().back_up_and_process(now, || {
                    let _ = locked.send(());
                });
            });
            let _ = holding.recv();
            // The window starts hidden and is shown once startup is done, even if it failed
            // (ARCHITECTURE §6).
            if let Some(window) = app.get_webview_window("main") {
                // Best effort: if it fails, the window stays 1440 × 900 and the log says why.
                if let Err(err) = fit_window(&window) {
                    let log_path = &app.state::<AppState>().log_path;
                    log::record(
                        log_path,
                        &error::AppError::Io {
                            message: format!("window size: {err}"),
                        },
                    );
                }
                window.show()?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::system::get_startup_status,
            commands::system::open_data_folder,
            commands::system::get_app_version,
            commands::updates::check_update,
            commands::updates::install_update,
            commands::period::get_period,
            commands::dashboard::get_dashboard,
            commands::vault::get_vault_status,
            commands::checkin::get_checkin,
            commands::checkin::complete_checkin,
            commands::forecast::get_forecast,
            commands::reports::get_timeseries,
            commands::reports::get_category_breakdown,
            commands::reports::get_comparison,
            commands::backup::backup_now,
            commands::backup::open_backup_folder,
            commands::backup::inspect_backup,
            commands::backup::restore_backup,
            commands::backup::export_csv,
            commands::backup::get_backup_status,
            commands::backup::set_backup_folder,
            commands::backup::set_auto_backup,
            commands::settings::get_settings,
            commands::settings::update_settings,
            commands::accounts::list_accounts,
            commands::accounts::get_account,
            commands::accounts::create_account,
            commands::accounts::update_account,
            commands::accounts::reorder_accounts,
            commands::accounts::archive_account,
            commands::accounts::unarchive_account,
            commands::accounts::delete_account,
            commands::accounts::preview_card_spend,
            commands::categories::list_categories,
            commands::categories::create_category,
            commands::categories::update_category,
            commands::categories::reorder_categories,
            commands::categories::archive_category,
            commands::categories::unarchive_category,
            commands::categories::delete_category,
            commands::categories::merge_categories,
            commands::payment_methods::list_payment_methods,
            commands::payment_methods::create_payment_method,
            commands::payment_methods::update_payment_method,
            commands::payment_methods::reorder_payment_methods,
            commands::payment_methods::archive_payment_method,
            commands::payment_methods::unarchive_payment_method,
            commands::payment_methods::delete_payment_method,
            commands::transactions::list_transactions,
            commands::transactions::get_transaction,
            commands::transactions::create_transaction,
            commands::transactions::update_transaction,
            commands::transactions::delete_transaction,
            commands::transactions::get_transaction_defaults,
            commands::transactions::get_pay_bill_defaults,
            commands::transactions::suggest_payees,
            commands::recurring::list_recurring_rules,
            commands::recurring::create_recurring_rule,
            commands::recurring::update_recurring_rule,
            commands::recurring::pause_recurring_rule,
            commands::recurring::delete_recurring_rule,
            commands::recurring::process_recurring,
            commands::recurring::list_due_occurrences,
            commands::recurring::post_occurrence,
            commands::recurring::skip_occurrence,
            commands::budgets::list_budgets,
            commands::budgets::create_budget,
            commands::budgets::update_budget,
            commands::budgets::delete_budget,
            commands::goals::list_goals,
            commands::goals::create_goal,
            commands::goals::update_goal,
            commands::goals::suggest_goal,
            commands::goals::archive_goal,
            commands::goals::unarchive_goal,
            commands::goals::delete_goal,
            commands::loans::list_loans,
            commands::loans::create_loan,
            commands::loans::update_loan,
            commands::loans::archive_loan,
            commands::loans::unarchive_loan,
            commands::loans::delete_loan,
            commands::loans::mark_loan_payment_paid,
            commands::loans::mark_loan_payment_unpaid,
            commands::loans::preview_loan,
            commands::loans::total_loan_payments,
            commands::payslips::get_payslip_defaults,
            commands::payslips::preview_payslip,
            commands::payslips::record_payslip,
            commands::payslips::get_payslip,
            commands::payslips::update_payslip,
        ])
        .build(tauri::generate_context!())
        .expect("error while building the app")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event
                && let Some(state) = app.try_state::<AppState>()
            {
                state.close();
            }
        });
}
