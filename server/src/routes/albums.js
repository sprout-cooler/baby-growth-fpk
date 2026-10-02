const express = require('express');
const { all, get, run } = require('../db/database');

/** 相册管理 */
module.exports = () => {
  const router = express.Router();

  router.get('/', (req, res) => {
    const { childId } = req.query;
    if (!childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const rows = all(
      `SELECT a.*, (
         SELECT COUNT(*) FROM photos p WHERE p.album_id = a.id
       ) AS photo_count
       FROM albums a WHERE a.child_id = ? ORDER BY a.sort_order, a.id`,
      [childId]
    );
    res.json({ code: 0, msg: '', data: rows });
  });

  router.post('/', (req, res) => {
    const b = req.body || {};
    if (!b.childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    if (!b.name || !String(b.name).trim()) return res.status(400).json({ code: 400, msg: 'name required' });
    const r = run('INSERT INTO albums (child_id, name, sort_order) VALUES (?,?,?)', [
      b.childId,
      String(b.name).trim(),
      parseInt(b.sort_order, 10) || 0,
    ]);
    res.json({ code: 0, msg: '', data: get('SELECT * FROM albums WHERE id = ?', [r.lastId]) });
  });

  router.put('/:id', (req, res) => {
    const a = get('SELECT * FROM albums WHERE id = ?', [req.params.id]);
    if (!a) return res.status(404).json({ code: 404, msg: 'album not found' });
    const b = req.body || {};
    let cover = a.cover_photo_id;
    if (b.coverPhotoId !== undefined) {
      cover = b.coverPhotoId ? parseInt(b.coverPhotoId, 10) : null;
      if (cover) {
        const ok = get('SELECT id FROM photos WHERE id = ? AND album_id = ?', [cover, a.id]);
        if (!ok) cover = a.cover_photo_id;
      }
    }
    run('UPDATE albums SET name=?, cover_photo_id=?, sort_order=? WHERE id=?', [
      b.name !== undefined ? String(b.name).trim() : a.name,
      cover,
      b.sort_order !== undefined ? parseInt(b.sort_order, 10) || 0 : a.sort_order,
      a.id,
    ]);
    res.json({ code: 0, msg: '', data: get('SELECT * FROM albums WHERE id = ?', [a.id]) });
  });

  // 删除相册：照片 album_id 置空（SET NULL），照片本身不删
  router.delete('/:id', (req, res) => {
    const a = get('SELECT id FROM albums WHERE id = ?', [req.params.id]);
    if (!a) return res.status(404).json({ code: 404, msg: 'album not found' });
    run('DELETE FROM albums WHERE id = ?', [a.id]);
    res.json({ code: 0, msg: '', data: { id: a.id } });
  });

  return router;
};
