const { test, describe } = require('node:test');
const assert = require('node:assert');
const https = require('https');
const { EventEmitter } = require('events');

/**
 * 检查更新的负向用例：契约要求「永远 HTTP 200，异常一律转成 ok:false」，
 * 也就是说上游 404 / 超时 / 断网 / 返回空数据这几种情况下，
 * checkUpdate() 必须 resolve 成降级对象，绝不能 reject（否则会被框架层变成 500）。
 *
 * 打桩只停在网络层：替换 https.get，不改被测函数的签名与结构。
 */
const { checkUpdate, compareVersions, RELEASE_URL } = require('../src/services/update-check');

/** 假 ClientRequest：只实现被测代码用到的 setTimeout / on / destroy */
function fakeRequest() {
  const req = new EventEmitter();
  req.timeoutCb = null;
  req.setTimeout = (ms, onTimeout) => {
    req.timeoutMs = ms;
    req.timeoutCb = onTimeout;
    return req;
  };
  req.destroy = () => {
    req.destroyed = true;
  };
  return req;
}

/** 假 IncomingMessage：statusCode + data/end 事件 */
function fakeResponse(statusCode) {
  const res = new EventEmitter();
  res.statusCode = statusCode;
  res.chunks = [];
  res.setEncoding = () => {};
  res.resume = () => {};
  return res;
}

describe('checkUpdate 负向：上游不可用时降级而不是抛异常', () => {
  test('上游 404 → ok:false / reason:no-release，releaseUrl 非空', async (t) => {
    t.mock.method(https, 'get', (url, options, cb) => {
      const req = fakeRequest();
      cb(fakeResponse(404));
      return req;
    });

    const r = await checkUpdate('0.2.4');

    assert.strictEqual(r.ok, false, '404 必须降级为 ok:false');
    assert.strictEqual(r.reason, 'no-release');
    assert.ok(r.releaseUrl && r.releaseUrl.length > 0, 'releaseUrl 必须非空，前端要靠它给下载入口');
    assert.strictEqual(r.releaseUrl, RELEASE_URL);
    assert.strictEqual(r.current, '0.2.4');
    assert.ok(r.message && r.message.length > 0, 'message 必须给用户可读说明');
  });

  test('上游网络错误（ECONNREFUSED）→ ok:false / reason:network', async (t) => {
    t.mock.method(https, 'get', () => {
      const req = fakeRequest();
      // 被测代码在 https.get 返回之后才挂 req.on('error')，所以必须异步派发
      setImmediate(() => {
        const err = new Error('connect ECONNREFUSED 127.0.0.1:443');
        err.code = 'ECONNREFUSED';
        req.emit('error', err);
      });
      return req;
    });

    const r = await checkUpdate('0.2.4');

    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.reason, 'network');
    assert.ok(r.releaseUrl && r.releaseUrl.length > 0);
    assert.ok(/连不上更新源|检查更新失败/.test(r.message), `message 文案不符：${r.message}`);
  });

  test('上游超时 → ok:false / reason:network（不是 500、不 reject）', async (t) => {
    t.mock.method(https, 'get', () => {
      const req = fakeRequest();
      // 生产代码注册的是 req.setTimeout(6000, cb)，这里直接触发那个回调模拟到点
      setImmediate(() => {
        assert.strictEqual(typeof req.timeoutCb, 'function', '被测代码应注册超时回调');
        req.timeoutCb();
      });
      return req;
    });

    const r = await checkUpdate('0.2.4');

    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.reason, 'network');
    assert.ok(r.releaseUrl && r.releaseUrl.length > 0);
    assert.ok(/超时/.test(r.message), `message 应说明是超时：${r.message}`);
  });

  test('上游 200 但没有版本号（{}）→ ok:false / reason:empty', async (t) => {
    t.mock.method(https, 'get', (url, options, cb) => {
      const req = fakeRequest();
      const res = fakeResponse(200);
      cb(res);
      setImmediate(() => {
        res.emit('data', '{}');
        res.emit('end');
      });
      return req;
    });

    const r = await checkUpdate('0.2.4');

    assert.strictEqual(r.ok, false, '没有版本号不得当成"有更新"');
    assert.strictEqual(r.reason, 'empty');
    assert.ok(r.releaseUrl && r.releaseUrl.length > 0);
    assert.ok(r.message && r.message.length > 0);
    assert.strictEqual(r.latest, undefined, '降级分支不应带 latest');
  });
});

