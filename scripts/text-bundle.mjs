import { createHash } from 'node:crypto';
 import { promises as fs } from 'node:fs';
 import path from 'node:path';
 import { fileURLToPath } from 'node:url';

const FORMAT = 'AIEXCHANGE_PROJECT_BUNDLE_V1';
 const ROOT = process.cwd();
 const CHUNK_BYTES = 90_000;
 const IGNORED_DIRECTORIES = new Set([
 '.git',
 '.idea',
 '.vscode',
 '.vite',
 '.cache',
 'coverage',
 'dist',
 'node_modules',
 ]);
 const IGNORED_FILES = new Set([
 '.DS_Store',
 'Thumbs.db',
 'desktop.ini',
 'project-bundle.txt',
 'package-lock.json',
 'ai-exchange-2026-banner.png',
 'ai-exchange-fast-forward-hero.png',
 ]);

function sha256(bytes) {
 return createHash('sha256').update(bytes).digest('hex');
 }

function shouldIgnore(relativePath, name, isDirectory) {
 if (isDirectory) return IGNORED_DIRECTORIES.has(name);
 if (IGNORED_FILES.has(name)) return true;
 if (/^\.env(?:\..+)?$/.test(name) && name !== '.env.example') return true;
 if (/\.(?:sqlite(?:-shm|-wal)?|db|log|tsbuildinfo|tmp|temp)$/.test(name)) return true;
 if (name.startsWith('npm-debug.log') || name.startsWith('yarn-error.log')) return true;
 return relativePath.split('/').some((part) => IGNORED_DIRECTORIES.has(part));
 }

async function collectFiles(directory, relativeDirectory = '') {
 const entries = await fs.readdir(directory, { withFileTypes: true });
 const files = [];

 for (const entry of entries) {
 const relativePath = relativeDirectory
 ? `${relativeDirectory}/${entry.name}`
 : entry.name;

 if (shouldIgnore(relativePath, entry.name, entry.isDirectory())) continue;

 const absolutePath = path.join(directory, entry.name);
 if (entry.isDirectory()) {
 files.push(...await collectFiles(absolutePath, relativePath));
 } else if (entry.isFile()) {
 files.push({ path: relativePath, bytes: await fs.readFile(absolutePath) });
 }
 }

 return files;
 }

async function exportBundle(outputArgument) {
 const outputPath = path.resolve(ROOT, outputArgument ?? 'project-bundle.txt');
 const files = await collectFiles(ROOT);
 const decoder = new TextDecoder('utf-8', { fatal: true });
 const entries = files
 .filter(({ path: relativePath }) => {
 const absolutePath = path.resolve(ROOT, ...relativePath.split('/'));
 return absolutePath !== outputPath && !absolutePath.startsWith(`${outputPath}.part-`);
 })
 .map(({ path: relativePath, bytes }) => {
 let encoding = 'base64';
 let content = bytes.toString('base64');

 try {
 const text = decoder.decode(bytes);
 if (Buffer.from(text, 'utf8').equals(bytes)) {
 encoding = 'utf8';
 content = text;
 }
 } catch {
 // Keep non-UTF-8 files losslessly as Base64.
 }

 return { path: relativePath, encoding, content, sha256: sha256(bytes) };
 });

 const parts = [];
 let currentPart = [];
 let currentBytes = 0;

 for (const entry of entries) {
 const serialized = JSON.stringify(entry);
 const entryBytes = Buffer.byteLength(serialized, 'utf8') + (currentPart.length ? 1 : 0);
 if (entryBytes > CHUNK_BYTES) {
 throw new Error(`File entry is larger than 90,000 bytes and cannot fit in a part: ${entry.path}`);
 }
 if (currentBytes + entryBytes > CHUNK_BYTES && currentPart.length) {
 parts.push(currentPart);
 currentPart = [];
 currentBytes = 0;
 }
 currentPart.push(entry);
 currentBytes += Buffer.byteLength(serialized, 'utf8') + (currentPart.length > 1 ? 1 : 0);
 }
 if (currentPart.length) parts.push(currentPart);

 await fs.mkdir(path.dirname(outputPath), { recursive: true });
 for (let index = 0; index < parts.length; index += 1) {
 const partPath = `${outputPath}.part-${String(index + 1).padStart(3, '0')}`;
 const contents = `${FORMAT}\n${JSON.stringify({
 format: FORMAT,
 part: index + 1,
 totalParts: parts.length,
 files: parts[index],
 }, null, 2)}\n`;
 await fs.writeFile(partPath, contents, 'utf8');
 }
 const manifestPath = `${outputPath}.manifest.json`;
 await fs.writeFile(manifestPath, `${JSON.stringify({
 format: FORMAT,
 totalParts: parts.length,
 totalFiles: entries.length,
 partFiles: parts.map((_, index) => `${path.basename(outputPath)}.part-${String(index + 1).padStart(3, '0')}`),
 }, null, 2)}\n`, 'utf8');
 console.log(`Exported ${entries.length} files in ${parts.length} parts to ${path.relative(ROOT, path.dirname(outputPath)) || '.'}`);
 }

