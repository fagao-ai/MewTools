use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::ffi::{CStr, CString, c_char, c_void};

// Plugin context structure (simplified for this example)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginContext {
    pub plugin_id: String,
}

// Plugin error type
#[derive(Debug, Serialize)]
pub struct PluginError {
    message: String,
}

// System information response
#[derive(Serialize)]
struct SystemInfo {
    os: String,
    arch: String,
    hostname: String,
    version: String,
}

// Plugin implementation
pub struct SystemInfoPlugin;

impl Default for SystemInfoPlugin {
    fn default() -> Self {
        Self
    }
}

impl SystemInfoPlugin {
    fn execute(
        &self,
        command: &str,
        _args: Option<Value>,
        _context: &PluginContext,
    ) -> Result<Value, PluginError> {
        match command {
            "get_info" => {
                let info = SystemInfo {
                    os: std::env::consts::OS.to_string(),
                    arch: std::env::consts::ARCH.to_string(),
                    hostname: hostname::get()
                        .ok()
                        .and_then(|h| h.into_string().ok())
                        .unwrap_or_else(|| "unknown".to_string()),
                    version: std::env::consts::FAMILY.to_string(),
                };

                serde_json::to_value(&info)
                    .map_err(|e| PluginError {
                        message: format!("Serialization error: {}", e),
                    })
            }
            _ => Err(PluginError {
                message: format!("Unknown command: {}", command),
            }),
        }
    }
}

// VTable implementation
#[repr(C)]
pub struct PluginVTable {
    pub init: unsafe extern "C" fn() -> *mut c_void,
    pub execute: unsafe extern "C" fn(
        plugin: *mut c_void,
        command: *const c_char,
        args_json: *const c_char,
        context_json: *const c_char,
    ) -> *mut c_char,
    pub shutdown: unsafe extern "C" fn(plugin: *mut c_void),
    pub free_string: unsafe extern "C" fn(ptr: *mut c_char),
}

#[no_mangle]
pub static mew_plugin_vtable: PluginVTable = PluginVTable {
    init: plugin_init,
    execute: plugin_execute,
    shutdown: plugin_shutdown,
    free_string: plugin_free_string,
};

unsafe extern "C" fn plugin_init() -> *mut c_void {
    let plugin = Box::new(SystemInfoPlugin::default());
    Box::into_raw(plugin) as *mut c_void
}

unsafe extern "C" fn plugin_execute(
    plugin: *mut c_void,
    command: *const c_char,
    args_json: *const c_char,
    context_json: *const c_char,
) -> *mut c_char {
    if plugin.is_null() {
        return std::ptr::null_mut();
    }

    let plugin = &*(plugin as *const SystemInfoPlugin);

    let command_str = if !command.is_null() {
        match CStr::from_ptr(command).to_str() {
            Ok(s) => s,
            Err(_) => return std::ptr::null_mut(),
        }
    } else {
        return std::ptr::null_mut();
    };

    let args = if !args_json.is_null() {
        match CStr::from_ptr(args_json).to_str() {
            Ok(s) => serde_json::from_str(s).ok(),
            Err(_) => None,
        }
    } else {
        None
    };

    let context_str = if !context_json.is_null() {
        match CStr::from_ptr(context_json).to_str() {
            Ok(s) => s,
            Err(_) => return std::ptr::null_mut(),
        }
    } else {
        return std::ptr::null_mut();
    };

    let context: PluginContext = match serde_json::from_str(context_str) {
        Ok(ctx) => ctx,
        Err(_) => return std::ptr::null_mut(),
    };

    match plugin.execute(command_str, args, &context) {
        Ok(result) => {
            let json = serde_json::to_string(&result).unwrap_or_default();
            match CString::new(json) {
                Ok(c_str) => c_str.into_raw(),
                Err(_) => std::ptr::null_mut(),
            }
        }
        Err(_) => std::ptr::null_mut(),
    }
}

unsafe extern "C" fn plugin_shutdown(plugin: *mut c_void) {
    if !plugin.is_null() {
        let _ = Box::from_raw(plugin as *mut SystemInfoPlugin);
    }
}

unsafe extern "C" fn plugin_free_string(ptr: *mut c_char) {
    if !ptr.is_null() {
        let _ = CString::from_raw(ptr);
    }
}
