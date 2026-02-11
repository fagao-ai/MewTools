use std::path::Path;
use super::{FrontendBuilder, BackendBuilder, Result};

pub struct HybridBuilder;

impl HybridBuilder {
    /// Build a hybrid plugin (frontend + backend)
    pub fn build(plugin_dir: &Path, release: bool) -> Result<()> {
        eprintln!("🔨 Building hybrid plugin...");

        // Build frontend first
        eprintln!("\n📦 Step 1/2: Building frontend...");
        FrontendBuilder::build(plugin_dir, release)?;

        // Then build backend
        eprintln!("\n🔧 Step 2/2: Building backend...");
        BackendBuilder::build(plugin_dir, release)?;

        eprintln!("\n✅ Hybrid build successful");
        Ok(())
    }

    /// Check if all dependencies are available
    pub fn check_dependencies() -> Result<()> {
        FrontendBuilder::check_dependencies()?;
        BackendBuilder::check_dependencies()?;
        Ok(())
    }
}
