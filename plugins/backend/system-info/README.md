# System Information Plugin

A backend plugin for MewTools that provides system information.

## Features

- Get OS name and architecture
- Get hostname
- Ping/pong test

## Commands

### `get_info`

Returns system information.

**Parameters:** None

**Returns:**
```json
{
  "os": "macos",
  "arch": "aarch64",
  "hostname": "MacBook-Pro",
  "version": "1.0.0"
}
```

### `ping`

Simple ping test.

**Parameters:** None

**Returns:** `"pong"`

## Building

```bash
cargo build --release
```

The binary will be at `target/release/system_info`.
