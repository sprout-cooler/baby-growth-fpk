const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { mkTestDir, rmTestDir } = require('./helper');

/** 自动定时备份单元测试：配置解析、保留策略清理 */
const { parseOptions } = require('../src/services/auto-backup');
const { pruneAutoBackups } = require('../src/services/backup-service');

describe('parseOptions 配置解析', () => {
  test('默认值：开启、3 点、保留 7 份', () => {
    const saved = { ...process.env };
    delete process.env.AUTO_BACKUP;
    delete process.env.AUTO_BACKUP_HOUR;
    delete process.env.AUTO_BACKUP_KEEP;
    try {
      const o = parseOptions({});
      assert.deepStrictEqual(o, { enabled: true, hour: 3, keep: 7 });
    } finally {
      Object.assign(process.env, saved);
    }
  });

  test('环境变量覆盖且数值被钳制到合法范围', () => {
    const saved = { ...process.env };
    process.env.AUTO_BACKUP = '0';
    process.env.AUTO_BACKUP_HOUR = '25'; // 越界 → 钳制为 23
    process.env.AUTO_BACKUP_KEEP = '-1'; // 越界 → 钳制为 1
    try {
      const o = parseOptions({});
      assert.deepStrictEqual(o, { enabled: false, hour: 23, keep: 1 });
    } finally {
      Object.assign(process.env, saved);
    }
  });
});

describe('pruneAutoBackups 保留策略', () => {
  test('仅清理 baby-growth-auto-*.zip，保留最近 N 份', () => {
    const dir = mkTestDir('prune');
    try {
      // 造 5 份自动备份（时间错开）+ 2 份手动备份 + 1 个无关文件
      for (let i = 0; i < 5; i++) {
        const f = path.join(dir, `baby-growth-auto-2026-01-0${i + 1}T03-00-00.zip`);
        fs.writeFileSync(f, 'x');
        fs.utimesSync(f, new Date(Date.now() - i * 86400000), new Date(Date.now() - i * 86400000));
      }
      fs.writeFileSync(path.join(dir, 'baby-growth-backup-manual.zip'), 'x');
      fs.writeFileSync(path.join(dir, 'other.txt'), 'x');

      const removed = pruneAutoBackups({ backupDir: dir }, 3);
      // 最新的 3 份保留，较旧的 2 份删除
      assert.strictEqual(removed.length, 2);
      const rest = fs.readdirSync(dir).filter((f) => f.startsWith('baby-growth-auto-'));
      assert.strictEqual(rest.length, 3);
      // 手动备份与无关文件不受影响
      assert.ok(fs.existsSync(path.join(dir, 'baby-growth-backup-manual.zip')));
      assert.ok(fs.existsSync(path.join(dir, 'other.txt')));
    } finally {
      rmTestDir(dir);
    }
  });

  test('不足 keep 份时不删除任何文件', () => {
    const dir = mkTestDir('prune2');
    try {
      fs.writeFileSync(path.join(dir, 'baby-growth-auto-a.zip'), 'x');
      const removed = pruneAutoBackups({ backupDir: dir }, 7);
      assert.strictEqual(removed.length, 0);
      assert.strictEqual(fs.readdirSync(dir).length, 1);
    } finally {
      rmTestDir(dir);
    }
  });
});
