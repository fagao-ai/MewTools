use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::ffi::{CStr, CString, c_char, c_void};
use image::{DynamicImage, ImageFormat, ImageReader};
use std::io::Cursor;

// Plugin context structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginContext {
    pub plugin_id: String,
}

// Plugin error type
#[derive(Debug, Serialize)]
pub struct PluginError {
    message: String,
}

// Convert request structure
#[derive(Debug, Deserialize)]
struct ConvertRequest {
    image_data: String,  // Base64 encoded image data
    format: String,      // Target format: "png", "jpeg", "webp"
    quality: Option<u8>, // JPEG quality (1-100)
}

// Convert response structure
#[derive(Serialize)]
struct ConvertResponse {
    success: bool,
    data: Option<String>,  // Base64 encoded result
    format: String,
    size_bytes: usize,
    error: Option<String>,
}

// Plugin implementation
pub struct ImageConverterPlugin;

impl Default for ImageConverterPlugin {
    fn default() -> Self {
        Self
    }
}

impl ImageConverterPlugin {
    fn execute(
        &self,
        command: &str,
        args: Option<Value>,
        _context: &PluginContext,
    ) -> Result<Value, PluginError> {
        match command {
            "convert" => {
                let request: ConvertRequest = serde_json::from_value(args.unwrap_or(Value::Null))
                    .map_err(|e| PluginError {
                        message: format!("Invalid request: {}", e),
                    })?;

                match self.convert_image(request) {
                    Ok(response) => serde_json::to_value(&response).map_err(|e| PluginError {
                        message: format!("Serialization error: {}", e),
                    }),
                    Err(e) => Ok(serde_json::to_value(&ConvertResponse {
                        success: false,
                        data: None,
                        format: String::new(),
                        size_bytes: 0,
                        error: Some(e.message),
                    }).unwrap()),
                }
            }
            "get_info" => {
                let info = serde_json::json!({
                    "supported_formats": ["png", "jpeg", "webp"],
                    "max_size": "10MB"
                });

                Ok(info)
            }
            _ => Err(PluginError {
                message: format!("Unknown command: {}", command),
            }),
        }
    }

    fn convert_image(&self, request: ConvertRequest) -> Result<ConvertResponse, PluginError> {
        // Decode base64 image data
        let image_bytes = base64::decode(&request.image_data).map_err(|e| PluginError {
            message: format!("Base64 decode error: {}", e),
        })?;

        // Load image
        let img = ImageReader::new(Cursor::new(&image_bytes))
            .with_guessed_format()
            .map_err(|e| PluginError {
                message: format!("Failed to read image: {}", e),
            })?
            .decode()
            .map_err(|e| PluginError {
                message: format!("Failed to decode image: {}", e),
            })?;

        // Convert to target format
        let (format, mut output_bytes) = match request.format.as_str() {
            "png" => {
                let mut output = Vec::new();
                img.write_to(&mut Cursor::new(&mut output), ImageFormat::Png)
                    .map_err(|e| PluginError {
                        message: format!("Failed to encode PNG: {}", e),
                    })?;
                (ImageFormat::Png, output)
            }
            "jpeg" | "jpg" => {
                let mut output = Vec::new();
                // Convert to RGB (JPEG doesn't support alpha)
                let rgb_img = DynamicImage::ImageRgb8(img.to_rgb8());
                rgb_img
                    .write_to(&mut Cursor::new(&mut output), ImageFormat::Jpeg)
                    .map_err(|e| PluginError {
                        message: format!("Failed to encode JPEG: {}", e),
                    })?;
                (ImageFormat::Jpeg, output)
            }
            "webp" => {
                let mut output = Vec::new();
                img.write_to(&mut Cursor::new(&mut output), ImageFormat::WebP)
                    .map_err(|e| PluginError {
                        message: format!("Failed to encode WebP: {}", e),
                    })?;
                (ImageFormat::WebP, output)
            }
            _ => {
                return Err(PluginError {
                    message: format!("Unsupported format: {}", request.format),
                });
            }
        };

        // Encode result to base64
        let encoded = base64::encode(&output_bytes);

        Ok(ConvertResponse {
            success: true,
            data: Some(encoded),
            format: request.format,
            size_bytes: output_bytes.len(),
            error: None,
        })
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
    let plugin = Box::new(ImageConverterPlugin::default());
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

    let plugin = &*(plugin as *const ImageConverterPlugin);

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
        let _ = Box::from_raw(plugin as *mut ImageConverterPlugin);
    }
}

unsafe extern "C" fn plugin_free_string(ptr: *mut c_char) {
    if !ptr.is_null() {
        let _ = CString::from_raw(ptr);
    }
}
