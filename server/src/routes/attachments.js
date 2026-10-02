const express = require('express');
const multer = require('multer');
const os = require('os');
const fs = require('fs');
const { get, run } = require('../db/database');
const { writeFile, removeFile, readFile } = require('../services/file-storage');

/** 语音附件：上传、播放、删除；转写接口预留 */
module.exports = (env) => {
  const router = express.Router();
  const upload = multer({
    dest: os.tmpdir(),
    limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  });

  // 上传录音（挂到事件）
  router.post('/audio', upload.single('audio'), (req, res) => {
    const b = req.body || {};
    if (!b.eventId) return cleanupFail(res, 400, 'eventId required', req.file);
    const ev = get('SELECT id FROM events WHERE id = ?', [b.eventId]);
    if (!ev) return cleanupFail(res, 404, 'event not found', req.file);
    if (!req.file) return res.status(400).json({ code: 400, msg: 'audio file required' });

    const buf = fs.readFileSync(req.file.path);
    const filename = writeFile(env.dataDir, buf, req.file.originalname || 'voice.webm', 'a_');
    const r = run(
      'INSERT INTO attachments (event_id, kind, filename, mime, size, duration) VALUES (?,?,?,?,?,?)',
      [ev.id, 'audio', filename, req.file.mimetype || 'audio/webm', buf.length, parseFloat(b.duration) || null]
    );
    try {
      fs.unlinkSync(req.file.path);
    } catch (e) {
      /* ignore */
    }
    res.json({ code: 0, msg: '', data: get('SELECT * FROM attachments WHERE id = ?', [r.lastId]) });
  });

  // 播放文件
  router.get('/:id/file', (req, res) => {
    const att = get('SELECT filename, mime FROM attachments WHERE id = ?', [req.params.id]);
    if (!att) return res.status(404).json({ code: 404, msg: 'attachment not found' });
    const f = readFile(env.dataDir, att.filename);
    if (!f) return res.status(404).json({ code: 404, msg: 'file not found' });
    res.setHeader('Content-Type', att.mime || f.mime);
    res.setHeader('Accept-Ranges', 'bytes');
    fs.createReadStream(f.full).pipe(res);
  });

  router.delete('/:id', (req, res) => {
    const att = get('SELECT * FROM attachments WHERE id = ?', [req.params.id]);
    if (!att) return res.status(404).json({ code: 404, msg: 'attachment not found' });
    removeFile(env.dataDir, att.filename);
    run('DELETE FROM attachments WHERE id = ?', [att.id]);
    res.json({ code: 0, msg: '', data: { id: att.id } });
  });

  // 语音转文字：预留接口（基础版返回 501）
  router.post('/transcribe', (req, res) => {
    res.status(501).json({
      code: 501,
      msg: '语音转写功能预留接口，当前版本未启用。录音已随事件保存，可在后续版本接入本地或云端转写服务。',
      data: null,
    });
  });

  return router;
};

function cleanupFail(res, code, msg, file) {
  if (file) {
    try {
      fs.unlinkSync(file.path);
    } catch (e) {
      /* ignore */
    }
  }
  return res.status(code).json({ code, msg });
}
