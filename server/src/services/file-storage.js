const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/** 允许读取的图片/音频扩展名白名单 */
const MIME_MAP = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.webm': 'audio/webm',
  '.mp4': 'audio/mp4',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

/** 生成 uuid 文件名（保留扩展名） */
function makeFilename(originalName, prefix = '') {
  const ext = path.extname(originalName || '').toLowerCase().slice(0, 8) || '.bin';
  const id = crypto.randomBytes(12).toString('hex');
  return `${prefix}${id}${ext}`;
}

/** 安全拼接目录内的文件路径（拒绝路径穿越、子目录逃逸、空名）。
 *  统一 path.resolve 后按分隔符比较，兼容 POSIX/Windows 混合斜杠输入。 */
function safePath(baseDir, filename) {
  const name = path.basename(String(filename || ''));
  if (!name || name === '.' || name === '..') return null;
  const base = path.resolve(baseDir);
  const full = path.resolve(base, name);
  if (full !== base && !full.startsWith(base + path.sep)) return null;
  return full;
}

/** 写入媒体文件（Buffer → uuid 文件名），返回文件名 */
function writeFile(dir, buffer, originalName, prefix = '') {
  const filename = makeFilename(originalName, prefix);
  fs.writeFileSync(safePath(dir, filename), buffer);
  return filename;
}

/** 删除媒体文件（不存在则忽略） */
function removeFile(dir, filename) {
  if (!filename) return;
  const full = safePath(dir, filename);
  if (full && fs.existsSync(full)) fs.unlinkSync(full);
}

/** 读取媒体文件，返回 { stream/Buffer, mime }；不存在返回 null */
function readFile(dir, filename) {
  const full = safePath(dir, filename);
  if (!full || !fs.existsSync(full)) return null;
  const ext = path.extname(full).toLowerCase();
  return { full, mime: MIME_MAP[ext] || 'application/octet-stream' };
}

/** 统计目录大小（字节） */
function dirSize(dir) {
  let total = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const name of fs.readdirSync(dir)) {
    const st = fs.statSync(path.join(dir, name));
    total += st.size;
  }
  return total;
}

/** 统计目录文件数 */
function dirCount(dir) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir).length;
}

module.exports = { makeFilename, safePath, writeFile, removeFile, readFile, dirSize, dirCount, MIME_MAP };
