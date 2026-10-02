const express = require('express');
const { all, get } = require('../db/database');

/** 成长报告：按年聚合统计 */
module.exports = () => {
  const router = express.Router();

  router.get('/', (req, res) => {
    const { childId, year } = req.query;
    if (!childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const child = get('SELECT * FROM children WHERE id = ?', [childId]);
    if (!child) return res.status(404).json({ code: 404, msg: 'child not found' });

    const y = parseInt(year, 10) || new Date().getFullYear();
    const from = `${y}-01-01`;
    const to = `${y}-12-31`;

    const eventTotal = get(
      'SELECT COUNT(*) AS c FROM events WHERE child_id = ? AND event_date BETWEEN ? AND ?',
      [childId, from, to]
    ).c;
    const photoTotal = get(
      "SELECT COUNT(*) AS c FROM photos WHERE child_id = ? AND COALESCE(NULLIF(shot_at,''), created_at) BETWEEN ? AND ?",
      [childId, from, to + 'T23:59:59']
    ).c;

    // 月度事件数（柱状图）
    const monthEvents = all(
      `SELECT substr(event_date, 6, 2) AS month, COUNT(*) AS count
       FROM events WHERE child_id = ? AND event_date BETWEEN ? AND ?
       GROUP BY month ORDER BY month`,
      [childId, from, to]
    );
    // 月度照片数
    const monthPhotos = all(
      `SELECT substr(COALESCE(NULLIF(shot_at,''), created_at), 6, 2) AS month, COUNT(*) AS count
       FROM photos WHERE child_id = ? AND COALESCE(NULLIF(shot_at,''), created_at) BETWEEN ? AND ?
       GROUP BY month ORDER BY month`,
      [childId, from, to + 'T23:59:59']
    );

    // 年初/年末测量（身高体重变化）
    const measures = all(
      `SELECT measure_date, height_cm, weight_kg, head_cm FROM growth_records
       WHERE child_id = ? AND measure_date BETWEEN ? AND ? ORDER BY measure_date`,
      [childId, from, to]
    );
    const first = measures[0] || null;
    const last = measures[measures.length - 1] || null;
    const growth = {
      start: first,
      end: last,
      heightDelta: first && last && first.height_cm && last.height_cm ? round1(last.height_cm - first.height_cm) : null,
      weightDelta: first && last && first.weight_kg && last.weight_kg ? round1(last.weight_kg - first.weight_kg) : null,
    };

    // 达成的里程碑（按完成日期在本年）
    const milestones = all(
      `SELECT milestone_key, done_date, note FROM milestone_records
       WHERE child_id = ? AND done_date BETWEEN ? AND ? ORDER BY done_date`,
      [childId, from, to]
    );

    // 分类统计
    const byCategory = all(
      `SELECT category, COUNT(*) AS count FROM events WHERE child_id = ? AND event_date BETWEEN ? AND ?
       GROUP BY category`,
      [childId, from, to]
    );

    res.json({
      code: 0,
      msg: '',
      data: {
        year: y,
        child: { id: child.id, name: child.name, gender: child.gender, birthday: child.birthday },
        summary: { eventTotal, photoTotal },
        monthEvents: fillMonths(monthEvents),
        monthPhotos: fillMonths(monthPhotos),
        growth,
        milestones,
        byCategory,
      },
    });
  });

  return router;
};

function fillMonths(rows) {
  const map = new Map(rows.map((r) => [String(parseInt(r.month, 10)), r.count]));
  return Array.from({ length: 12 }, (_, i) => ({ month: i + 1, count: map.get(String(i + 1)) || 0 }));
}

function round1(n) {
  return Math.round(n * 10) / 10;
}
