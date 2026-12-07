import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const ROOT_ALLOWLIST = [
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'server.ts',
  'index.html',
  'metadata.json',
  '.env.example',
  '.gitignore',
  'firebase-applet-config.json',
  'favicon.ico',
];

const DIR_ALLOWLIST = ['src', 'public'];

const BLOCKED_BASENAMES = new Set([
  '.DS_Store',
  'Thumbs.db',
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
]);

function isSafeArchiveEntry(name: string): boolean {
  if (BLOCKED_BASENAMES.has(name)) return false;
  if (name.startsWith('.env.') && name !== '.env.example') return false;
  if (
    name.endsWith('.log') ||
    name.endsWith('.db') ||
    name.endsWith('.sqlite') ||
    name.endsWith('.sqlite3') ||
    name.endsWith('.zip')
  ) {
    return false;
  }
  return true;
}

function addDirectoryToZip(
  zip: JSZip,
  absDir: string,
  zipPrefix: string
): void {
  if (!fs.existsSync(absDir)) return;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!isSafeArchiveEntry(entry.name)) continue;
    const absPath = path.join(absDir, entry.name);
    const relPath = `${zipPrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === 'dev-dist' ||
        entry.name === '.git'
      ) {
        continue;
      }
      addDirectoryToZip(zip, absPath, relPath);
    } else if (entry.isFile()) {
      zip.file(relPath, fs.readFileSync(absPath));
    }
  }
}

export async function buildAppSourceZip(rootDir = process.cwd()): Promise<Buffer> {
  const zip = new JSZip();
  const folderName = 'mahalaxmi-agro-services';

  for (const filename of ROOT_ALLOWLIST) {
    const absPath = path.join(rootDir, filename);
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      zip.file(`${folderName}/${filename}`, fs.readFileSync(absPath));
    }
  }

  for (const dir of DIR_ALLOWLIST) {
    const absDir = path.join(rootDir, dir);
    addDirectoryToZip(zip, absDir, `${folderName}/${dir}`);
  }

  const readme = [
    '# Mahalaxmi Agro Services',
    '',
    'Full-stack Agricultural Storefront, Live Stock Board, Agronomy Chat, Crop Growth & Weather Analytics PWA.',
    '',
    '## Quick Start',
    '1. Install dependencies:',
    '   npm install',
    '2. Configure environment variables:',
    '   Copy `.env.example` to `.env` and fill in the `SQL_*` database values, `SESSION_SECRET`, `GEMINI_API_KEY`, and `GOOGLE_MAPS_API_KEY`.',
    '   Put your own Firebase web config in `firebase-applet-config.json`.',
    '3. Push PostgreSQL database schema:',
    '   npx drizzle-kit push --config=src/db/drizzle.config.ts',
    '4. Start development server on port 3000:',
    '   npm run dev',
    '5. Build & run production server:',
    '   npm run build && npm start',
    '',
  ].join('\n');

  zip.file(`${folderName}/README.md`, readme);

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
