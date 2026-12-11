const https = require('https');

/**
 * 检查更新（服务端代理 Gitee 发行版）
 *
 * 为什么走服务端：前端直连 gitee.com 会被 CORS 拦、也要放宽 CSP connect-src；
 * 由后端代取一次，前端只请求同源相对路径 api/update-check。
 *
 * 契约（永远 HTTP 200，异常一律转成 ok:false，绝不抛到框架层变 500）：
 *   成功 { ok:true, current, latest, hasUpdate, releaseUrl, notes, publishedAt }
 *   失败 { ok:false, current, reason, message, releaseUrl }
 *   reason ∈ network | no-release | config | empty
 */

const GITEE_OWNER = 'cool_fashion_palace_2514978304';
const GITEE_REPO = 'baby-growth-fpk';

/** 发行版页地址用常量拼：上游返回值可能不带 html_url，不能依赖它 */
const RELEASE_URL = `https://gitee.com/${GITEE_OWNER}/${GITEE_REPO}/releases`;
/** 公开仓库免 token（实测 200） */
const LATEST_API = `https://gitee.com/api/v5/repos/${GITEE_OWNER}/${GITEE_REPO}/releases/latest`;

const TIMEOUT_MS = 6000;
const NOTES_MAX = 1500;
const BODY_MAX = 512 * 1024;

/** 失败响应：字段与成功分支保持同一份扁平结构，前端不必分叉解析 */
function failure(current, reason, message) {
  return { ok: false, current: current || '', reason, message, releaseUrl: RELEASE_URL };
}

/** 解析成三段数字；拿不到返回 null（"0.2" 视为 0.2.0） */
function parseVersion(value) {
  const m = String(value || '').match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)];
}

/**
 * 只比数字段，逐段比大小，忽略 -rc / +build 之类后缀。
 * 任一侧解析不出来时返回 0（无法判定就当作无更新，避免误报"有新版本"）。
 */
function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

/** tag_name → latest：去掉 v/V 前缀 */
function normalizeTag(tag) {
  return String(tag || '').trim().replace(/^[vV]/, '');
}

function truncate(text, max) {
  const s = String(text || '');
  if (s.length <= max) return s;
  return s.slice(0, max) + '…';
}

/** GET Gitee releases/latest（Node 内置 https，无新依赖） */
function fetchLatestRelease() {
  return new Promise((resolve, reject) => {
    let settled = false;
    const succeed = (v) => { if (!settled) { settled = true; resolve(v); } };
    const failWith = (e) => { if (!settled) { settled = true; reject(e); } };

    let req;
    try {
      req = https.get(
        LATEST_API,
        { headers: { Accept: 'application/json', 'User-Agent': 'baby-growth-update-check' } },
        (res) => {
          if (res.statusCode !== 200) {
            res.resume();
            const err = new Error(`更新源返回 HTTP ${res.statusCode}`);
            err.httpStatus = res.statusCode;
            failWith(err);
            return;
          }
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            body += chunk;
            if (body.length > BODY_MAX) {
              req.destroy();
              failWith(new Error('更新源响应过大'));
            }
          });
          res.on('end', () => {
            try {
              succeed(JSON.parse(body));
            } catch (e) {
              failWith(new Error('更新源响应不是合法 JSON'));
            }
          });
          res.on('error', failWith);
        }
      );
    } catch (e) {
      failWith(e);
      return;
    }
    req.setTimeout(TIMEOUT_MS, () => {
      req.destroy();
      failWith(new Error(`更新源请求超时（${TIMEOUT_MS / 1000} 秒）`));
    });
    req.on('error', failWith);
  });
}

/** 异常 → 契约里的 reason 枚举 */
function reasonOf(err) {
  if (err && err.httpStatus === 404) return 'no-release';
  return 'network';
}

/** 异常 → 人类可读说明（不暴露内部堆栈，只给可行动的信息） */
function messageOf(err) {
  const raw = (err && err.message) || String(err || '');
  if (err && err.httpStatus === 404) return '更新源没有已发布的发行版';
  if (/超时|timeout/i.test(raw)) return `更新源响应超时（${TIMEOUT_MS / 1000} 秒），请确认 NAS 可以访问外网`;
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|socket hang up/i.test(raw)) {
    return '连不上更新源，请确认 NAS 可以访问外网';
  }
  return raw ? `检查更新失败：${raw}` : '检查更新失败';
}

/**
 * 执行一次更新检查，永远 resolve 成契约对象（不 reject）。
 * @param {string} current 当前版本（来自 env.appVersion）
 */
async function checkUpdate(current) {
  const cur = String(current || '');
  let release;
  try {
    release = await fetchLatestRelease();
  } catch (e) {
    return failure(cur, reasonOf(e), messageOf(e));
  }
  if (!release || typeof release !== 'object') {
    return failure(cur, 'empty', '更新源返回了空数据');
  }

  const latest = normalizeTag(release.tag_name);
  if (!latest) return failure(cur, 'empty', '更新源没有返回版本号');

  return {
    ok: true,
    current: cur,
    latest,
    hasUpdate: compareVersions(latest, cur) > 0,
    releaseUrl: RELEASE_URL,
    notes: truncate(String(release.body || '').trim(), NOTES_MAX),
    publishedAt: String(release.created_at || ''),
  };
}

/** Express handler 工厂：env 只用来取当前版本，路由只需挂一行 */
function createUpdateCheckHandler(env) {
  return function handleUpdateCheck(req, res) {
    checkUpdate(env && env.appVersion)
      .then((payload) => res.json(payload))
      .catch((e) => res.json(failure(env && env.appVersion, 'network', messageOf(e))));
  };
}

module.exports = { createUpdateCheckHandler, checkUpdate, compareVersions, RELEASE_URL };
