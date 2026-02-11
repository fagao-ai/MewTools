mod cli;
mod commands;

use clap::Parser;
use cli::{Cli, Commands};

fn main() {
    if let Err(e) = run() {
        eprintln!("Error: {}", e);
        std::process::exit(1);
    }
}

fn run() -> anyhow::Result<()> {
    let cli = Cli::parse();

    match cli.command {
        Commands::Build { path, release, all } => {
            commands::build::execute(&path, release, all)?;
        }
        Commands::Package { path, output, build, release } => {
            commands::package::execute(&path, output, build, release)?;
        }
        Commands::Install { package, plugins_dir } => {
            commands::install::execute(&package, plugins_dir)?;
        }
        Commands::List { plugins_dir, plugin_type, json } => {
            commands::list::execute(plugins_dir, plugin_type, json)?;
        }
        Commands::Validate { path } => {
            commands::validate::execute(&path)?;
        }
    }

    Ok(())
}
