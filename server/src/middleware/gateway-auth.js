/**
 * 从统一网关转发的 Header 提取当前 NAS 用户信息。
 * X-Trim-Userid / X-Trim-Username / X-Trim-Isadmin
 * 仅用于记录 created_by，应用内不做细粒度角色控制（基础版边界）。
 */
function gatewayAuth(req, res, next) {
  req.user = {
    uid: req.headers['x-trim-userid'] || '',
    username: req.headers['x-trim-username'] || '',
    isAdmin: req.headers['x-trim-isadmin'] === 'true',
  };
  next();
}

module.exports = { gatewayAuth };
