const { createUpdateCheckHandler } = require('../services/update-check');

/** 路由注册汇总：同时挂根路径与网关前缀（网关转发保留完整路径） */
function registerRoutes(app, env, opts) {
  const prefixes = ['/'];
  // 统一网关转发时保留 /app/baby-growth/api/... 完整路径，需重复挂载
  if (env.gatewayPrefix && env.gatewayPrefix !== '/') {
    prefixes.push(env.gatewayPrefix.replace(/\/$/, ''));
  }

  const updateCheck = createUpdateCheckHandler(env);

  for (const prefix of prefixes) {
    const p = prefix.replace(/\/$/, ''); // '/' → ''，避免 //api 双斜杠
    app.get(p + '/api/health', (req, res) => {
      res.json({ code: 0, msg: 'ok', data: { app: env.appName, version: env.appVersion, ts: Date.now() } });
    });
    // 检查更新：服务端代理 Gitee 发行版（永远 200，取不到就是 ok:false）
    app.get(p + '/api/update-check', updateCheck);

    if (opts.share) {
      app.use(p + '/api/share', require('./share-public')(env));
      continue;
    }

    app.use(p + '/api/children', require('./children')(env));
    app.use(p + '/api/events', require('./events')(env));
    app.use(p + '/api/photos', require('./photos')(env));
    app.use(p + '/api/albums', require('./albums')(env));
    app.use(p + '/api/growth', require('./growth')(env));
    app.use(p + '/api/milestones', require('./milestones')(env));
    app.use(p + '/api/story-templates', require('./templates')(env));
    app.use(p + '/api/attachments', require('./attachments')(env));
    app.use(p + '/api/shares', require('./shares')(env));
    app.use(p + '/api/reports', require('./reports')(env));
    app.use(p + '/api/qa', require('./qa')(env));
    app.use(p + '/api/backup', require('./backup')(env));
  }
}

module.exports = registerRoutes;
