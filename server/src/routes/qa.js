const express = require('express');
const fs = require('fs');
const path = require('path');
const { all, get, run } = require('../db/database');

/** 成长问答知识库：内置数据 + 自定义问答 */
module.exports = () => {
  const router = express.Router();

  function loadKb() {
    const file = path.join(__dirname, '..', 'data', 'qa-kb.json');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }

  router.get('/', (req, res) => {
    const { ageRange, keyword } = req.query;
    const kb = loadKb();
    let items = (kb.items || []).map((it) => ({ ...it, custom: false, id: null }));

    const customRows = all('SELECT * FROM qa_custom ORDER BY id DESC');
    items = items.concat(
      customRows.map((r) => ({ id: r.id, ageRange: r.age_range, question: r.question, answer: r.answer, custom: true }))
    );

    if (ageRange && ageRange !== 'all') {
      items = items.filter((it) => it.ageRange === ageRange);
    }
    if (keyword) {
      const k = String(keyword).toLowerCase();
      items = items.filter(
        (it) =>
          String(it.question).toLowerCase().includes(k) ||
          String(it.answer).toLowerCase().includes(k)
      );
    }

    res.json({ code: 0, msg: '', data: { items, groups: kb.groups || [] } });
  });

  // 自定义添加
  router.post('/', (req, res) => {
    const b = req.body || {};
    if (!b.question || !b.answer || !b.ageRange) {
      return res.status(400).json({ code: 400, msg: 'ageRange/question/answer required' });
    }
    const r = run('INSERT INTO qa_custom (age_range, question, answer) VALUES (?,?,?)', [
      b.ageRange,
      String(b.question).trim(),
      String(b.answer).trim(),
    ]);
    res.json({ code: 0, msg: '', data: get('SELECT * FROM qa_custom WHERE id = ?', [r.lastId]) });
  });

  router.delete('/:id', (req, res) => {
    const row = get('SELECT id FROM qa_custom WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ code: 404, msg: 'not found' });
    run('DELETE FROM qa_custom WHERE id = ?', [row.id]);
    res.json({ code: 0, msg: '', data: { id: row.id } });
  });

  return router;
};
