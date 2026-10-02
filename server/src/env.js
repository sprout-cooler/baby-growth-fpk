const path = require('path');
const fs = require('fs');

/**
 * 解析运行环境配置。
 * NAS 上由 cmd/main 注入 TRIM_* 与 DATA_DIR/BACKUP_DIR/SOCKET_PATH/SHARE_PORT；
 * 本地开发使用默认值（PORT=5001，数据写入项目 .devdata）。
 */
function loadEnv() {
  const root = path.join(__dirname, '..');
  const devData = path.join(root, '..', '.devdata');

  // DATA_DIR/BACKUP_DIR 由 cmd/main 从 TRIM_DATA_SHARE_PATHS 按 basename 匹配后传入
  let dataDir = process.env.DATA_DIR || '';
  let backupDir = process.env.BACKUP_DIR || '';

  // 本地开发兜底：解析 TRIM_DATA_SHARE_PATHS 或回退到 .devdata
  if (!dataDir || !backupDir) {
    const shares = (process.env.TRIM_DATA_SHARE_PATHS || '')
      .split(':')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const p of shares) {
      const base = path.basename(p).toLowerCase();
      if (base.endsWith('photos') && !dataDir) dataDir = p;
      if (base.endsWith('backups') && !backupDir) backupDir = p;
    }
  }
  if (!dataDir) dataDir = path.join(devData, 'photos');
  if (!backupDir) backupDir = path.join(devData, 'backups');

  const varDir = process.env.TRIM_PKGVAR || devData;

  for (const dir of [dataDir, backupDir, varDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return {
    appName: process.env.TRIM_APPNAME || 'baby-growth',
    appVersion: process.env.TRIM_APPVER || '0.1.0',
    // 网关 Socket 路径：存在则监听 Unix Socket（NAS 模式）
    socketPath: process.env.SOCKET_PATH || '',
    // 本地开发端口
    port: parseInt(process.env.PORT || '5001', 10),
    // 亲友分享端口（NAS 上为 TRIM_SERVICE_PORT）
    sharePort: parseInt(process.env.SHARE_PORT || process.env.TRIM_SERVICE_PORT || '9602', 10),
    gatewayPrefix: process.env.GATEWAY_PREFIX || '/app/baby-growth',
    varDir,
    dataDir,
    backupDir,
    dbFile: path.join(varDir, 'baby.db'),
    isNas: Boolean(process.env.TRIM_APPDEST),
  };
}

module.exports = { loadEnv };
