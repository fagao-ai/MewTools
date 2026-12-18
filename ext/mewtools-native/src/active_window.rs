//! Active-window inspection for `window` keyword commands and browser URLs.

#[derive(Debug, Clone, Default, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ActiveWindowInfo {
    pub app: String,
    pub title: String,
    pub bundle_id: String,
    pub class_name: String,
    pub pid: i64,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub is_fullscreen: bool,
}

pub fn active_window() -> ActiveWindowInfo {
    platform::active_window()
}

pub fn read_current_browser_url() -> String {
    platform::read_current_browser_url()
}

#[cfg(target_os = "macos")]
mod platform {
    use super::ActiveWindowInfo;
    use std::ffi::{CStr, CString, c_char, c_void};
    use std::io::Read;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGWindowListCopyWindowInfo(option: u32, relative_to_window: u32) -> *const c_void;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFArrayGetCount(array: *const c_void) -> isize;
        fn CFArrayGetValueAtIndex(array: *const c_void, index: isize) -> *const c_void;
        fn CFDictionaryGetValueIfPresent(
            dictionary: *const c_void,
            key: *const c_void,
            value: *mut *const c_void,
        ) -> u8;
        fn CFNumberGetValue(number: *const c_void, kind: isize, value: *mut c_void) -> u8;
        fn CFStringGetCString(
            string: *const c_void,
            buffer: *mut c_char,
            size: isize,
            encoding: u32,
        ) -> u8;
        fn CFStringCreateWithCString(
            allocator: *const c_void,
            string: *const c_char,
            encoding: u32,
        ) -> *const c_void;
        fn CFRelease(value: *const c_void);
    }

    const UTF8: u32 = 0x0800_0100;
    const NUMBER_DOUBLE: isize = 13;
    const WINDOW_LIST_OPTION: u32 = 1 | 16;

    struct WindowRow {
        pid: i64,
        owner: String,
        title: String,
        x: f64,
        y: f64,
        width: f64,
        height: f64,
    }

    unsafe fn with_keys<T>(keys: &[&str], action: impl FnOnce(&[*const c_void]) -> T) -> T {
        let mut created = Vec::with_capacity(keys.len());
        for key in keys {
            let Ok(c_key) = CString::new(*key) else {
                continue;
            };
            created.push(unsafe {
                CFStringCreateWithCString(std::ptr::null(), c_key.as_ptr(), UTF8)
            });
        }
        let result = action(&created);
        for key in created {
            if !key.is_null() {
                unsafe {
                    CFRelease(key);
                }
            }
        }
        result
    }

    unsafe fn dict_number(dictionary: *const c_void, key: *const c_void) -> Option<f64> {
        let mut value: *const c_void = std::ptr::null();
        if unsafe { CFDictionaryGetValueIfPresent(dictionary, key, &mut value) } == 0
            || value.is_null()
        {
            return None;
        }
        let mut number = 0.0f64;
        if unsafe { CFNumberGetValue(value, NUMBER_DOUBLE, &mut number as *mut f64 as *mut c_void) }
            == 0
        {
            return None;
        }
        Some(number)
    }

    unsafe fn dict_string(dictionary: *const c_void, key: *const c_void) -> Option<String> {
        let mut value: *const c_void = std::ptr::null();
        if unsafe { CFDictionaryGetValueIfPresent(dictionary, key, &mut value) } == 0
            || value.is_null()
        {
            return None;
        }
        let mut buffer = [0i8; 1024];
        if unsafe { CFStringGetCString(value, buffer.as_mut_ptr(), buffer.len() as isize, UTF8) }
            == 0
        {
            return None;
        }
        Some(
            unsafe { CStr::from_ptr(buffer.as_ptr()) }
                .to_string_lossy()
                .into_owned(),
        )
    }

    fn window_rows() -> Vec<WindowRow> {
        let mut rows = Vec::new();
        unsafe {
            let array = CGWindowListCopyWindowInfo(WINDOW_LIST_OPTION, 0);
            if array.is_null() {
                return rows;
            }
            let count = CFArrayGetCount(array);
            with_keys(
                &[
                    "kCGWindowLayer",
                    "kCGWindowOwnerPID",
                    "kCGWindowOwnerName",
                    "kCGWindowName",
                    "kCGWindowBounds",
                ],
                |keys| {
                    for index in 0..count {
                        let dictionary = CFArrayGetValueAtIndex(array, index);
                        if dictionary.is_null() {
                            continue;
                        }
                        let layer = dict_number(dictionary, keys[0]).unwrap_or(-1.0);
                        if layer.round() as i64 != 0 {
                            continue;
                        }
                        let pid = dict_number(dictionary, keys[1]).unwrap_or(0.0).round() as i64;
                        let owner = dict_string(dictionary, keys[2]).unwrap_or_default();
                        let title = dict_string(dictionary, keys[3]).unwrap_or_default();
                        let mut bounds: *const c_void = std::ptr::null();
                        let mut x = 0.0;
                        let mut y = 0.0;
                        let mut width = 0.0;
                        let mut height = 0.0;
                        if CFDictionaryGetValueIfPresent(dictionary, keys[4], &mut bounds) != 0
                            && !bounds.is_null()
                        {
                            with_keys(&["X", "Y", "Width", "Height"], |bound_keys| {
                                x = dict_number(bounds, bound_keys[0]).unwrap_or(0.0);
                                y = dict_number(bounds, bound_keys[1]).unwrap_or(0.0);
                                width = dict_number(bounds, bound_keys[2]).unwrap_or(0.0);
                                height = dict_number(bounds, bound_keys[3]).unwrap_or(0.0);
                            });
                        }
                        rows.push(WindowRow {
                            pid,
                            owner,
                            title,
                            x,
                            y,
                            width,
                            height,
                        });
                    }
                },
            );
            CFRelease(array);
        }
        rows
    }

    fn parse_name(text: &str) -> String {
        if let Some(start) = text.find('"')
            && let Some(end) = text[start + 1..].find('"')
        {
            return text[start + 1..start + 1 + end].to_string();
        }
        text.lines()
            .next()
            .unwrap_or("")
            .split(" ASN:")
            .next()
            .unwrap_or("")
            .trim()
            .to_string()
    }

    fn parse_bundle_id(text: &str) -> String {
        if let Some(index) = text.find("bundleID=\"") {
            let rest = &text[index + 10..];
            if let Some(end) = rest.find('"') {
                return rest[..end].to_string();
            }
        }
        String::new()
    }

    fn parse_pid(text: &str) -> i64 {
        for line in text.lines() {
            let line = line.trim();
            let rest = line
                .strip_prefix("pid =")
                .or_else(|| line.strip_prefix("pid="));
            if let Some(rest) = rest {
                let digits: String = rest
                    .trim_start()
                    .chars()
                    .take_while(|character| character.is_ascii_digit())
                    .collect();
                if let Ok(pid) = digits.parse::<i64>() {
                    return pid;
                }
            }
        }
        0
    }

    fn app_info_from_asn(asn: &str) -> Option<(String, String, i64)> {
        let output = Command::new("/usr/bin/lsappinfo")
            .args(["info", "-only", "name,bundleid,pid", asn])
            .output()
            .ok()?;
        if !output.status.success() {
            return None;
        }
        let text = String::from_utf8_lossy(&output.stdout);
        let name = parse_name(&text);
        let bundle_id = parse_bundle_id(&text);
        let pid = parse_pid(&text);
        if name.is_empty() && bundle_id.is_empty() && pid == 0 {
            return None;
        }
        Some((name, bundle_id, pid))
    }

    fn front_app_info() -> Option<(String, String, i64)> {
        let output = Command::new("/usr/bin/lsappinfo")
            .arg("front")
            .output()
            .ok()?;
        if !output.status.success() {
            return None;
        }
        let asn = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if asn.is_empty() {
            return None;
        }
        app_info_from_asn(&asn)
    }

    fn app_info_by_pid(pid: i64) -> Option<(String, String)> {
        let output = Command::new("/usr/bin/lsappinfo")
            .args(["find", &format!("pid={pid}")])
            .output()
            .ok()?;
        if !output.status.success() {
            return None;
        }
        let asn = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if asn.is_empty() {
            return None;
        }
        app_info_from_asn(&asn).map(|(name, bundle_id, _)| (name, bundle_id))
    }

    fn area(row: &WindowRow) -> f64 {
        row.width * row.height
    }

    pub fn active_window() -> ActiveWindowInfo {
        let own_pid = i64::from(std::process::id());
        let rows = window_rows();
        let front = front_app_info();
        let mut info = ActiveWindowInfo::default();
        let chosen: Option<&WindowRow>;

        if let Some((front_name, front_bundle, front_pid)) = front {
            if front_pid > 0 && front_pid != own_pid {
                info.app = front_name;
                info.bundle_id = front_bundle;
                info.pid = front_pid;
                chosen = rows
                    .iter()
                    .filter(|row| row.pid == front_pid && area(row) > 10_000.0)
                    .max_by(|left, right| area(left).total_cmp(&area(right)));
            } else {
                chosen = rows
                    .iter()
                    .find(|row| row.pid != own_pid && area(row) > 10_000.0);
            }
        } else {
            chosen = rows
                .iter()
                .find(|row| row.pid != own_pid && area(row) > 10_000.0);
        }

        if let Some(row) = chosen {
            if info.pid == 0 {
                info.pid = row.pid;
                info.app = row.owner.clone();
                if let Some((name, bundle_id)) = app_info_by_pid(row.pid) {
                    if !name.is_empty() {
                        info.app = name;
                    }
                    info.bundle_id = bundle_id;
                }
            }
            if info.app.is_empty() {
                info.app = row.owner.clone();
            }
            info.title = row.title.clone();
            info.x = row.x;
            info.y = row.y;
            info.width = row.width;
            info.height = row.height;
        }
        info
    }

    fn run_with_timeout(program: &str, args: &[&str], timeout_ms: u64) -> Option<String> {
        let mut child = Command::new(program)
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .ok()?;
        let started = Instant::now();
        loop {
            match child.try_wait() {
                Ok(Some(status)) => {
                    if !status.success() {
                        return None;
                    }
                    let mut output = String::new();
                    if let Some(mut stdout) = child.stdout.take()
                        && stdout.read_to_string(&mut output).is_ok()
                    {
                        return Some(output.trim().to_string());
                    }
                    return None;
                }
                Ok(None) => {
                    if started.elapsed() >= Duration::from_millis(timeout_ms) {
                        let _ = child.kill();
                        let _ = child.wait();
                        return None;
                    }
                    std::thread::sleep(Duration::from_millis(20));
                }
                Err(_) => return None,
            }
        }
    }

    pub fn read_current_browser_url() -> String {
        let info = active_window();
        let script = match info.bundle_id.as_str() {
            "com.apple.Safari" => "tell application \"Safari\" to return URL of front document",
            "com.google.Chrome" | "com.google.Chrome.canary" => {
                "tell application \"Google Chrome\" to return URL of active tab of front window"
            }
            "com.microsoft.edgemac" | "com.microsoft.Edge" => {
                "tell application \"Microsoft Edge\" to return URL of active tab of front window"
            }
            "com.brave.Browser" => {
                "tell application \"Brave Browser\" to return URL of active tab of front window"
            }
            "com.operasoftware.Opera" => {
                "tell application \"Opera\" to return URL of active tab of front window"
            }
            "com.vivaldi.Vivaldi" => {
                "tell application \"Vivaldi\" to return URL of active tab of front window"
            }
            "company.thebrowser.Browser" => {
                "tell application \"Arc\" to return URL of active tab of front window"
            }
            _ => return String::new(),
        };
        run_with_timeout("/usr/bin/osascript", &["-e", script], 1500)
            .filter(|url| {
                url.starts_with("http://")
                    || url.starts_with("https://")
                    || url.starts_with("file://")
            })
            .unwrap_or_default()
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn parses_lsappinfo_fields() {
            let sample = "\"Google Chrome\" ASN:0x0-0x59059: \n    bundleID=\"com.google.Chrome\"\n    pid = 17014 !cgsConnection";
            assert_eq!(parse_name(sample), "Google Chrome");
            assert_eq!(parse_bundle_id(sample), "com.google.Chrome");
            assert_eq!(parse_pid(sample), 17014);
        }
    }
}

