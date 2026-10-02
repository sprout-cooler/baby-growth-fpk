const { get } = require('../db/database');

/**
 * 分享 token 校验中间件：校验 token 存在、未撤销、未过期。
 * 校验通过后挂 req.share（含 child_id），后续只读路由据此限定数据范围。
 */
function shareAuth(req, res, next) {
  const token = req.params.token || '';
  const row = get('SELECT * FROM share_tokens WHERE token = ?', [token]);
  if (!row) return fail(res, 404, 'SHARE_NOT_FOUND');
  if (row.revoked) return fail(res, 403, 'SHARE_REVOKED');
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return fail(res, 403, 'SHARE_EXPIRED');
  }
  req.share = row;
  // 更新浏览计数（轻量，忽略失败）
  try {
    const { run } = require('../db/database');
    run(
      'UPDATE share_tokens SET view_count = view_count + 1, last_viewed_at = datetime("now","localtime") WHERE id = ?',
      [row.id]
    );
  } catch (e) {
    /* ignore */
  }
  next();
}

function fail(res, code, msg) {
  res.status(code).json({ code, msg });
}

module.exports = { shareAuth };
