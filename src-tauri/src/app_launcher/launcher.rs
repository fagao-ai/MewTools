// Application Launcher
// Cross-platform application launching implementation using the `open` crate

use super::Application;
use open::that;

/// Application launcher service
pub struct AppLauncher;

impl AppLauncher {
    /// Launch an application
    pub fn launch(app: &Application, args: Option<Vec<String>>) -> Result<(), String> {
        let path = &app.executable_path;

        eprintln!("[AppLauncher] Launching: {}", path.display());
        eprintln!("[AppLauncher] App name: {}", app.name);
        eprintln!("[AppLauncher] Args: {:?}", args);

        // Check if the path exists
        if !path.exists() {
            return Err(format!("Application not found: {}", path.display()));
        }

        // Build the command to execute
        // If there are arguments, we need to include them
        let cmd = if let Some(args) = args {
            let path_str = path.to_string_lossy().to_string();
            format!("{} {}", path_str, args.join(" "))
        } else {
            path.to_string_lossy().to_string()
        };

        match that(&cmd) {
            Ok(_) => {
                eprintln!("[AppLauncher] Successfully launched application");
                Ok(())
            },
            Err(e) => {
                eprintln!("[AppLauncher] Launch error: {:?}", e);
                Err(format!("Failed to launch application: {}", e))
            },
        }
    }
}