#[cfg(target_os = "windows")]
mod platform {
    use super::ActiveWindowInfo;
    use std::path::Path;

    #[repr(C)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetForegroundWindow() -> isize;
        fn GetWindow(hwnd: isize, command: u32) -> isize;
        fn IsWindowVisible(hwnd: isize) -> i32;
        fn GetWindowTextW(hwnd: isize, text: *mut u16, max_count: i32) -> i32;
        fn GetClassNameW(hwnd: isize, text: *mut u16, max_count: i32) -> i32;
        fn GetWindowThreadProcessId(hwnd: isize, pid: *mut u32) -> u32;
        fn GetWindowRect(hwnd: isize, rect: *mut Rect) -> i32;
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
        fn QueryFullProcessImageNameW(
            process: isize,
            flags: u32,
            name: *mut u16,
            size: *mut u32,
        ) -> i32;
        fn CloseHandle(handle: isize) -> i32;
    }

    unsafe fn wide_string(buffer: &[u16]) -> String {
        let length = buffer
            .iter()
            .position(|value| *value == 0)
            .unwrap_or(buffer.len());
        String::from_utf16_lossy(&buffer[..length])
    }

    unsafe fn window_title(hwnd: isize) -> String {
        let mut buffer = [0u16; 512];
        let length = unsafe { GetWindowTextW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32) };
        if length <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buffer[..length as usize])
    }

    unsafe fn class_name(hwnd: isize) -> String {
        let mut buffer = [0u16; 256];
        let length = unsafe { GetClassNameW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32) };
        if length <= 0 {
            return String::new();
        }
        unsafe { wide_string(&buffer[..length as usize]) }
    }

    unsafe fn process_name(pid: u32) -> String {
        let handle = unsafe { OpenProcess(0x1000, 0, pid) };
        if handle == 0 {
            return String::new();
        }
        let mut buffer = [0u16; 1024];
        let mut size = buffer.len() as u32;
        let ok = unsafe { QueryFullProcessImageNameW(handle, 0, buffer.as_mut_ptr(), &mut size) };
        unsafe {
            CloseHandle(handle);
        }
        if ok == 0 {
            return String::new();
        }
        let path = String::from_utf16_lossy(&buffer[..size as usize]);
        Path::new(&path)
            .file_stem()
            .and_then(|stem| stem.to_str())
            .unwrap_or("")
            .to_string()
    }

    pub fn active_window() -> ActiveWindowInfo {
        let own_pid = std::process::id();
        let mut hwnd = unsafe { GetForegroundWindow() };
        let mut fallback = 0isize;
        let mut chosen = 0isize;
        for _ in 0..128 {
            if hwnd == 0 {
                break;
            }
            let mut pid = 0u32;
            unsafe {
                GetWindowThreadProcessId(hwnd, &mut pid);
            }
            let visible = unsafe { IsWindowVisible(hwnd) } != 0;
            let title = unsafe { window_title(hwnd) };
            if pid != own_pid && visible {
                if fallback == 0 {
                    fallback = hwnd;
                }
                if !title.is_empty() {
                    chosen = hwnd;
                    break;
                }
            }
            hwnd = unsafe { GetWindow(hwnd, 2) };
        }
        if chosen == 0 {
            chosen = fallback;
        }
        if chosen == 0 {
            return ActiveWindowInfo::default();
        }
        let mut pid = 0u32;
        unsafe {
            GetWindowThreadProcessId(chosen, &mut pid);
        }
        let mut rect = Rect {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        unsafe {
            GetWindowRect(chosen, &mut rect);
        }
        ActiveWindowInfo {
            app: unsafe { process_name(pid) },
            title: unsafe { window_title(chosen) },
            bundle_id: String::new(),
            class_name: unsafe { class_name(chosen) },
            pid: i64::from(pid),
            x: f64::from(rect.left),
            y: f64::from(rect.top),
            width: f64::from((rect.right - rect.left).max(0)),
            height: f64::from((rect.bottom - rect.top).max(0)),
            is_fullscreen: false,
        }
    }

    pub fn read_current_browser_url() -> String {
        let own_pid = std::process::id();
        let script = format!(
            r#"
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class MewBrowserWin32 {{
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
}}
"@
$ownPid = {own_pid}
$h = [MewBrowserWin32]::GetForegroundWindow()
$candidate = [IntPtr]::Zero
for ($i = 0; $i -lt 128 -and $h -ne [IntPtr]::Zero; $i++) {{
  $pidValue = [uint32]0
  [void][MewBrowserWin32]::GetWindowThreadProcessId($h, [ref]$pidValue)
  if ($pidValue -ne $ownPid -and [MewBrowserWin32]::IsWindowVisible($h)) {{ $candidate = $h; break }}
  $h = [MewBrowserWin32]::GetWindow($h, 2)
}}
if ($candidate -eq [IntPtr]::Zero) {{ return }}
$root = [System.Windows.Automation.AutomationElement]::FromHandle($candidate)
if ($null -eq $root) {{ return }}
$condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
$edits = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition)
foreach ($edit in $edits) {{
  $id = [string]$edit.Current.AutomationId
  $name = [string]$edit.Current.Name
  if ($id -match 'address|url' -or $name -match 'Address|address|地址|网址|search|搜索') {{
    $pattern = $edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
    if ($pattern) {{
      $value = [string]$pattern.Current.Value
      if ($value -match '^(https?|file)://') {{ return $value }}
    }}
  }}
}}
"#
        );
        crate::powershell::run(&script)
            .filter(|url| {
                url.starts_with("http://")
                    || url.starts_with("https://")
                    || url.starts_with("file://")
            })
            .unwrap_or_default()
    }
}

