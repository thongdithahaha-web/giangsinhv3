import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function unwrapCssCascadeLayers(css: string): string {
  // Strip `@layer name;` statement declarations
  let out = css.replace(/@layer\s+[^{};]+;/g, '');
  // Unwrap `@layer name { ... }` blocks while preserving balanced inner braces & strings
  let idx = 0;
  let result = '';
  while (idx < out.length) {
    const matchIdx = out.indexOf('@layer', idx);
    if (matchIdx === -1) {
      result += out.slice(idx);
      break;
    }
    const afterAt = out.slice(matchIdx + 6);
    const headerMatch = /^\s+[^{};]+\{/.exec(afterAt);
    if (!headerMatch) {
      result += out.slice(idx, matchIdx + 6);
      idx = matchIdx + 6;
      continue;
    }
    result += out.slice(idx, matchIdx);
    let cursor = matchIdx + 6 + headerMatch[0].length;
    let depth = 1;
    let quote: string | null = null;
    while (cursor < out.length && depth > 0) {
      const ch = out[cursor];
      if (quote) {
        if (ch === '\\') {
          cursor += 2;
          continue;
        }
        if (ch === quote) quote = null;
      } else {
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '{') depth++;
        else if (ch === '}') depth--;
      }
      cursor++;
    }
    const innerStart = matchIdx + 6 + headerMatch[0].length;
    const innerEnd = depth === 0 ? cursor - 1 : cursor;
    result += out.slice(innerStart, innerEnd);
    idx = cursor;
  }
  return result;
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'unwrap-tailwind-css-layers',
        apply: 'build',
        enforce: 'post',
        generateBundle(_options, bundle) {
          for (const asset of Object.values(bundle)) {
            if (asset.type === 'asset' && asset.fileName.endsWith('.css') && typeof asset.source === 'string') {
              asset.source = unwrapCssCascadeLayers(asset.source);
            }
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2019',
      cssTarget: ['safari13', 'chrome80'],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
