// Application Launcher
// Cross-platform application launching implementation using the `open` crate

use super::Application;

/// Application launcher service
pub struct AppLauncher;

impl AppLauncher {
    /// Launch an application
    pub fn launch(app: &Application, args: Option<Vec<String>>) -> Result<(), String> {
        let path = &app.executable_path;

        eprintln!("[AppLauncher] Launching: {}", path.display());
        eprintln!("[AppLauncher] Args: {:?}", args);

        if !path.exists() {
            return Err(format!("Application not found: {}", path.display()));
        }

        #[cfg(target_os = "macos")]
        {
            return Self::launch_macos(path, args);
        }

        #[cfg(not(target_os = "macos"))]
        {
            let path_str = path.to_string_lossy();
            let cmd = if let Some(ref a) = args {
                format!("{} {}", path_str, a.join(" "))
            } else {
                path_str.to_string()
            };
            open::that(&cmd).map_err(|e| format!("Failed to launch application: {}", e))
        }
    }

    #[cfg(target_os = "macos")]
    fn launch_macos(path: &std::path::Path, args: Option<Vec<String>>) -> Result<(), String> {
        let path_str = path.to_string_lossy();

        // open::that() on macOS runs `/usr/bin/open <path>`.
        // Passing the binary inside the bundle causes macOS to open it in Terminal.
        // Passing the .app bundle path opens it as a GUI app.
        let bundle_path = if let Some(idx) = path_str.find(".app/") {
            path_str[..idx + 4].to_string()
        } else {
            path_str.to_string()
        };

        eprintln!("[AppLauncher] macOS bundle: {}", bundle_path);

        let has_args = args.as_ref().map_or(false, |a| !a.is_empty());
        if has_args {
            // open::commands() gives us the underlying Command so we can append --args
            let mut cmd = open::commands(&bundle_path).remove(0);
            cmd.arg("--args").args(args.unwrap());
            cmd.spawn()
                .map(|_| ())
                .map_err(|e| format!("Failed to launch application: {}", e))
        } else {
            open::that(&bundle_path)
                .map_err(|e| format!("Failed to launch application: {}", e))
        }
    }
}


