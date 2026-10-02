const express = require('express');
const { all, get, run } = require('../db/database');

/** 成长测量记录：身高/体重/头围 */
module.exports = () => {
  const router = express.Router();

  router.get('/records', (req, res) => {
    const { childId } = req.query;
    if (!childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const rows = all(
      'SELECT * FROM growth_records WHERE child_id = ? ORDER BY measure_date',
      [childId]
    );
    res.json({ code: 0, msg: '', data: rows });
  });

  // 创建/更新（同日 upsert）
  router.post('/records', (req, res) => {
    const b = req.body || {};
    if (!b.childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    if (!b.measureDate || !/^\d{4}-\d{2}-\d{2}$/.test(b.measureDate)) {
      return res.status(400).json({ code: 400, msg: 'measureDate required (YYYY-MM-DD)' });
    }
    const hasAny =
      num(b.heightCm) !== null || num(b.weightKg) !== null || num(b.headCm) !== null;
    if (!hasAny) return res.status(400).json({ code: 400, msg: 'at least one metric required' });

    const existing = get('SELECT id FROM growth_records WHERE child_id = ? AND measure_date = ?', [
      b.childId,
      b.measureDate,
    ]);
    if (existing) {
      // 合并旧值：未传字段保留原值
      const old = get('SELECT * FROM growth_records WHERE id = ?', [existing.id]);
      run(`UPDATE growth_records SET height_cm=?, weight_kg=?, head_cm=?, note=? WHERE id=?`, [
        b.heightCm !== undefined ? num(b.heightCm) : old.height_cm,
        b.weightKg !== undefined ? num(b.weightKg) : old.weight_kg,
        b.headCm !== undefined ? num(b.headCm) : old.head_cm,
        b.note !== undefined ? b.note : old.note,
        existing.id,
      ]);
      return res.json({ code: 0, msg: '', data: get('SELECT * FROM growth_records WHERE id = ?', [existing.id]) });
    }
    const r = run(
      `INSERT INTO growth_records (child_id, measure_date, height_cm, weight_kg, head_cm, note) VALUES (?,?,?,?,?,?)`,
      [b.childId, b.measureDate, num(b.heightCm), num(b.weightKg), num(b.headCm), b.note || '']
    );
    res.json({ code: 0, msg: '', data: get('SELECT * FROM growth_records WHERE id = ?', [r.lastId]) });
  });

  router.put('/records/:id', (req, res) => {
    const rec = get('SELECT * FROM growth_records WHERE id = ?', [req.params.id]);
    if (!rec) return res.status(404).json({ code: 404, msg: 'record not found' });
    const b = req.body || {};
    run(`UPDATE growth_records SET height_cm=?, weight_kg=?, head_cm=?, note=?, measure_date=? WHERE id=?`, [
      b.heightCm !== undefined ? num(b.heightCm) : rec.height_cm,
      b.weightKg !== undefined ? num(b.weightKg) : rec.weight_kg,
      b.headCm !== undefined ? num(b.headCm) : rec.head_cm,
      b.note !== undefined ? b.note : rec.note,
      b.measureDate || rec.measure_date,
      rec.id,
    ]);
    res.json({ code: 0, msg: '', data: get('SELECT * FROM growth_records WHERE id = ?', [rec.id]) });
  });

  router.delete('/records/:id', (req, res) => {
    const rec = get('SELECT id FROM growth_records WHERE id = ?', [req.params.id]);
    if (!rec) return res.status(404).json({ code: 404, msg: 'record not found' });
    run('DELETE FROM growth_records WHERE id = ?', [rec.id]);
    res.json({ code: 0, msg: '', data: { id: rec.id } });
  });

  return router;
};

function num(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
}
