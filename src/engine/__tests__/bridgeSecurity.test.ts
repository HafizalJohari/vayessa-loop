import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isAllowedOrigin,
  isWavBuffer,
  parseAllowedOrigins,
  resolveExportPath,
} from '../../../mcp-server/security';

describe('MCP bridge origin check', () => {
  it('allows the studio served from this machine', () => {
    expect(isAllowedOrigin('http://localhost:5173')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:5173')).toBe(true);
    expect(isAllowedOrigin('http://[::1]:5173')).toBe(true);
    expect(isAllowedOrigin('http://localhost:5175')).toBe(true);
  });

  it('refuses other websites and missing origins', () => {
    expect(isAllowedOrigin('https://evil.example.com')).toBe(false);
    expect(isAllowedOrigin('http://localhost.evil.example.com')).toBe(false);
    expect(isAllowedOrigin('null')).toBe(false);
    expect(isAllowedOrigin('file://')).toBe(false);
    expect(isAllowedOrigin(undefined)).toBe(false);
  });

  it('allows extra origins from the environment', () => {
    const extra = parseAllowedOrigins(' http://192.168.1.20:5173/ , https://studio.example.com ');
    expect(extra).toEqual(['http://192.168.1.20:5173', 'https://studio.example.com']);
    expect(isAllowedOrigin('http://192.168.1.20:5173', extra)).toBe(true);
    expect(isAllowedOrigin('http://192.168.1.21:5173', extra)).toBe(false);
  });
});

describe('MCP recording export path', () => {
  const root = path.resolve('/tmp/vayessa-exports');

  it('saves file names inside the export folder', () => {
    expect(resolveExportPath(root, { fileName: 'motion-bgm' })).toBe(path.join(root, 'motion-bgm.wav'));
    expect(resolveExportPath(root, { fileName: '../../etc/evil.wav' })).toBe(path.join(root, 'evil.wav'));
    expect(resolveExportPath(root, { now: 42 })).toBe(path.join(root, 'vayessa-loop-42.wav'));
  });

  it('accepts output paths inside the export folder', () => {
    expect(resolveExportPath(root, { outputPath: 'project-a/intro.wav' })).toBe(
      path.join(root, 'project-a', 'intro.wav')
    );
    expect(resolveExportPath(root, { outputPath: path.join(root, 'b.wav') })).toBe(path.join(root, 'b.wav'));
  });

  it('refuses paths outside the export folder or non-wav files', () => {
    expect(() => resolveExportPath(root, { outputPath: '/Users/me/.zshrc' })).toThrow(/export folder/);
    expect(() => resolveExportPath(root, { outputPath: '../outside.wav' })).toThrow(/export folder/);
    expect(() => resolveExportPath(root, { outputPath: `${root}-other/a.wav` })).toThrow(/export folder/);
    expect(() => resolveExportPath(root, { outputPath: 'notes.txt' })).toThrow(/\.wav/);
  });

  it('recognises WAV data', () => {
    const header = new TextEncoder().encode('RIFF\0\0\0\0WAVEfmt ');
    expect(isWavBuffer(header)).toBe(true);
    expect(isWavBuffer(new TextEncoder().encode('#!/bin/sh\necho hi'))).toBe(false);
  });
});
