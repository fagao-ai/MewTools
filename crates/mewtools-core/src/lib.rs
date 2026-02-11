// MewTools Core Library
//
// This crate provides the core plugin system functionality shared between
// the Tauri app and the CLI tool.

pub mod error;
pub mod manifest;
pub mod packager;
pub mod installer;
pub mod permissions;
pub mod loader;
pub mod builder;

// Re-export main types
pub use error::*;
pub use manifest::*;
pub use packager::*;
pub use installer::*;
pub use permissions::*;
pub use loader::*;
pub use builder::*;