describe('checkUpdate 正向对照：有 tag_name 时正常计算 hasUpdate', () => {
  test('tag_name v0.3.0 对 current 0.2.4 → ok:true / hasUpdate:true', async (t) => {
    t.mock.method(https, 'get', (url, options, cb) => {
      const req = fakeRequest();
      const res = fakeResponse(200);
      cb(res);
      setImmediate(() => {
        res.emit(
          'data',
          JSON.stringify({ tag_name: 'v0.3.0', body: '修复若干问题', created_at: '2026-12-01T00:00:00Z' })
        );
        res.emit('end');
      });
      return req;
    });

    const r = await checkUpdate('0.2.4');

    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.latest, '0.3.0', 'latest 应去掉 v 前缀');
    assert.strictEqual(r.current, '0.2.4');
    assert.strictEqual(r.hasUpdate, true);
    assert.strictEqual(r.notes, '修复若干问题');
    assert.strictEqual(r.publishedAt, '2026-12-01T00:00:00Z');
    assert.strictEqual(r.releaseUrl, RELEASE_URL);
  });
});

/** 兜底：固定 ms 内必须 settle，用来把「Promise 永挂」暴露成失败而不是把测试跑挂 */
function settleWithin(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Promise 在 ${ms}ms 内没有 settle（疑似悬挂）`)), ms)),
  ]);
}

describe('响应体异常：中途断连 / 超上限都必须快速降级，不能悬挂', () => {
  test("响应体中途被上游复位（res 'error'）→ ok:false / network，且立即 settle", async (t) => {
    let fakeReq = null;
    t.mock.method(https, 'get', (url, options, cb) => {
      const req = fakeRequest();
      fakeReq = req;
      const res = fakeResponse(200);
      cb(res);
      setImmediate(() => res.emit('error', new Error('aborted')));
      return req;
    });

    const r = await settleWithin(checkUpdate('0.2.4'), 1000);

    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.reason, 'network');
    assert.ok(fakeReq, '应实际发起一次请求');
  });

  test('响应体超过上限 → ok:false / network（req 被销毁，不做无上限缓冲）', async (t) => {
    let fakeReq = null;
    t.mock.method(https, 'get', (url, options, cb) => {
      const req = fakeRequest();
      fakeReq = req;
      const res = fakeResponse(200);
      cb(res);
      setImmediate(() => res.emit('data', 'x'.repeat(600 * 1024)));
      return req;
    });

    const r = await settleWithin(checkUpdate('0.2.4'), 1000);

    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.reason, 'network');
    assert.strictEqual(fakeReq.destroyed, true, '超过上限必须 destroy 请求，不能继续累积响应体');
  });
});

describe('compareVersions 边界（按数字段比较，不是字符串比较）', () => {
  test('1.0.10 > 1.0.9', () => {
    assert.strictEqual(compareVersions('1.0.10', '1.0.9'), 1);
    assert.strictEqual(compareVersions('1.0.9', '1.0.10'), -1);
  });

  test('段数不同按缺省 0 补齐：0.2 == 0.2.0', () => {
    assert.strictEqual(compareVersions('0.2', '0.2.0'), 0);
  });

  test('v 前缀与空白不影响结果', () => {
    assert.strictEqual(compareVersions(' v1.2.3 ', '1.2.3'), 0);
    assert.strictEqual(compareVersions('V2.0.0', '1.9.9'), 1);
  });

  test('无法解析的一侧不误判为「有更新」', () => {
    assert.strictEqual(compareVersions('', '1.0.0'), 0);
    assert.strictEqual(compareVersions('weird', '1.0.0'), 0);
  });
});
