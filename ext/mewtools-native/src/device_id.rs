//! Stable, opaque machine identifier exposed through `getNativeId()`.

use std::sync::OnceLock;

fn fnv64(bytes: &[u8], seed: u64) -> u64 {
    let mut hash = seed;
    for byte in bytes {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

fn hash_device_id(source: &str) -> String {
    let first = fnv64(source.as_bytes(), 0xcbf2_9ce4_8422_2325);
    let second = fnv64(source.as_bytes(), 0x8422_2325_cbf2_9ce4);
    format!("{first:016x}{second:016x}")
}

fn machine_source() -> String {
    #[cfg(target_os = "macos")]
    {
        if let Ok(output) = std::process::Command::new("/usr/sbin/ioreg")
            .args(["-rd1", "-c", "IOPlatformExpertDevice"])
            .output()
            && output.status.success()
        {
            let text = String::from_utf8_lossy(&output.stdout);
            if let Some(index) = text.find("IOPlatformUUID") {
                let rest = &text[index..];
                if let Some(eq) = rest.find('=') {
                    let value = rest[eq + 1..].trim().trim_matches('"');
                    if !value.is_empty() {
                        return value.to_string();
                    }
                }
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Some(text) = crate::powershell::run(
            "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography').MachineGuid",
        ) && !text.is_empty()
        {
            return text;
        }
    }
    #[cfg(target_os = "linux")]
    {
        for path in ["/etc/machine-id", "/var/lib/dbus/machine-id"] {
            if let Ok(value) = std::fs::read_to_string(path) {
                let value = value.trim();
                if !value.is_empty() {
                    return value.to_string();
                }
            }
        }
    }
    let hostname = std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .or_else(|_| std::env::var("USER"))
        .or_else(|_| std::env::var("USERNAME"))
        .unwrap_or_else(|_| "mewtools".to_string());
    format!("{hostname}:{}", std::env::consts::OS)
}

/// Returns a stable 32-character hexadecimal device identifier.
pub fn native_id() -> String {
    static ID: OnceLock<String> = OnceLock::new();
    ID.get_or_init(|| hash_device_id(&machine_source())).clone()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_to_stable_32_hex_characters() {
        let id = hash_device_id("demo-machine");
        assert_eq!(id.len(), 32);
        assert!(id.chars().all(|character| character.is_ascii_hexdigit()));
        assert_eq!(id, hash_device_id("demo-machine"));
        assert_ne!(id, hash_device_id("other-machine"));
        assert_eq!(native_id().len(), 32);
    }
}
