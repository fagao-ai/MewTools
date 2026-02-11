use std::path::Path;
use std::process::Command;
use super::{BuildError, Result};

pub struct FrontendBuilder;

impl FrontendBuilder {
    /// Build a frontend plugin using Vite
    pub fn build(plugin_dir: &Path, release: bool) -> Result<()> {
        // Check if vite.config.plugin.ts exists
        let vite_config = plugin_dir.join("vite.config.plugin.ts");
        if !vite_config.exists() {
            return Err(BuildError::MissingConfig("vite.config.plugin.ts".to_string()));
        }

        // Check if package.json exists
        let package_json = plugin_dir.join("package.json");
        if !package_json.exists() {
            return Err(BuildError::MissingConfig("package.json".to_string()));
        }

        // Check if node_modules exists, if not install dependencies
        if !plugin_dir.join("node_modules").exists() {
            eprintln!("📦 Installing dependencies...");
            Self::npm_install(plugin_dir)?;
        }

        // Determine which package manager to use
        let use_pnpm = plugin_dir.parent()
            .and_then(|p| p.parent())
            .and_then(|p| p.parent())
            .map(|root| root.join("pnpm-lock.yaml").exists())
            .unwrap_or(false);

        let package_manager = if use_pnpm { "pnpm" } else { "npm" };

        // Execute build command
        eprintln!("🔨 Building frontend plugin...");
        let mut cmd = Command::new(package_manager);
        cmd.arg("run")
            .arg("build")
            .current_dir(plugin_dir);

        if release {
            cmd.env("NODE_ENV", "production");
        }

        let status = cmd.status()?;

        if !status.success() {
            return Err(BuildError::BuildFailed("Vite build failed".to_string()));
        }

        // Verify dist directory was created
        let dist_dir = plugin_dir.join("dist");
        if !dist_dir.exists() {
            return Err(BuildError::OutputMissing("dist directory not found".to_string()));
        }

        eprintln!("✅ Frontend build successful");
        Ok(())
    }

    /// Install npm dependencies
    fn npm_install(plugin_dir: &Path) -> Result<()> {
        // Determine which package manager to use
        let use_pnpm = plugin_dir.parent()
            .and_then(|p| p.parent())
            .and_then(|p| p.parent())
            .map(|root| root.join("pnpm-lock.yaml").exists())
            .unwrap_or(false);

        let package_manager = if use_pnpm { "pnpm" } else { "npm" };

        let status = Command::new(package_manager)
            .arg("install")
            .current_dir(plugin_dir)
            .status()?;

        if !status.success() {
            return Err(BuildError::DependencyInstallFailed);
        }

        Ok(())
    }

    /// Check if Node.js and npm/pnpm are available
    pub fn check_dependencies() -> Result<()> {
        // Check Node.js
        let node_check = Command::new("node")
            .arg("--version")
            .output();

        if node_check.is_err() {
            return Err(BuildError::CommandNotFound(
                "node - Please install Node.js from https://nodejs.org/".to_string()
            ));
        }

        // Check npm (pnpm is optional)
        let npm_check = Command::new("npm")
            .arg("--version")
            .output();

        if npm_check.is_err() {
            return Err(BuildError::CommandNotFound(
                "npm - Please install Node.js from https://nodejs.org/".to_string()
            ));
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_check_dependencies() {
        // This test will pass if Node.js and npm are installed
        let result = FrontendBuilder::check_dependencies();
        if result.is_err() {
            eprintln!("Warning: Node.js/npm not found - frontend builds will fail");
        }
    }
}
