# OSS Downloader Plugin

A MewTools plugin for downloading files from Aliyun Object Storage Service (OSS).

## Features

- Download files from Aliyun OSS using object keys
- Configurable OSS credentials (endpoint, bucket, access keys)
- Save and load configuration locally
- Simple and intuitive UI
- File size display

## Usage

### 1. Configure OSS Credentials

First, configure your OSS credentials:

- **Endpoint**: Your OSS endpoint (e.g., `oss-cn-hangzhou.aliyuncs.com`)
- **Bucket**: Your bucket name
- **Access Key ID**: Your Aliyun access key ID
- **Access Key Secret**: Your Aliyun access key secret

Click "Save Configuration" to save these settings locally. They will be encrypted and stored in your MewTools config directory.

### 2. Download Files

1. Enter the **Object Key** of the file you want to download (e.g., `folder/file.pdf`)
2. Click "Browse" to select a destination folder
3. Click "Download File"

The file will be downloaded to the selected location with its original filename.

## Activation

Trigger the plugin using these keywords:
- `oss`
- `download`
- `aliyun`
- `对象存储`

## Configuration Storage

Configuration is stored at:
- **macOS**: `~/Library/Application Support/mewtools/plugins/oss-downloader/config.json`
- **Windows**: `%APPDATA%\mewtools\plugins\oss-downloader\config.json`
- **Linux**: `~/.config/mewtools/plugins/oss-downloader/config.json`

## Security Notes

- Credentials are stored locally in plain text. Ensure your system is secure.
- Consider using OSS RAM policies with minimal permissions for this plugin.
- Never share your configuration file.

## Building

```bash
# Build frontend
npm install
npm run build

# Build backend
cargo build --release
```

## Permissions

This plugin requires:
- **Filesystem**: Read/write access for downloading files and storing config
- **Network**: Access to OSS endpoints

## Troubleshooting

### Authentication Failed
- Verify your access key ID and secret are correct
- Check that your RAM user has OSS read permissions
- Ensure the endpoint matches your bucket's region

### File Not Found
- Verify the object key is correct (case-sensitive)
- Check that the file exists in your bucket
- Ensure your bucket name is correct

### Download Failed
- Check your internet connection
- Verify the destination folder exists and is writable
- Ensure you have enough disk space
