const express = require('express');
const fs = require('fs');
const path = require('path');
const { all, get, run } = require('../db/database');

/** 内置里程碑数据（随包 JSON） */
function loadMilestones() {
  const file = path.join(__dirname, '..', 'data', 'milestones.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** 计算月龄 */
function ageInMonths(birthday, at = new Date()) {
  const b = new Date(birthday + 'T00:00:00');
  let months = (at.getFullYear() - b.getFullYear()) * 12 + (at.getMonth() - b.getMonth());
  if (at.getDate() < b.getDate()) months--;
  return Math.max(months, 0);
}

/** 里程碑看板：内置表 + 完成状态 + 到期状态合并视图 */
module.exports = () => {
  const router = express.Router();

  router.get('/', (req, res) => {
    const { childId } = req.query;
    if (!childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const child = get('SELECT * FROM children WHERE id = ?', [childId]);
    if (!child) return res.status(404).json({ code: 404, msg: 'child not found' });

    const catalog = loadMilestones();
    const doneRows = all('SELECT * FROM milestone_records WHERE child_id = ?', [childId]);
    const doneMap = new Map(doneRows.map((r) => [r.milestone_key, r]));
    const ageMonths = ageInMonths(child.birthday);

    const items = (catalog.items || []).map((m) => {
      const rec = doneMap.get(m.key) || null;
      return {
        ...m,
        done: Boolean(rec),
        doneDate: rec ? rec.done_date : null,
        note: rec ? rec.note : '',
        // due：目标月龄 <= 当前月龄（应达成）；upcoming：目标月龄在 (当前, 当前+1]（即将到来）
        due: ageMonths >= m.month,
        upcoming: !rec && m.month > ageMonths && m.month <= ageMonths + 1,
        currentAgeMonths: ageMonths,
      };
    });

    res.json({
      code: 0,
      msg: '',
      data: { ageMonths, items, groups: catalog.groups || [] },
    });
  });

  // 勾选/取消完成
  router.put('/:key/status', (req, res) => {
    const { childId } = req.query;
    if (!childId) return res.status(400).json({ code: 400, msg: 'childId required' });
    const child = get('SELECT id, birthday FROM children WHERE id = ?', [childId]);
    if (!child) return res.status(404).json({ code: 404, msg: 'child not found' });
    const key = req.params.key;
    const catalog = loadMilestones();
    const ms = (catalog.items || []).find((m) => m.key === key);
    if (!ms) return res.status(404).json({ code: 404, msg: 'milestone not found' });

    const b = req.body || {};
    const existing = get('SELECT * FROM milestone_records WHERE child_id = ? AND milestone_key = ?', [
      childId,
      key,
    ]);

    if (b.done === false) {
      if (existing) run('DELETE FROM milestone_records WHERE id = ?', [existing.id]);
      return res.json({ code: 0, msg: '', data: { key, done: false } });
    }

    const doneDate = b.doneDate && /^\d{4}-\d{2}-\d{2}$/.test(b.doneDate) ? b.doneDate : new Date().toISOString().slice(0, 10);
    if (existing) {
      run("UPDATE milestone_records SET done_date=?, note=?, updated_at=datetime('now','localtime') WHERE id=?", [
        doneDate,
        b.note !== undefined ? b.note : existing.note,
        existing.id,
      ]);
    } else {
      run('INSERT INTO milestone_records (child_id, milestone_key, done_date, note) VALUES (?,?,?,?)', [
        childId,
        key,
        doneDate,
        b.note || '',
      ]);
    }
    res.json({ code: 0, msg: '', data: { key, done: true, doneDate } });
  });

  return router;
};
