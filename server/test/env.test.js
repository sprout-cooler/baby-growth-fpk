const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { mkTestDir, rmTestDir } = require('./helper');

/** 环境配置解析单元测试：NAS 环境变量注入 / 本地开发兜底 / 共享目录 basename 匹配 */
const { loadEnv } = require('../src/env');

describe('loadEnv 本地开发默认值', () => {
  test('无环境变量时回退 .devdata 并自动建目录', () => {
    const saved = { ...process.env };
    // 清掉可能影响结果的环境变量
    for (const k of ['DATA_DIR', 'BACKUP_DIR', 'TRIM_DATA_SHARE_PATHS', 'TRIM_PKGVAR', 'PORT', 'SHARE_PORT', 'TRIM_SERVICE_PORT', 'SOCKET_PATH', 'TRIM_APPDEST']) {
      delete process.env[k];
    }
    try {
      const env = loadEnv();
      assert.strictEqual(env.port, 5001);
      assert.strictEqual(env.sharePort, 9602);
      assert.strictEqual(env.gatewayPrefix, '/app/baby-growth');
      assert.strictEqual(env.isNas, false);
      assert.ok(env.dataDir.includes('.devdata'), 'dataDir 应回退到 .devdata');
      assert.ok(fs.existsSync(env.dataDir), '目录应自动创建');
      assert.ok(fs.existsSync(env.backupDir));
      assert.ok(env.dbFile.endsWith('baby.db'));
    } finally {
      Object.assign(process.env, saved);
    }
  });
});

describe('loadEnv NAS 环境变量', () => {
  test('TRIM_DATA_SHARE_PATHS 按 basename 匹配 photos/backups', () => {
    const saved = { ...process.env };
    const tmp = mkTestDir('env');
    // NAS 上为 POSIX 路径（冒号分隔与 Windows 盘符冲突，故测试模拟 Linux 环境）
    const photosDir = tmp.replace(/\\/g, '/') + '/vol1/@appshare/baby-growth/photos';
    const backupsDir = tmp.replace(/\\/g, '/') + '/vol1/@appshare/baby-growth/backups';
    process.env.TRIM_DATA_SHARE_PATHS = `${photosDir}:${backupsDir}`;
    process.env.TRIM_PKGVAR = path.join(tmp, 'var');
    process.env.TRIM_SERVICE_PORT = '9602';
    process.env.TRIM_APPDEST = '/var/apps/baby-growth/target';
    process.env.TRIM_APPNAME = 'baby-growth';
    process.env.TRIM_APPVER = '0.2.0';
    delete process.env.DATA_DIR;
    delete process.env.BACKUP_DIR;
    delete process.env.PORT;
    delete process.env.SHARE_PORT;
    delete process.env.SOCKET_PATH;

    try {
      const env = loadEnv();
      assert.strictEqual(env.dataDir.endsWith('/photos'), true, '应按 basename 匹配 photos');
      assert.strictEqual(env.backupDir.endsWith('/backups'), true, '应按 basename 匹配 backups');
      assert.strictEqual(env.sharePort, 9602, 'TRIM_SERVICE_PORT 应生效');
      assert.strictEqual(env.isNas, true, 'TRIM_APPDEST 存在视为 NAS 环境');
      assert.strictEqual(env.appVersion, '0.2.0');
    } finally {
      Object.assign(process.env, saved);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('DATA_DIR/BACKUP_DIR 显式传入时优先（cmd/main 已解析）', () => {
    const saved = { ...process.env };
    const tmp = mkTestDir('env2');
    process.env.DATA_DIR = path.join(tmp, 'p');
    process.env.BACKUP_DIR = path.join(tmp, 'b');
    delete process.env.TRIM_DATA_SHARE_PATHS;
    delete process.env.TRIM_APPDEST;
    delete process.env.TRIM_PKGVAR;
    try {
      const env = loadEnv();
      assert.strictEqual(env.dataDir, path.join(tmp, 'p'));
      assert.strictEqual(env.backupDir, path.join(tmp, 'b'));
    } finally {
      Object.assign(process.env, saved);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
