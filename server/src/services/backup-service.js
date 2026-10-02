const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { flushSync, exportDb } = require('../db/database');

/**
 * 备份服务：将数据库 + 全部媒体文件打包为 zip。
 * 供手动导出路由（routes/backup.js）与自动定时备份（services/auto-backup.js）共用。
 */

/**
 * 创建备份 zip 并写入备份目录。
 * @param {object} env  运行环境配置（loadEnv 结果）
 * @param {string} prefix 文件名前缀（手动= baby-growth-backup / 自动= baby-growth-auto）
 * @returns {{zipPath: string, zipName: string, size: number}}
 */
function createBackupZip(env, prefix = 'baby-growth-backup') {
  // 落盘确保导出的是最新数据
  flushSync();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const zipName = `${prefix}-${stamp}.zip`;
  const zipPath = path.join(env.backupDir, zipName);

  const zip = new AdmZip();
  zip.addFile('baby.db', exportDb());
  zip.addFile(
    'meta.json',
    Buffer.from(
      JSON.stringify({ app: 'baby-growth', exportedAt: new Date().toISOString(), version: 1 }, null, 2)
    )
  );
  // 媒体目录打包（原图/缩略图/录音/头像）
  if (fs.existsSync(env.dataDir)) {
    for (const name of fs.readdirSync(env.dataDir)) {
      const full = path.join(env.dataDir, name);
      if (fs.statSync(full).isFile()) {
        zip.addLocalFile(full, 'media', name);
      }
    }
  }
  zip.writeZip(zipPath);
  return { zipPath, zipName, size: fs.statSync(zipPath).size };
}

/**
 * 清理旧的自动备份，仅保留最近 keep 份。
 * @returns {string[]} 被删除的文件名列表
 */
function pruneAutoBackups(env, keep) {
  const files = fs
    .readdirSync(env.backupDir)
    .filter((f) => f.startsWith('baby-growth-auto-') && f.endsWith('.zip'))
    .map((f) => ({ f, mtime: fs.statSync(path.join(env.backupDir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);

  const removed = [];
  for (const { f } of files.slice(keep)) {
    try {
      fs.unlinkSync(path.join(env.backupDir, f));
      removed.push(f);
    } catch (e) {
      /* 单个删除失败不影响整体 */
    }
  }
  return removed;
}

/** 读取 meta 表中的自动备份状态（无则返回 null） */
function getLastAutoBackup() {
  const { get } = require('../db/database');
  const row = get("SELECT value FROM meta WHERE key = 'last_auto_backup'");
  if (!row) return null;
  try {
    return JSON.parse(row.value);
  } catch (e) {
    return null;
  }
}

/** 写入自动备份状态到 meta 表 */
function setLastAutoBackup(info) {
  const { run } = require('../db/database');
  run(
    "INSERT INTO meta (key, value) VALUES ('last_auto_backup', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [JSON.stringify(info)]
  );
}

module.exports = { createBackupZip, pruneAutoBackups, getLastAutoBackup, setLastAutoBackup };