function validateRelativePath(relativePath) {
 if (typeof relativePath !== 'string' || relativePath.length === 0) {
 throw new Error('Bundle contains an empty or invalid file path.');
 }
 if (relativePath.includes('\\') || path.posix.isAbsolute(relativePath)) {
 throw new Error(`Bundle contains an unsafe file path: ${relativePath}`);
 }
 const segments = relativePath.split('/');
 if (segments.some((segment) => !segment || segment === '.' || segment === '..' || segment.includes(':'))) {
 throw new Error(`Bundle contains an unsafe file path: ${relativePath}`);
 }
 }

async function extractBundle(inputArgument, destinationArgument) {
 const inputPath = path.resolve(ROOT, inputArgument ?? 'project-bundle.txt');
 const destinationPath = path.resolve(ROOT, destinationArgument ?? 'restored-project');
 const rawBundle = await fs.readFile(inputPath, 'utf8');
 const newline = rawBundle.indexOf('\n');
 if (newline < 0 || rawBundle.slice(0, newline) !== FORMAT) {
 throw new Error('Unrecognized bundle format.');
 }

 const bundle = JSON.parse(rawBundle.slice(newline + 1));
 if (bundle.format !== FORMAT || !Array.isArray(bundle.files)) {
 throw new Error('Bundle manifest is invalid.');
 }

 const seenPaths = new Set();
 const preparedFiles = bundle.files.map((entry) => {
 validateRelativePath(entry.path);
 if (seenPaths.has(entry.path)) throw new Error(`Duplicate file path: ${entry.path}`);
 seenPaths.add(entry.path);

 let bytes;
 if (entry.encoding === 'utf8' && typeof entry.content === 'string') {
 bytes = Buffer.from(entry.content, 'utf8');
 } else if (entry.encoding === 'base64' && typeof entry.content === 'string') {
 bytes = Buffer.from(entry.content, 'base64');
 if (bytes.toString('base64') !== entry.content) {
 throw new Error(`Invalid Base64 data for ${entry.path}`);
 }
 } else {
 throw new Error(`Unsupported encoding for ${entry.path}`);
 }

 if (sha256(bytes) !== entry.sha256) throw new Error(`Checksum mismatch for ${entry.path}`);
 return { path: entry.path, bytes };
 });

 for (const { path: relativePath } of preparedFiles) {
 const segments = relativePath.split('/');
 for (let index = 1; index < segments.length; index += 1) {
 const parentPath = segments.slice(0, index).join('/');
 if (seenPaths.has(parentPath)) {
 throw new Error(`Bundle path conflicts with a file: ${parentPath}`);
 }
 }
 }

 const destinationStat = await fs.stat(destinationPath).catch((error) => {
 if (error.code === 'ENOENT') return null;
 throw error;
 });
 const destinationLink = await fs.lstat(destinationPath).catch((error) => {
 if (error.code === 'ENOENT') return null;
 throw error;
 });
 if (destinationLink?.isSymbolicLink()) {
 throw new Error('Destination must not be a symbolic link.');
 }
 if (destinationStat && !destinationStat.isDirectory()) {
 throw new Error('Destination exists and is not a directory.');
 }
 if (destinationStat && (await fs.readdir(destinationPath)).length > 0) {
 throw new Error('Destination must be empty to avoid overwriting existing files.');
 }

 await fs.mkdir(destinationPath, { recursive: true });
 for (const { path: relativePath, bytes } of preparedFiles) {
 const outputPath = path.resolve(destinationPath, ...relativePath.split('/'));
 await fs.mkdir(path.dirname(outputPath), { recursive: true });
 await fs.writeFile(outputPath, bytes, { flag: 'wx' });
 }
 console.log(`Extracted ${preparedFiles.length} files to ${destinationPath}`);
 }

async function main() {
 const [, , command, ...args] = process.argv;
 if (command === 'export') return exportBundle(args[0]);
 if (command === 'extract') return extractBundle(args[0], args[1]);
 throw new Error('Usage: node scripts/text-bundle.mjs <export [output-file] | extract [bundle-file] [destination]>');
 }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
 main().catch((error) => {
 console.error(error.message);
 process.exitCode = 1;
 });
 }
