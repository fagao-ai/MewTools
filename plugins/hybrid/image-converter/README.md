# Image Converter Plugin

A hybrid plugin for MewTools that converts images between different formats.

## Features

- Convert images between PNG, JPEG, and WebP formats
- Live preview of original and converted images
- File size comparison
- Download converted images

## Architecture

This is a **hybrid plugin** that demonstrates frontend-backend communication:

### Frontend (Vue 3)
- File selection and preview
- Format selection UI
- Image display
- Download functionality

### Backend (Rust)
- Image format conversion using the `image` crate
- Base64 encoding/decoding
- Format validation

## Building

### Frontend
```bash
npm run build  # or vite build --config vite.config.plugin.ts
```

### Backend
```bash
cargo build --release
```

The compiled library will be at `target/release/libimage_converter.dylib` (macOS).

## Usage

1. Select an image file
2. Choose target format (PNG, JPEG, or WebP)
3. Click "Convert Image"
4. Download the converted image

## IPC Communication

The frontend calls the backend via `context.plugins.invoke()`:

```typescript
const result = await context.plugins.invoke('image-converter', 'convert', {
  image_data: base64ImageData,
  format: 'png',
});
```

This demonstrates how hybrid plugins can leverage both:
- Frontend for UI/UX
- Backend for heavy computation and system access
