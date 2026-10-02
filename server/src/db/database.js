const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const { buildSchema } = require('./schema');

let db = null;
let dbFile = null;
let dirty = false;
let saveTimer = null;
const SAVE_DELAY = 5000;

/** 初始化数据库：加载已有文件或新建，执行 schema */
async function initDatabase(file) {
  dbFile = file;
  const SQL = await initSqlJs({
    // sql.js 的 wasm 定位：定位到 node_modules 内，打包后路径不变
    locateFile: (f) => require.resolve('sql.js/dist/' + f),
  });
  if (fs.existsSync(file)) {
    const buf = fs.readFileSync(file);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }
  db.run('PRAGMA foreign_keys = ON;');
  buildSchema(db);
  persist();
}

/** 查询多行 */
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

/** 查询单行 */
function get(sql, params = []) {
  return all(sql, params)[0];
}

/** 写操作：执行并标记 dirty */
function run(sql, params = []) {
  db.run(sql, params);
  markDirty();
  return {
    lastId: get('SELECT last_insert_rowid() AS id').id,
    changes: get('SELECT changes() AS c').c,
  };
}

/** 直接批量执行 SQL（导入恢复用），不触发 debounce */
function execRaw(sql) {
  db.exec(sql);
}

function markDirty() {
  dirty = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persist();
  }, SAVE_DELAY);
}

/** 导出内存数据库为 Buffer */
function exportDb() {
  return Buffer.from(db.export());
}

/** 原子落盘：写临时文件后 rename 替换。
 *  注意：sql.js 的 export() 会重置连接的 PRAGMA foreign_keys，落盘后必须重新开启，
 *  否则后续的级联删除（children→events/photos 等）静默失效。 */
function persist() {
  if (!dbFile) return;
  const data = exportDb();
  const tmp = dbFile + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, dbFile);
  dirty = false;
  db.run('PRAGMA foreign_keys = ON;');
}

/** 立即同步落盘（应用停止、导入恢复、备份导出前调用） */
function flushSync() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (dirty) persist();
}

/**
 * 替换式恢复：先取消待写的 debounce（避免旧内存库覆盖新文件），
 * 再用外部 db 内容原子替换文件并重新加载。
 * 调用方应先 flushSync() 保留旧数据副本。
 */
async function replaceDb(buffer) {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  dirty = false;
  const tmpFile = dbFile + '.restore.tmp';
  fs.writeFileSync(tmpFile, buffer);
  fs.renameSync(tmpFile, dbFile);
  await reloadDb();
}

async function reloadDb() {
  const SQL = await initSqlJs({
    locateFile: (f) => require.resolve('sql.js/dist/' + f),
  });
  db = new SQL.Database(fs.readFileSync(dbFile));
  db.run('PRAGMA foreign_keys = ON;');
  dirty = false;
}

module.exports = {
  initDatabase,
  all,
  get,
  run,
  execRaw,
  exportDb,
  flushSync,
  replaceDb,
  reloadDb,
};
