use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(name = "mewtools")]
#[command(about = "MewTools plugin development CLI", long_about = None)]
#[command(version)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Commands,
}

#[derive(Subcommand)]
pub enum Commands {
    /// Build a plugin
    Build {
        /// Plugin directory
        path: String,

        /// Release build
        #[arg(short, long)]
        release: bool,

        /// Build all plugins in directory
        #[arg(long)]
        all: bool,
    },

    /// Package a plugin into .mewplugin
    Package {
        /// Plugin directory
        path: String,

        /// Output file path
        #[arg(short, long)]
        output: Option<String>,

        /// Build before packaging
        #[arg(short, long)]
        build: bool,

        /// Release build (used with --build)
        #[arg(short, long)]
        release: bool,
    },

    /// Install a .mewplugin package
    Install {
        /// Package path
        package: String,

        /// Installation directory
        #[arg(long, default_value = "./plugins")]
        plugins_dir: String,
    },

    /// List installed plugins
    List {
        /// Plugin directory
        #[arg(long, default_value = "./plugins")]
        plugins_dir: String,

        /// Filter by type
        #[arg(long)]
        plugin_type: Option<String>,

        /// JSON output
        #[arg(long)]
        json: bool,
    },

    /// Validate plugin structure
    Validate {
        /// Plugin directory
        path: String,
    },
}
