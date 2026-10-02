const express = require('express');
const multer = require('multer');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { all, get, run } = require('../db/database');
const { writeFile, removeFile, readFile } = require('../services/file-storage');

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_BATCH = 10;

/** 照片：批量上传、分页筛选、编辑、删除、文件服务 */
module.exports = (env) => {
  const router = express.Router();
  const upload = multer({
    dest: os.tmpdir(),
    limits: { fileSize: 30 * 1024 * 1024, files: MAX_BATCH * 2 },
  });

  // 批量上传：multipart 字段 original_0/thumb_0, original_1/thumb_1... + meta_N(JSON)
  router.post('/batch', upload.fields([{ name: 'originals' }, { name: 'thumbs' }]), (req, res) => {
    const b = req.body || {};
    const childId = b.childId;
    if (!childId) return cleanupAndFail(res, 400, 'childId required', req.files);
    const originals = (req.files && req.files.originals) || [];
    const thumbs = (req.files && req.files.thumbs) || [];
    if (!originals.length) return cleanupAndFail(res, 400, 'no files', req.files);
    if (originals.length > MAX_BATCH) return cleanupAndFail(res, 400, `max ${MAX_BATCH} per batch`, req.files);

    let metas = [];
    try {
      metas = JSON.parse(b.metas || '[]');
    } catch (e) {
      return cleanupAndFail(res, 400, 'invalid metas', req.files);
    }

    // 相册名校验（可选）
    let albumId = null;
    if (b.albumId) {
      const album = get('SELECT id FROM albums WHERE id = ? AND child_id = ?', [b.albumId, childId]);
      if (album) albumId = album.id;
    }

    const saved = [];
    for (let i = 0; i < originals.length; i++) {
      const orig = originals[i];
      const thumb = thumbs[i];
      if (!ALLOWED_MIME.includes(orig.mimetype)) continue;
      const meta = metas[i] || {};
      const origBuf = fs.readFileSync(orig.path);
      const filename = writeFile(env.dataDir, origBuf, orig.originalname, 'p_');
      let thumbFilename = filename; // 无缩略图时回退为原图
      if (thumb) {
        thumbFilename = writeFile(env.dataDir, fs.readFileSync(thumb.path), thumb.originalname, 't_');
      }
      const eventId = meta.eventId ? parseInt(meta.eventId, 10) : null;
      const r = run(
        `INSERT INTO photos (child_id, album_id, event_id, filename, thumb_filename, shot_at, width, height, size, mime, tags, note)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          childId,
          albumId,
          eventId,
          filename,
          thumbFilename,
          meta.shotAt || '',
          parseInt(meta.width, 10) || 0,
          parseInt(meta.height, 10) || 0,
          origBuf.length,
          orig.mimetype,
          JSON.stringify(Array.isArray(meta.tags) ? meta.tags : []),
          meta.note || '',
        ]
      );
      saved.push(get('SELECT * FROM photos WHERE id = ?', [r.lastId]));
    }
    cleanupTemp(req.files);
    res.json({ code: 0, msg: '', data: { saved: saved.length, items: saved } });
  });

  // 列表：分页筛选
  router.get('/', (req, res) => {
    const { childId, albumId, tag, dateFrom, dateTo, eventId, page, pageSize, unassigned } = req.query;
    if (!childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const size = Math.min(parseInt(pageSize, 10) || 30, 60);
    const pageNo = Math.max(parseInt(page, 10) || 1, 1);

    const where = ['child_id = ?'];
    const params = [childId];
    if (albumId === 'none' || unassigned === '1') {
      where.push('album_id IS NULL');
    } else if (albumId) {
      where.push('album_id = ?');
      params.push(parseInt(albumId, 10));
    }
    if (eventId) {
      where.push('event_id = ?');
      params.push(parseInt(eventId, 10));
    }
    if (tag) {
      where.push('EXISTS (SELECT 1 FROM json_each(photos.tags) WHERE json_each.value = ?)');
      params.push(tag);
    }
    if (dateFrom) {
      where.push("COALESCE(NULLIF(shot_at,''), created_at) >= ?");
      params.push(dateFrom);
    }
    if (dateTo) {
      where.push("COALESCE(NULLIF(shot_at,''), created_at) <= ?");
      params.push(dateTo + 'T23:59:59');
    }

    const total = get(`SELECT COUNT(*) AS c FROM photos WHERE ${where.join(' AND ')}`, params).c;
    const items = all(
      `SELECT id, child_id, album_id, event_id, thumb_filename, filename, shot_at, width, height, size, mime, tags, note, created_at
       FROM photos WHERE ${where.join(' AND ')}
       ORDER BY COALESCE(NULLIF(shot_at,''), created_at) DESC, id DESC
       LIMIT ? OFFSET ?`,
      [...params, size, (pageNo - 1) * size]
    );
    for (const p of items) p.tags = safeParseArray(p.tags);
    res.json({ code: 0, msg: '', data: { items, total, page: pageNo, pageSize: size, hasMore: pageNo * size < total } });
  });

  // 文件服务（immutable 缓存）——注册在 /:id 之前
  router.get('/file/:id/:variant(original|thumb)', (req, res) => {
    const p = get('SELECT filename, thumb_filename, mime FROM photos WHERE id = ?', [req.params.id]);
    if (!p) return res.status(404).json({ code: 404, msg: 'photo not found' });
    const filename = req.params.variant === 'thumb' ? p.thumb_filename : p.filename;
    const f = readFile(env.dataDir, filename);
    if (!f) return res.status(404).json({ code: 404, msg: 'file not found' });
    res.setHeader('Content-Type', f.mime);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(f.full).pipe(res);
  });

  // 编辑（改相册/标签/拍摄时间/关联事件/备注）
  router.patch('/:id', (req, res) => {
    const p = get('SELECT * FROM photos WHERE id = ?', [req.params.id]);
    if (!p) return res.status(404).json({ code: 404, msg: 'photo not found' });
    const b = req.body || {};
    let albumId = p.album_id;
    if (b.albumId !== undefined) {
      if (b.albumId === null || b.albumId === '' || b.albumId === 'none') {
        albumId = null;
      } else {
        const album = get('SELECT id FROM albums WHERE id = ? AND child_id = ?', [b.albumId, p.child_id]);
        albumId = album ? album.id : null;
      }
    }
    let eventId = p.event_id;
    if (b.eventId !== undefined) {
      eventId = b.eventId ? parseInt(b.eventId, 10) : null;
    }
    run(
      `UPDATE photos SET album_id=?, event_id=?, shot_at=?, tags=?, note=? WHERE id=?`,
      [
        albumId,
        eventId,
        b.shotAt !== undefined ? b.shotAt : p.shot_at,
        b.tags !== undefined ? JSON.stringify(Array.isArray(b.tags) ? b.tags : safeParseArray(p.tags)) : p.tags,
        b.note !== undefined ? b.note : p.note,
        p.id,
      ]
    );
    res.json({ code: 0, msg: '', data: get('SELECT * FROM photos WHERE id = ?', [p.id]) });
  });

  // 批量删除（含磁盘清理；封面引用清理）
  router.post('/batch-delete', (req, res) => {
    const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids.map(Number).filter(Number.isFinite) : [];
    if (!ids.length) return res.status(400).json({ code: 400, msg: 'ids required' });
    const placeholders = ids.map(() => '?').join(',');
    const rows = all(`SELECT * FROM photos WHERE id IN (${placeholders})`, ids);
    for (const p of rows) {
      removeFile(env.dataDir, p.filename);
      if (p.thumb_filename !== p.filename) removeFile(env.dataDir, p.thumb_filename);
      run('UPDATE albums SET cover_photo_id = NULL WHERE cover_photo_id = ?', [p.id]);
    }
    run(`DELETE FROM photos WHERE id IN (${placeholders})`, ids);
    res.json({ code: 0, msg: '', data: { deleted: rows.length } });
  });

  return router;
};

function cleanupTemp(files) {
  const groups = files ? Object.values(files) : [];
  for (const group of groups) {
    for (const f of group) {
      try {
        fs.unlinkSync(f.path);
      } catch (e) {
        /* ignore */
      }
    }
  }
}

function cleanupAndFail(res, code, msg, files) {
  cleanupTemp(files);
  return res.status(code).json({ code, msg });
}

function safeParseArray(s) {
  try {
    const v = JSON.parse(s || '[]');
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
}
