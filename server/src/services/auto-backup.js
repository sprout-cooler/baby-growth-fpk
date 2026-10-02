const fs = require('fs');
const path = require('path');
const { createBackupZip, pruneAutoBackups, getLastAutoBackup, setLastAutoBackup } = require('./backup-service');

/**
 * 自动定时备份：
 * - 每日 AUTO_BACKUP_HOUR 点（默认 3 点）执行一次，打包 db + 媒体到 backups 共享目录
 * - 仅保留最近 AUTO_BACKUP_KEEP 份（默认 7），旧的自动清理
 * - 启动时若当天应备份而未备份（如 NAS 凌晨关机错过），补执行一次
 * - 状态写入 meta 表，前端设置页展示
 */

const CHECK_INTERVAL = 60 * 1000; // 每分钟检查一次是否到达备份时刻

function parseOptions(env) {
  return {
    enabled: process.env.AUTO_BACKUP !== '0', // 默认开启
    hour: clamp(parseInt(process.env.AUTO_BACKUP_HOUR, 10), 0, 23, 3),
    keep: clamp(parseInt(process.env.AUTO_BACKUP_KEEP, 10), 1, 90, 7),
  };
}

function clamp(v, min, max, dflt) {
  if (!Number.isFinite(v)) return dflt;
  return Math.min(Math.max(v, min), max);
}

/** 今天是否已经执行过自动备份（以 meta 记录的本地日期为准） */
function isDoneToday() {
  const last = getLastAutoBackup();
  if (!last || !last.at) return false;
  const d = new Date(last.at);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

/** 执行一次自动备份（含保留清理与状态写入） */
function runBackup(env, opts) {
  try {
    const { zipName, size } = createBackupZip(env, 'baby-growth-auto');
    const removed = pruneAutoBackups(env, opts.keep);
    setLastAutoBackup({
      at: new Date().toISOString(),
      file: zipName,
      size,
      removedCount: removed.length,
    });
    console.log(`[auto-backup] created ${zipName} (${Math.round(size / 1024)} KB), pruned ${removed.length}`);
    return true;
  } catch (e) {
    console.error('[auto-backup] failed:', e.message);
    return false;
  }
}

/** 启动自动备份调度 */
function startAutoBackup(env) {
  const opts = parseOptions(env);
  if (!opts.enabled) {
    console.log('[auto-backup] disabled (AUTO_BACKUP=0)');
    return;
  }

  console.log(`[auto-backup] enabled, daily at ${String(opts.hour).padStart(2, '0')}:00, keep ${opts.keep}`);

  // 启动补偿：当前时间已过备份时刻且今天未备份 → 立即补一次
  if (new Date().getHours() >= opts.hour && !isDoneToday()) {
    runBackup(env, opts);
  }

  setInterval(() => {
    if (new Date().getHours() >= opts.hour && !isDoneToday()) {
      runBackup(env, opts);
    }
  }, CHECK_INTERVAL);
}

/** 供 API 读取的自动备份状态 */
function getAutoBackupStatus(env) {
  const opts = parseOptions(env);
  return {
    enabled: opts.enabled,
    hour: opts.hour,
    keep: opts.keep,
    last: getLastAutoBackup(),
  };
}

module.exports = { startAutoBackup, getAutoBackupStatus, runBackup, parseOptions };
