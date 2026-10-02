const express = require('express');
const { all, get } = require('../db/database');
const { shareAuth } = require('../middleware/share-auth');
const { readFile } = require('../services/file-storage');
const fs = require('fs');

/** 分享侧只读 API（独立端口，token 鉴权，全部挂 /api/share/:token/*） */
module.exports = (env) => {
  const router = express.Router();
  router.use('/:token', (req, res, next) => shareAuth(req, res, next));

  // 分享信息
  router.get('/:token/info', (req, res) => {
    const child = get(
      'SELECT id, name, gender, birthday, avatar_thumb FROM children WHERE id = ?',
      [req.share.child_id]
    );
    if (!child) return res.status(404).json({ code: 404, msg: 'child not found' });
    res.json({
      code: 0,
      msg: '',
      data: {
        child,
        expiresAt: req.share.expires_at,
        note: req.share.note,
      },
    });
  });

  // 分享内头像
  router.get('/:token/avatar', (req, res) => {
    const child = get('SELECT avatar_thumb FROM children WHERE id = ?', [req.share.child_id]);
    if (!child || !child.avatar_thumb) return res.status(404).json({ code: 404, msg: 'no avatar' });
    const f = readFile(env.dataDir, child.avatar_thumb);
    if (!f) return res.status(404).json({ code: 404, msg: 'file not found' });
    res.setHeader('Content-Type', f.mime);
    res.setHeader('Cache-Control', 'private, max-age=300');
    fs.createReadStream(f.full).pipe(res);
  });

  // 时间轴（只读）
  router.get('/:token/events', (req, res) => {
    const pageSize = Math.min(parseInt(req.query.limit, 10) || 20, 50);
    const cursor = parseInt(req.query.cursor, 10) || 0;
    const where = ['child_id = ?'];
    const params = [req.share.child_id];
    if (cursor) {
      where.push('id < ?');
      params.push(cursor);
    }
    const rows = all(
      `SELECT id, title, content, event_date, category, tags, created_at FROM events
       WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ?`,
      [...params, pageSize + 1]
    );
    const hasMore = rows.length > pageSize;
    const items = rows.slice(0, pageSize);
    for (const ev of items) {
      try {
        ev.tags = JSON.parse(ev.tags || '[]');
      } catch (e) {
        ev.tags = [];
      }
      ev.photos = all(
        'SELECT id, thumb_filename FROM photos WHERE event_id = ? ORDER BY id LIMIT 9',
        [ev.id]
      );
      ev.attachments = all(
        'SELECT id, kind, mime, duration FROM attachments WHERE event_id = ?',
        [ev.id]
      );
    }
    res.json({
      code: 0,
      msg: '',
      data: { items, nextCursor: hasMore ? String(items[items.length - 1].id) : null, hasMore },
    });
  });

  // 照片（只读）
  router.get('/:token/photos', (req, res) => {
    const size = Math.min(parseInt(req.query.pageSize, 10) || 30, 60);
    const pageNo = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const total = get('SELECT COUNT(*) AS c FROM photos WHERE child_id = ?', [req.share.child_id]).c;
    const items = all(
      `SELECT id, thumb_filename, shot_at, note FROM photos WHERE child_id = ?
       ORDER BY COALESCE(NULLIF(shot_at,''), created_at) DESC, id DESC LIMIT ? OFFSET ?`,
      [req.share.child_id, size, (pageNo - 1) * size]
    );
    res.json({ code: 0, msg: '', data: { items, total, page: pageNo, hasMore: pageNo * size < total } });
  });

  // 分享内文件服务（校验照片归属）
  router.get('/:token/photos/:photoId/:variant(original|thumb)', (req, res) => {
    const p = get('SELECT filename, thumb_filename, mime FROM photos WHERE id = ? AND child_id = ?', [
      req.params.photoId,
      req.share.child_id,
    ]);
    if (!p) return res.status(404).json({ code: 404, msg: 'photo not found' });
    const filename = req.params.variant === 'thumb' ? p.thumb_filename : p.filename;
    const f = readFile(env.dataDir, filename);
    if (!f) return res.status(404).json({ code: 404, msg: 'file not found' });
    res.setHeader('Content-Type', f.mime);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    fs.createReadStream(f.full).pipe(res);
  });

  // 录音文件（只读播放）
  router.get('/:token/attachments/:attId/file', (req, res) => {
    const att = get(
      `SELECT a.filename, a.mime FROM attachments a JOIN events e ON a.event_id = e.id
       WHERE a.id = ? AND e.child_id = ?`,
      [req.params.attId, req.share.child_id]
    );
    if (!att) return res.status(404).json({ code: 404, msg: 'attachment not found' });
    const f = readFile(env.dataDir, att.filename);
    if (!f) return res.status(404).json({ code: 404, msg: 'file not found' });
    res.setHeader('Content-Type', att.mime || f.mime);
    fs.createReadStream(f.full).pipe(res);
  });

  // 成长曲线数据
  router.get('/:token/growth', (req, res) => {
    const rows = all(
      'SELECT measure_date, height_cm, weight_kg, head_cm FROM growth_records WHERE child_id = ? ORDER BY measure_date',
      [req.share.child_id]
    );
    res.json({ code: 0, msg: '', data: rows });
  });

  // 已完成里程碑
  router.get('/:token/milestones', (req, res) => {
    const rows = all(
      'SELECT milestone_key, done_date, note FROM milestone_records WHERE child_id = ? ORDER BY done_date',
      [req.share.child_id]
    );
    res.json({ code: 0, msg: '', data: rows });
  });

  return router;
};
