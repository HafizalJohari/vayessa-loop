import path from 'node:path';

/**
 * Security helpers for the MCP ⇄ browser WebSocket bridge.
 *
 * Browsers let any web page open a WebSocket to 127.0.0.1, so the bridge must
 * check the `Origin` header itself. Only the studio app served from this
 * machine may connect.
 */

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Parses STRUDEL_BRIDGE_ALLOWED_ORIGINS (comma-separated, e.g.
 * "http://192.168.1.20:5173,https://studio.example.com") into exact origins.
 */
export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/**
 * True when a browser connection with this `Origin` header may use the bridge:
 * an http(s) page on localhost / 127.0.0.1 / [::1] (any port, since Vite moves
 * to another port when 5173 is busy), or an origin listed in `extraOrigins`.
 * Connections without an Origin header are refused: every browser sends one.
 */
export function isAllowedOrigin(origin: string | undefined, extraOrigins: string[] = []): boolean {
  if (!origin) return false;
  if (extraOrigins.includes(origin)) return true;

  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  return LOOPBACK_HOSTS.has(url.hostname);
}

/**
 * Resolves where a recording may be written. Every path is kept inside
 * `exportDir`: `outputPath` may be relative to it or an absolute path inside
 * it, and `fileName` is reduced to a bare file name. Throws if the result
 * would land outside `exportDir` or is not a `.wav` file.
 */
export function resolveExportPath(
  exportDir: string,
  opts: { fileName?: string; outputPath?: string; now?: number }
): string {
  const root = path.resolve(exportDir);

  let target: string;
  if (opts.outputPath && opts.outputPath.trim()) {
    target = path.resolve(root, opts.outputPath.trim());
  } else {
    const raw = opts.fileName?.trim() ? path.basename(opts.fileName.trim()) : '';
    const base = raw && raw !== '.' && raw !== '..' ? raw : `vayessa-loop-${opts.now ?? Date.now()}`;
    target = path.join(root, base.toLowerCase().endsWith('.wav') ? base : `${base}.wav`);
  }

  const rel = path.relative(root, target);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(
      `Recordings can only be saved inside the export folder (${root}). Set STRUDEL_EXPORT_DIR to change it.`
    );
  }
  if (!target.toLowerCase().endsWith('.wav')) {
    throw new Error('Recordings must be saved as a .wav file.');
  }
  return target;
}

/** True when the bytes start with a RIFF/WAVE header. */
export function isWavBuffer(buf: Uint8Array): boolean {
  if (buf.length < 12) return false;
  const tag = (start: number) => String.fromCharCode(...buf.subarray(start, start + 4));
  return tag(0) === 'RIFF' && tag(8) === 'WAVE';
}
