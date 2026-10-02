const express = require('express');
const path = require('path');
const { all, get, run } = require('../db/database');
const { writeFile, removeFile } = require('../services/file-storage');

/** 子女档案 CRUD（含头像上传） */
module.exports = (env) => {
  const router = express.Router();

  // 列表（含各子女统计摘要）
  router.get('/', (req, res) => {
    const rows = all('SELECT * FROM children ORDER BY sort_order, id');
    for (const c of rows) {
      c.event_count = get('SELECT COUNT(*) AS c FROM events WHERE child_id = ?', [c.id]).c;
      c.photo_count = get('SELECT COUNT(*) AS c FROM photos WHERE child_id = ?', [c.id]).c;
    }
    res.json({ code: 0, msg: '', data: rows });
  });

  // 创建（支持 multipart 头像）
  router.post('/', uploadAvatar().single('avatar'), (req, res) => {
    const b = req.body || {};
    if (!b.name || !b.name.trim()) return res.status(400).json({ code: 400, msg: 'name required' });
    if (!b.birthday || !/^\d{4}-\d{2}-\d{2}$/.test(b.birthday)) {
      return res.status(400).json({ code: 400, msg: 'birthday required (YYYY-MM-DD)' });
    }
    const gender = b.gender === 'female' ? 'female' : 'male';
    let avatarThumb = '';
    if (req.file) {
      avatarThumb = writeFile(env.dataDir, require('fs').readFileSync(req.file.path), req.file.originalname, 'avatar_');
      removeTemp(req.file);
    }
    const r = run(
      `INSERT INTO children (name, gender, birthday, blood_type, height_baseline, weight_baseline, avatar_thumb, note, sort_order)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        b.name.trim(),
        gender,
        b.birthday,
        b.blood_type || '',
        numOrNull(b.height_baseline),
        numOrNull(b.weight_baseline),
        avatarThumb,
        b.note || '',
        parseInt(b.sort_order, 10) || 0,
      ]
    );
    res.json({ code: 0, msg: '', data: get('SELECT * FROM children WHERE id = ?', [r.lastId]) });
  });

  // 编辑
  router.put('/:id', uploadAvatar().single('avatar'), (req, res) => {
    const id = req.params.id;
    const old = get('SELECT * FROM children WHERE id = ?', [id]);
    if (!old) return res.status(404).json({ code: 404, msg: 'child not found' });
    const b = req.body || {};
    const gender = b.gender === 'female' ? 'female' : 'male';
    let avatarThumb = old.avatar_thumb;
    if (req.file) {
      if (avatarThumb) removeFile(env.dataDir, avatarThumb);
      avatarThumb = writeFile(env.dataDir, require('fs').readFileSync(req.file.path), req.file.originalname, 'avatar_');
      removeTemp(req.file);
    }
    run(
      `UPDATE children SET name=?, gender=?, birthday=?, blood_type=?, height_baseline=?, weight_baseline=?,
        avatar_thumb=?, note=?, sort_order=?, updated_at=datetime('now','localtime') WHERE id=?`,
      [
        b.name !== undefined ? b.name.trim() : old.name,
        b.gender !== undefined ? gender : old.gender,
        b.birthday || old.birthday,
        b.blood_type !== undefined ? b.blood_type : old.blood_type,
        b.height_baseline !== undefined ? numOrNull(b.height_baseline) : old.height_baseline,
        b.weight_baseline !== undefined ? numOrNull(b.weight_baseline) : old.weight_baseline,
        avatarThumb,
        b.note !== undefined ? b.note : old.note,
        b.sort_order !== undefined ? parseInt(b.sort_order, 10) || 0 : old.sort_order,
        id,
      ]
    );
    res.json({ code: 0, msg: '', data: get('SELECT * FROM children WHERE id = ?', [id]) });
  });

  // 删除（级联删除事件/照片/曲线等；磁盘文件由 photos 删除逻辑处理不到的这里兜底清理）
  router.delete('/:id', (req, res) => {
    const id = req.params.id;
    const old = get('SELECT * FROM children WHERE id = ?', [id]);
    if (!old) return res.status(404).json({ code: 404, msg: 'child not found' });
    // 先收集媒体文件再级联删除
    const photoFiles = all('SELECT filename, thumb_filename FROM photos WHERE child_id = ?', [id]);
    const attFiles = all(
      'SELECT a.filename FROM attachments a JOIN events e ON a.event_id = e.id WHERE e.child_id = ?',
      [id]
    );
    run('DELETE FROM children WHERE id = ?', [id]);
    for (const p of photoFiles) {
      removeFile(env.dataDir, p.filename);
      removeFile(env.dataDir, p.thumb_filename);
    }
    for (const a of attFiles) removeFile(env.dataDir, a.filename);
    if (old.avatar_thumb) removeFile(env.dataDir, old.avatar_thumb);
    res.json({ code: 0, msg: '', data: { id: Number(id) } });
  });

  // 头像文件
  router.get('/:id/avatar', (req, res) => {
    const c = get('SELECT avatar_thumb FROM children WHERE id = ?', [req.params.id]);
    if (!c || !c.avatar_thumb) return res.status(404).json({ code: 404, msg: 'no avatar' });
    sendMediaFile(res, env.dataDir, c.avatar_thumb);
  });

  return router;
};

function uploadAvatar() {
  const multer = require('multer');
  const os = require('os');
  return multer({ dest: os.tmpdir(), limits: { fileSize: 5 * 1024 * 1024 } });
}

function removeTemp(file) {
  try {
    require('fs').unlinkSync(file.path);
  } catch (e) {
    /* ignore */
  }
}

function numOrNull(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

function sendMediaFile(res, dir, filename) {
  const { readFile } = require('../services/file-storage');
  const f = readFile(dir, filename);
  if (!f) return res.status(404).json({ code: 404, msg: 'file not found' });
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  require('fs').createReadStream(f.full).pipe(res);
}
