mod frontend;
mod backend;
mod hybrid;

pub use frontend::FrontendBuilder;
pub use backend::BackendBuilder;
pub use hybrid::HybridBuilder;

use thiserror::Error;

#[derive(Error, Debug)]
pub enum BuildError {
    #[error("Missing config file: {0}")]
    MissingConfig(String),

    #[error("Build failed: {0}")]
    BuildFailed(String),

    #[error("Command not found: {0}")]
    CommandNotFound(String),

    #[error("Dependency installation failed")]
    DependencyInstallFailed,

    #[error("Output missing: {0}")]
    OutputMissing(String),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
}

pub type Result<T> = std::result::Result<T, BuildError>;