#[cfg(target_os = "linux")]
mod platform {
    use super::ActiveWindowInfo;
    use std::process::Command;

    fn run(program: &str, args: &[&str]) -> Option<String> {
        let output = Command::new(program).args(args).output().ok()?;
        output
            .status
            .success()
            .then(|| String::from_utf8_lossy(&output.stdout).trim().to_string())
    }

    fn quoted_value(line: &str) -> String {
        let Some(start) = line.find('"') else {
            return line.split("= ").nth(1).unwrap_or("").trim().to_string();
        };
        let rest = &line[start + 1..];
        rest.find('"')
            .map(|end| rest[..end].replace("\\\"", "\""))
            .unwrap_or_default()
    }

    fn window_info(id: &str, own_pid: u32) -> Option<ActiveWindowInfo> {
        let props = run("xprop", &["-id", id, "_NET_WM_PID", "_NET_WM_NAME", "WM_NAME", "WM_CLASS"])?;
        let mut pid = 0u32;
        let mut title = String::new();
        let mut class_name = String::new();
        for line in props.lines() {
            if line.starts_with("_NET_WM_PID") {
                pid = line
                    .split("= ")
                    .nth(1)
                    .and_then(|value| value.trim().parse::<u32>().ok())
                    .unwrap_or(0);
            } else if line.starts_with("_NET_WM_NAME") {
                title = quoted_value(line);
            } else if line.starts_with("WM_NAME") && title.is_empty() {
                title = quoted_value(line);
            } else if line.starts_with("WM_CLASS") {
                let parts: Vec<&str> = line.split(',').collect();
                if let Some(last) = parts.last() {
                    class_name = last.trim().trim_matches('"').to_string();
                }
            }
        }
        if pid == own_pid {
            return None;
        }
        let app = if pid > 0 {
            std::fs::read_to_string(format!("/proc/{pid}/comm"))
                .map(|value| value.trim().to_string())
                .unwrap_or_default()
        } else {
            String::new()
        };
        let mut x = 0.0;
        let mut y = 0.0;
        let mut width = 0.0;
        let mut height = 0.0;
        if let Some(geometry) = run("xdotool", &["getwindowgeometry", "--shell", id]) {
            for line in geometry.lines() {
                let Some((key, value)) = line.split_once('=') else {
                    continue;
                };
                match key {
                    "X" => x = value.trim().parse().unwrap_or(0.0),
                    "Y" => y = value.trim().parse().unwrap_or(0.0),
                    "WIDTH" => width = value.trim().parse().unwrap_or(0.0),
                    "HEIGHT" => height = value.trim().parse().unwrap_or(0.0),
                    _ => {}
                }
            }
        }
        Some(ActiveWindowInfo {
            app,
            title,
            bundle_id: String::new(),
            class_name,
            pid: i64::from(pid),
            x,
            y,
            width,
            height,
            is_fullscreen: false,
        })
    }

    fn window_ids(value: &str) -> Vec<String> {
        value
            .split_whitespace()
            .filter(|part| part.starts_with("0x"))
            .map(str::to_string)
            .collect()
    }

    pub fn active_window() -> ActiveWindowInfo {
        let own_pid = std::process::id();
        if let Some(active) = run("xprop", &["-root", "_NET_ACTIVE_WINDOW"]) {
            if let Some(id) = window_ids(&active).pop()
                && let Some(info) = window_info(&id, own_pid)
            {
                return info;
            }
        }
        if let Some(stacking) = run("xprop", &["-root", "_NET_CLIENT_LIST_STACKING"]) {
            for id in window_ids(&stacking).into_iter().rev() {
                if let Some(info) = window_info(&id, own_pid) {
                    return info;
                }
            }
        }
        ActiveWindowInfo::default()
    }

    pub fn read_current_browser_url() -> String {
        String::new()
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
mod platform {
    use super::ActiveWindowInfo;

    pub fn active_window() -> ActiveWindowInfo {
        ActiveWindowInfo::default()
    }

    pub fn read_current_browser_url() -> String {
        String::new()
    }
}
