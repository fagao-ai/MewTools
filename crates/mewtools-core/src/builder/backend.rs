use std::path::Path;
use std::process::Command;
use super::{BuildError, Result};

pub struct BackendBuilder;

impl BackendBuilder {
    /// Build a backend plugin using Cargo
    pub fn build(plugin_dir: &Path, release: bool) -> Result<()> {
        // Check if Cargo.toml exists
        let cargo_toml = plugin_dir.join("Cargo.toml");
        if !cargo_toml.exists() {
            return Err(BuildError::MissingConfig("Cargo.toml".to_string()));
        }

        // Execute cargo build
        eprintln!("🔨 Building backend plugin...");
        let mut cmd = Command::new("cargo");
        cmd.arg("build")
            .current_dir(plugin_dir);

        if release {
            cmd.arg("--release");
        }

        let status = cmd.status()?;

        if !status.success() {
            return Err(BuildError::BuildFailed("Cargo build failed".to_string()));
        }

        // Verify target directory was created
        let target_dir = if release {
            plugin_dir.join("target").join("release")
        } else {
            plugin_dir.join("target").join("debug")
        };

        if !target_dir.exists() {
            return Err(BuildError::OutputMissing("target directory not found".to_string()));
        }

        eprintln!("✅ Backend build successful");
        Ok(())
    }

    /// Check if Cargo is available
    pub fn check_dependencies() -> Result<()> {
        let cargo_check = Command::new("cargo")
            .arg("--version")
            .output();

        if cargo_check.is_err() {
            return Err(BuildError::CommandNotFound(
                "cargo - Please install Rust from https://rustup.rs/".to_string()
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
        // This test will pass if Cargo is installed
        let result = BackendBuilder::check_dependencies();
        if result.is_err() {
            eprintln!("Warning: Cargo not found - backend builds will fail");
        }
    }
}
