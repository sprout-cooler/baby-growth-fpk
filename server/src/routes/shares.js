const express = require('express');
const crypto = require('crypto');
const { all, get, run } = require('../db/database');

/** 亲友分享 token 管理 */
module.exports = (env) => {
  const router = express.Router();

  router.get('/', (req, res) => {
    const { childId } = req.query;
    if (!childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const rows = all(
      'SELECT id, token, child_id, created_by, note, expires_at, revoked, view_count, last_viewed_at, created_at FROM share_tokens WHERE child_id = ? ORDER BY id DESC',
      [childId]
    );
    res.json({
      code: 0,
      msg: '',
      data: { items: rows, sharePort: env.sharePort, isNas: env.isNas },
    });
  });

  router.post('/', (req, res) => {
    const b = req.body || {};
    if (!b.childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const child = get('SELECT id FROM children WHERE id = ?', [b.childId]);
    if (!child) return res.status(404).json({ code: 404, msg: 'child not found' });
    let expiresAt = null;
    if (b.expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(b.expiresAt)) {
      expiresAt = b.expiresAt + 'T23:59:59';
    }
    const token = crypto.randomBytes(24).toString('hex');
    const r = run(
      'INSERT INTO share_tokens (token, child_id, created_by, note, expires_at) VALUES (?,?,?,?,?)',
      [token, b.childId, req.user && req.user.uid ? String(req.user.uid) : '', b.note || '', expiresAt]
    );
    res.json({
      code: 0,
      msg: '',
      data: { ...get('SELECT * FROM share_tokens WHERE id = ?', [r.lastId]), sharePort: env.sharePort },
    });
  });

  // 更新：撤销/恢复、改备注、改过期
  router.put('/:id', (req, res) => {
    const row = get('SELECT * FROM share_tokens WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ code: 404, msg: 'share not found' });
    const b = req.body || {};
    let expiresAt = row.expires_at;
    if (b.expiresAt !== undefined) {
      expiresAt = b.expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(b.expiresAt) ? b.expiresAt + 'T23:59:59' : null;
    }
    run('UPDATE share_tokens SET revoked=?, note=?, expires_at=? WHERE id=?', [
      b.revoked !== undefined ? (b.revoked ? 1 : 0) : row.revoked,
      b.note !== undefined ? b.note : row.note,
      expiresAt,
      row.id,
    ]);
    res.json({ code: 0, msg: '', data: get('SELECT * FROM share_tokens WHERE id = ?', [row.id]) });
  });

  router.delete('/:id', (req, res) => {
    const row = get('SELECT id FROM share_tokens WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ code: 404, msg: 'share not found' });
    run('DELETE FROM share_tokens WHERE id = ?', [row.id]);
    res.json({ code: 0, msg: '', data: { id: row.id } });
  });

  return router;
};
