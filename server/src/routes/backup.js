const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const os = require('os');
const AdmZip = require('adm-zip');
const { all, get, exportDb, flushSync, replaceDb } = require('../db/database');
const { dirSize, dirCount } = require('../services/file-storage');

/**
 * 备份与恢复：
 * 导出 = baby.db + photos/（含缩略图、录音、头像）+ meta.json → zip（落 backups 共享目录）
 * 导入 = 上传 zip → 校验 → 旧数据自动留副本 → 替换 db 与媒体文件
 */
module.exports = (env) => {
  const router = express.Router();
  const upload = multer({ dest: os.tmpdir(), limits: { fileSize: 2 * 1024 * 1024 * 1024 } });

  // 备份信息
  router.get('/info', (req, res) => {
    res.json({
      code: 0,
      msg: '',
      data: {
        dbSize: fs.existsSync(env.dbFile) ? fs.statSync(env.dbFile).size : 0,
        mediaSize: dirSize(env.dataDir),
        mediaCount: dirCount(env.dataDir),
        backupDir: env.backupDir,
        counts: {
          children: get('SELECT COUNT(*) AS c FROM children').c,
          events: get('SELECT COUNT(*) AS c FROM events').c,
          photos: get('SELECT COUNT(*) AS c FROM photos').c,
          growth: get('SELECT COUNT(*) AS c FROM growth_records').c,
          shares: get('SELECT COUNT(*) AS c FROM share_tokens').c,
        },
      },
    });
  });

  // 导出备份 zip
  router.get('/export', (req, res) => {
    flushSync();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const zipName = `baby-growth-backup-${stamp}.zip`;
    const zipPath = path.join(env.backupDir, zipName);

    const zip = new AdmZip();
    zip.addFile('baby.db', exportDb());
    zip.addFile(
      'meta.json',
      Buffer.from(
        JSON.stringify({ app: 'baby-growth', exportedAt: new Date().toISOString(), version: 1 }, null, 2)
      )
    );
    // 媒体目录打包
    if (fs.existsSync(env.dataDir)) {
      for (const name of fs.readdirSync(env.dataDir)) {
        const full = path.join(env.dataDir, name);
        const st = fs.statSync(full);
        if (st.isFile()) {
          zip.addLocalFile(full, 'media', name);
        }
      }
    }
    zip.writeZip(zipPath);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);
    fs.createReadStream(zipPath).pipe(res);
  });

  // 导入恢复（替换式；导入前自动把当前数据留一份副本 zip 到 backups）
  router.post('/import', upload.single('backup'), async (req, res) => {
    if (!req.file) return res.status(400).json({ code: 400, msg: 'backup zip required' });
    try {
      const zip = new AdmZip(req.file.path);
      const dbEntry = zip.getEntry('baby.db');
      if (!dbEntry) throw new Error('备份包缺少 baby.db');
      const metaEntry = zip.getEntry('meta.json');
      if (metaEntry) {
        JSON.parse(metaEntry.getData().toString('utf8'));
      }
      const newDbBuf = dbEntry.getData();

      // 1. 当前数据先落盘并留副本
      flushSync();
      if (fs.existsSync(env.dbFile)) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const backup = new AdmZip();
        backup.addFile('baby.db', fs.readFileSync(env.dbFile));
        backup.writeZip(path.join(env.backupDir, `pre-restore-${stamp}.zip`));
      }

      // 2. 校验新 db 可打开（用 replaceDb 前先试导入到 sql.js）
      const initSqlJs = require('sql.js');
      const SQL = await initSqlJs({ locateFile: (f) => require.resolve('sql.js/dist/' + f) });
      const test = new SQL.Database(newDbBuf);
      const check = test.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='children'");
      test.close();
      if (!check.length) throw new Error('无效的备份文件');

      // 3. 替换 db
      await replaceDb(newDbBuf);

      // 4. 替换媒体文件：先清空 dataDir 再解压 media/
      const mediaEntries = zip.getEntries().filter((e) => e.entryName.startsWith('media/'));
      if (mediaEntries.length) {
        // 旧媒体留副本目录
        const oldMediaBackup = path.join(env.backupDir, `media-pre-restore-${stamp}`);
        if (!fs.existsSync(oldMediaBackup)) {
          fs.mkdirSync(oldMediaBackup, { recursive: true });
          for (const name of fs.readdirSync(env.dataDir)) {
            const src = path.join(env.dataDir, name);
            if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(oldMediaBackup, name));
          }
        }
        for (const name of fs.readdirSync(env.dataDir)) {
          const f = path.join(env.dataDir, name);
          if (fs.statSync(f).isFile()) fs.unlinkSync(f);
        }
        for (const entry of mediaEntries) {
          const name = path.basename(entry.entryName);
          fs.writeFileSync(path.join(env.dataDir, name), entry.getData());
        }
      }

      try {
        fs.unlinkSync(req.file.path);
      } catch (e) {
        /* ignore */
      }
      res.json({ code: 0, msg: '恢复完成', data: { restored: true } });
    } catch (e) {
      try {
        if (req.file) fs.unlinkSync(req.file.path);
      } catch (e2) {
        /* ignore */
      }
      res.status(400).json({ code: 400, msg: '导入失败：' + e.message });
    }
  });

  return router;
};
