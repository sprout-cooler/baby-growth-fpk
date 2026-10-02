const express = require('express');
const fs = require('fs');
const path = require('path');

/** 成长故事模板（内置数据透出） */
module.exports = () => {
  const router = express.Router();

  router.get('/', (req, res) => {
    const file = path.join(__dirname, '..', 'data', 'story-templates.json');
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    res.json({ code: 0, msg: '', data });
  });

  return router;
};
