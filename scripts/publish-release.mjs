#!/usr/bin/env node
/**
 * 把单个 App 发布到 GitHub Releases，并同步网站上的版本、链接和 SHA-256。
 *
 * 首次之后发新版示例：
 *   node scripts/publish-release.mjs --app ebook --apk <新APK路径> --version 1.0.8 --code 8
 * 随后 git add apps.config.json docs/apps.js docs/checksums.txt，commit 并 push，Pages 自动更新。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CONFIG_FILE = path.join(ROOT, 'apps.config.json');
const LOCAL_SOURCES = path.join(ROOT, 'release-sources.local.json');
const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const run = (cmd, args, extra = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...extra }).trim();

const config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
function syncPublic() {
  const serializable = config.apps.map((a) => ({
    id: a.id, name: a.name, version: a.version, versionCode: a.versionCode, minAndroid: a.minAndroid,
    sizeBytes: a.sizeBytes, sha256: a.sha256, assetName: a.assetName, downloadUrl: a.downloadUrl, releaseUrl: a.releaseUrl,
    updatedAt: a.updatedAt, releaseNotes: a.releaseNotes || [],
  }));
  fs.writeFileSync(path.join(ROOT, 'docs', 'apps.js'), `window.PORTFOLIO_APPS = ${JSON.stringify(serializable, null, 2)};\n`, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'docs', 'checksums.txt'), config.apps.map((a) => `${a.sha256}  ${a.assetName}`).join('\n') + '\n', 'utf8');
}

if (argv.includes('--sync-only')) {
  syncPublic();
  console.log('已同步 docs/apps.js 与 docs/checksums.txt');
  process.exit(0);
}

const appId = opt('--app');
const app = config.apps.find((a) => a.id === appId);
if (!app) {
  console.error('用法：node scripts/publish-release.mjs --app yanye|ebook --apk <文件> --version <版本名> --code <versionCode>');
  process.exit(1);
}
const localSources = fs.existsSync(LOCAL_SOURCES) ? JSON.parse(fs.readFileSync(LOCAL_SOURCES, 'utf8')) : {};
const apkPath = path.resolve(opt('--apk') || localSources[appId] || '');
if (!apkPath || !fs.existsSync(apkPath) || !apkPath.toLowerCase().endsWith('.apk')) {
  console.error('找不到 APK 文件，请用 --apk 指定。');
  process.exit(1);
}
const version = opt('--version') || app.version;
const versionCode = Number(opt('--code') || app.versionCode);
if (!/^\d+(\.\d+)*([-+][\w.]+)?$/.test(version) || !Number.isInteger(versionCode) || versionCode <= 0) {
  console.error('版本号或 versionCode 格式不正确。');
  process.exit(1);
}
if (versionCode <= Number(app.versionCode) && version !== app.version) {
  console.error(`versionCode ${versionCode} 必须大于当前已记录值 ${app.versionCode}，避免老用户无法覆盖更新。`);
  process.exit(1);
}

const repo = config.repo || run('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'], { cwd: ROOT });
const tag = `${app.releasePrefix}-v${version}`;
let tagExists = true;
try { run('gh', ['release', 'view', tag, '--repo', repo]); } catch { tagExists = false; }
if (tagExists && !argv.includes('--record-only')) {
  console.error(`Release ${tag} 已存在。请递增版本，或确认只同步元数据后加 --record-only。`);
  process.exit(1);
}

const sizeBytes = fs.statSync(apkPath).size;
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(apkPath)).digest('hex');
const assetName = app.assetName;
const downloadUrl = `https://github.com/${repo}/releases/download/${tag}/${assetName}`;
const releaseUrl = `https://github.com/${repo}/releases/tag/${tag}`;

if (!argv.includes('--record-only')) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-release-'));
  try {
    const stagedApk = path.join(temp, assetName);
    const stagedSha = path.join(temp, `${assetName}.sha256`);
    const notesFile = path.join(temp, 'notes.txt');
    fs.copyFileSync(apkPath, stagedApk);
    fs.writeFileSync(stagedSha, `${sha256}  ${assetName}\n`, 'utf8');
    const notes = [
      ...app.releaseNotes.filter((line) => !line.includes(app.version) || version === app.version),
      '',
      `版本：${version}（versionCode ${versionCode}）`,
      `文件：${assetName}（${(sizeBytes / 1e6).toFixed(2)} MB）`,
      `SHA-256：${sha256}`,
      '',
      '更新提示：同一公网签名版本之间请直接覆盖安装，不要先卸载旧版。',
    ].join('\n');
    fs.writeFileSync(notesFile, notes, 'utf8');
    console.log(`正在上传 ${assetName} 到 ${tag} …`);
    run('gh', ['release', 'create', tag, stagedApk, stagedSha, '--repo', repo, '--title', `${app.name} v${version}`, '--notes-file', notesFile]);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
} else {
  run('gh', ['release', 'view', tag, '--repo', repo]);
}

Object.assign(app, { version, versionCode, sizeBytes, sha256, downloadUrl, releaseUrl, updatedAt: new Date().toISOString().slice(0, 10) });
fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2) + '\n', 'utf8');
syncPublic();
console.log(`已更新元数据：${app.name} v${version}\n${downloadUrl}`);
console.log('请提交 apps.config.json、docs/apps.js、docs/checksums.txt 并 push。');
