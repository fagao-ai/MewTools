import type { PluginUtils } from '../types/plugin';

/**
 * Plugin utility functions
 */
export const pluginUtils: PluginUtils = {
  /**
   * Debounce a function
   */
  debounce<T extends (...args: any[]) => any>(fn: T, delay: number) {
    let timeoutId: number | undefined;

    return (...args: Parameters<T>) => {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }

      timeoutId = window.setTimeout(() => {
        fn(...args);
      }, delay);
    };
  },

  /**
   * Throttle a function
   */
  throttle<T extends (...args: any[]) => any>(fn: T, delay: number) {
    let lastCall = 0;

    return (...args: Parameters<T>) => {
      const now = Date.now();

      if (now - lastCall >= delay) {
        lastCall = now;
        fn(...args);
      }
    };
  },

  /**
   * Path utilities
   */
  path: {
    join(...parts: string[]): string {
      return parts
        .map((part, i) => {
          if (i === 0) {
            return part.trim().replace(/[\/]*$/g, '');
          } else {
            return part.trim().replace(/(^[\/]*|[\/]*$)/g, '');
          }
        })
        .filter(x => x.length)
        .join('/');
    },

    basename(path: string): string {
      const parts = path.split('/');
      return parts[parts.length - 1] || '';
    },

    dirname(path: string): string {
      const parts = path.split('/');
      parts.pop();
      return parts.join('/') || '/';
    },

    extname(path: string): string {
      const basename = this.basename(path);
      const lastDot = basename.lastIndexOf('.');
      if (lastDot === -1 || lastDot === 0) {
        return '';
      }
      return basename.substring(lastDot);
    },

    resolve(...parts: string[]): string {
      let resolved = '';

      for (const part of parts) {
        if (part.startsWith('/')) {
          resolved = part;
        } else if (resolved) {
          resolved = this.join(resolved, part);
        } else {
          resolved = part;
        }
      }

      return resolved || '/';
    },
  },

  /**
   * Hash a string
   */
  async hash(input: string, algorithm: 'md5' | 'sha1' | 'sha256' = 'sha256'): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);

    let hashAlgorithm: string;
    switch (algorithm) {
      case 'md5':
        // MD5 is not supported in Web Crypto API
        // Fall back to SHA-256
        hashAlgorithm = 'SHA-256';
        break;
      case 'sha1':
        hashAlgorithm = 'SHA-1';
        break;
      case 'sha256':
        hashAlgorithm = 'SHA-256';
        break;
      default:
        hashAlgorithm = 'SHA-256';
    }

    const hashBuffer = await crypto.subtle.digest(hashAlgorithm, data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  },

  /**
   * Generate a UUID v4
   */
  uuid(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  },
};
