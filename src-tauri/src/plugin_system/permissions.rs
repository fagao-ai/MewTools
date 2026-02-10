use glob::Pattern;
use std::path::{Path, PathBuf};

use crate::plugin_system::manifest::PermissionsConfig;
use crate::plugins::PluginError;

/// Permission validator for checking plugin permissions
pub struct PermissionValidator {
    base_path: PathBuf,
}

impl PermissionValidator {
    pub fn new(base_path: PathBuf) -> Self {
        Self { base_path }
    }

    /// Validate if requested permissions are allowed
    pub fn validate(&self, permissions: &PermissionsConfig) -> Result<(), PluginError> {
        // For now, we allow all requested permissions
        // In production, you would check against a policy or user-granted permissions

        // Validate filesystem patterns are valid
        if let Some(ref fs_perms) = permissions.filesystem {
            for pattern in &fs_perms.read {
                Pattern::new(pattern).map_err(|e| {
                    PluginError::PermissionDenied(format!(
                        "Invalid read pattern '{}': {}",
                        pattern, e
                    ))
                })?;
            }
            for pattern in &fs_perms.write {
                Pattern::new(pattern).map_err(|e| {
                    PluginError::PermissionDenied(format!(
                        "Invalid write pattern '{}': {}",
                        pattern, e
                    ))
                })?;
            }
        }

        // Validate network domains
        if let Some(ref net_perms) = permissions.network {
            for domain in &net_perms.domains {
                if domain.is_empty() {
                    return Err(PluginError::PermissionDenied(
                        "Empty domain not allowed".to_string(),
                    ));
                }
            }
        }

        Ok(())
    }

    /// Check if a plugin can read a specific file
    pub fn can_read_file(
        &self,
        permissions: &PermissionsConfig,
        file_path: &Path,
    ) -> Result<bool, PluginError> {
        let Some(ref fs_perms) = permissions.filesystem else {
            return Ok(false);
        };

        let normalized_path = self.normalize_path(file_path)?;

        for pattern_str in &fs_perms.read {
            let expanded = shellexpand::tilde(pattern_str);
            let pattern = Pattern::new(&expanded).map_err(|e| {
                PluginError::PermissionDenied(format!("Invalid pattern '{}': {}", pattern_str, e))
            })?;

            if pattern.matches_path(&normalized_path) {
                return Ok(true);
            }
        }

        Ok(false)
    }

    /// Check if a plugin can write to a specific file
    pub fn can_write_file(
        &self,
        permissions: &PermissionsConfig,
        file_path: &Path,
    ) -> Result<bool, PluginError> {
        let Some(ref fs_perms) = permissions.filesystem else {
            return Ok(false);
        };

        let normalized_path = self.normalize_path(file_path)?;

        for pattern_str in &fs_perms.write {
            let expanded = shellexpand::tilde(pattern_str);
            let pattern = Pattern::new(&expanded).map_err(|e| {
                PluginError::PermissionDenied(format!("Invalid pattern '{}': {}", pattern_str, e))
            })?;

            if pattern.matches_path(&normalized_path) {
                return Ok(true);
            }
        }

        Ok(false)
    }

    /// Check if a plugin can access a network domain
    pub fn can_access_domain(
        &self,
        permissions: &PermissionsConfig,
        domain: &str,
    ) -> Result<bool, PluginError> {
        let Some(ref net_perms) = permissions.network else {
            return Ok(false);
        };

        // Check for exact match or wildcard
        for allowed_domain in &net_perms.domains {
            if allowed_domain == domain {
                return Ok(true);
            }

            // Support wildcard subdomains (e.g., "*.example.com")
            if allowed_domain.starts_with("*.") {
                let base_domain = &allowed_domain[2..];
                if domain.ends_with(base_domain) || domain == base_domain {
                    return Ok(true);
                }
            }

            // Support wildcard prefix (e.g., "example.*")
            if allowed_domain.ends_with(".*") {
                let prefix = &allowed_domain[..allowed_domain.len() - 2];
                if domain.starts_with(prefix) {
                    return Ok(true);
                }
            }
        }

        Ok(false)
    }

    /// Normalize a path for comparison
    fn normalize_path(&self, path: &Path) -> Result<PathBuf, PluginError> {
        // Expand tilde
        let path_str = path.to_string_lossy();
        let expanded = shellexpand::tilde(&path_str);

        // Convert to absolute path
        let abs_path = if Path::new(expanded.as_ref()).is_absolute() {
            PathBuf::from(expanded.as_ref())
        } else {
            self.base_path.join(expanded.as_ref())
        };

        // Canonicalize if the path exists
        abs_path.canonicalize().or_else(|_| Ok(abs_path))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plugin_system::manifest::{FilesystemPermissions, NetworkPermissions};

    #[test]
    fn test_can_read_file() {
        let validator = PermissionValidator::new(PathBuf::from("/tmp"));
        let permissions = PermissionsConfig {
            filesystem: Some(FilesystemPermissions {
                read: vec!["/tmp/**/*.txt".to_string()],
                write: vec![],
            }),
            network: None,
            process: false,
            clipboard: false,
            shell: false,
        };

        let result = validator.can_read_file(&permissions, Path::new("/tmp/test.txt"));
        assert!(result.is_ok());
        assert!(result.unwrap());
    }

    #[test]
    fn test_can_access_domain_wildcard() {
        let validator = PermissionValidator::new(PathBuf::from("/tmp"));
        let permissions = PermissionsConfig {
            filesystem: None,
            network: Some(NetworkPermissions {
                domains: vec!["*.example.com".to_string()],
            }),
            process: false,
            clipboard: false,
            shell: false,
        };

        let result = validator.can_access_domain(&permissions, "api.example.com");
        assert!(result.is_ok());
        assert!(result.unwrap());

        let result = validator.can_access_domain(&permissions, "other.com");
        assert!(result.is_ok());
        assert!(!result.unwrap());
    }
}
