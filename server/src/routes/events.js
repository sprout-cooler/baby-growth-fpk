const express = require('express');
const { all, get, run } = require('../db/database');

const CATEGORIES = ['growth', 'health', 'first_time', 'travel', 'funny', 'other'];

/** 时间轴事件：游标分页 + 多条件筛选 + CRUD */
module.exports = () => {
  const router = express.Router();

  // 列表（含每条事件的照片与附件摘要）
  router.get('/', (req, res) => {
    const { childId, cursor, limit, category, tag, dateFrom, dateTo, keyword } = req.query;
    if (!childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const pageSize = Math.min(parseInt(limit, 10) || 20, 50);

    const where = ['e.child_id = ?'];
    const params = [childId];
    if (cursor) {
      where.push('e.id < ?');
      params.push(parseInt(cursor, 10));
    }
    if (category && CATEGORIES.includes(category)) {
      where.push('e.category = ?');
      params.push(category);
    }
    if (tag) {
      where.push("EXISTS (SELECT 1 FROM json_each(e.tags) WHERE json_each.value = ?)");
      params.push(tag);
    }
    if (dateFrom) {
      where.push('e.event_date >= ?');
      params.push(dateFrom);
    }
    if (dateTo) {
      where.push('e.event_date <= ?');
      params.push(dateTo);
    }
    if (keyword) {
      where.push('(e.title LIKE ? OR e.content LIKE ?)');
      params.push(`%${keyword}%`, `%${keyword}%`);
    }

    const rows = all(
      `SELECT e.* FROM events e WHERE ${where.join(' AND ')}
       ORDER BY e.id DESC LIMIT ?`,
      [...params, pageSize + 1]
    );
    const hasMore = rows.length > pageSize;
    const items = rows.slice(0, pageSize);
    for (const ev of items) {
      ev.tags = safeParseArray(ev.tags);
      ev.photos = all(
        'SELECT id, thumb_filename, shot_at FROM photos WHERE event_id = ? ORDER BY id LIMIT 9',
        [ev.id]
      );
      ev.attachments = all(
        'SELECT id, kind, mime, duration, filename FROM attachments WHERE event_id = ?',
        [ev.id]
      );
    }
    res.json({
      code: 0,
      msg: '',
      data: { items, nextCursor: hasMore ? String(items[items.length - 1].id) : null, hasMore },
    });
  });

  // 全部标签（筛选器用）——必须注册在 /:id 之前
  router.get('/meta/tags', (req, res) => {
    if (!req.query.childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const rows = all('SELECT DISTINCT json_each.value AS tag FROM events, json_each(events.tags) WHERE events.child_id = ? ORDER BY tag', [
      req.query.childId,
    ]);
    res.json({ code: 0, msg: '', data: rows.map((r) => r.tag) });
  });

  // 单条详情
  router.get('/:id', (req, res) => {
    const ev = get('SELECT * FROM events WHERE id = ?', [req.params.id]);
    if (!ev) return res.status(404).json({ code: 404, msg: 'event not found' });
    ev.tags = safeParseArray(ev.tags);
    ev.photos = all('SELECT id, thumb_filename, shot_at, note FROM photos WHERE event_id = ?', [ev.id]);
    ev.attachments = all('SELECT id, kind, mime, size, duration, filename FROM attachments WHERE event_id = ?', [ev.id]);
    res.json({ code: 0, msg: '', data: ev });
  });

  // 创建
  router.post('/', (req, res) => {
    const b = req.body || {};
    if (!b.childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    if (!b.title || !String(b.title).trim()) return res.status(400).json({ code: 400, msg: 'title required' });
    if (!b.eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(b.eventDate)) {
      return res.status(400).json({ code: 400, msg: 'eventDate required (YYYY-MM-DD)' });
    }
    const category = CATEGORIES.includes(b.category) ? b.category : 'other';
    const r = run(
      `INSERT INTO events (child_id, title, content, event_date, category, tags, milestone_key, template_key, created_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        b.childId,
        String(b.title).trim(),
        b.content || '',
        b.eventDate,
        category,
        JSON.stringify(Array.isArray(b.tags) ? b.tags : []),
        b.milestoneKey || '',
        b.templateKey || '',
        req.user && req.user.uid ? String(req.user.uid) : '',
      ]
    );
    res.json({ code: 0, msg: '', data: get('SELECT * FROM events WHERE id = ?', [r.lastId]) });
  });

  // 更新
  router.put('/:id', (req, res) => {
    const ev = get('SELECT * FROM events WHERE id = ?', [req.params.id]);
    if (!ev) return res.status(404).json({ code: 404, msg: 'event not found' });
    const b = req.body || {};
    run(
      `UPDATE events SET title=?, content=?, event_date=?, category=?, tags=?, updated_at=datetime('now','localtime')
       WHERE id=?`,
      [
        b.title !== undefined ? String(b.title).trim() : ev.title,
        b.content !== undefined ? b.content : ev.content,
        b.eventDate || ev.event_date,
        b.category !== undefined && CATEGORIES.includes(b.category) ? b.category : ev.category,
        b.tags !== undefined ? JSON.stringify(Array.isArray(b.tags) ? b.tags : safeParseArray(ev.tags)) : ev.tags,
        ev.id,
      ]
    );
    res.json({ code: 0, msg: '', data: get('SELECT * FROM events WHERE id = ?', [ev.id]) });
  });

  // 删除
  router.delete('/:id', (req, res) => {
    const ev = get('SELECT id FROM events WHERE id = ?', [req.params.id]);
    if (!ev) return res.status(404).json({ code: 404, msg: 'event not found' });
    run('DELETE FROM events WHERE id = ?', [ev.id]);
    res.json({ code: 0, msg: '', data: { id: ev.id } });
  });

  return router;
};

function safeParseArray(s) {
  try {
    const v = JSON.parse(s || '[]');
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
}
