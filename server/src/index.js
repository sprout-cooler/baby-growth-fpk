const path = require('path');
const fs = require('fs');
const express = require('express');
const { loadEnv } = require('./env');
const { initDatabase, flushSync } = require('./db/database');
const { gatewayAuth } = require('./middleware/gateway-auth');
const registerRoutes = require('./routes');
const { startAutoBackup } = require('./services/auto-backup');

async function main() {
  const env = loadEnv();
  await initDatabase(env.dbFile);

  const publicDir = path.join(__dirname, '..', 'public');
  const spaIndex = path.join(publicDir, 'index.html');
  const hasPublic = fs.existsSync(spaIndex);

  // ============ 网关应用：全功能，监听 Unix Socket / 本地端口 ============
  const gatewayApp = express();
  gatewayApp.use(express.json({ limit: '2mb' }));
  gatewayApp.use(gatewayAuth);
  registerRoutes(gatewayApp, env, { share: false });

  if (hasPublic) {
    // 前端静态资源：同时挂在 / 与网关前缀下（网关转发保留完整路径）
    const spaFallback = express.static(publicDir, { index: 'index.html' });
    gatewayApp.use(env.gatewayPrefix, spaFallback);
    gatewayApp.use(spaFallback);
    // API 未匹配时返回 404 JSON（不能掉进 SPA fallback）
    gatewayApp.use('/api', (req, res) => res.status(404).json({ code: 404, msg: 'Not Found' }));
    gatewayApp.use(env.gatewayPrefix + '/api', (req, res) =>
      res.status(404).json({ code: 404, msg: 'Not Found' })
    );
    gatewayApp.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(spaIndex);
    });
  }

  // ============ 分享应用：只读，监听独立端口，无需 NAS 登录 ============
  const shareApp = express();
  shareApp.use(express.json({ limit: '1mb' }));
  registerRoutes(shareApp, env, { share: true });

  if (hasPublic) {
    const spaFallback = express.static(publicDir, { index: 'index.html' });
    shareApp.use(spaFallback);
    shareApp.use('/api', (req, res) => res.status(404).json({ code: 404, msg: 'Not Found' }));
    shareApp.use(env.gatewayPrefix + '/api', (req, res) =>
      res.status(404).json({ code: 404, msg: 'Not Found' })
    );
    shareApp.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(spaIndex);
    });
  }

  // 网关监听
  if (env.socketPath) {
    if (fs.existsSync(env.socketPath)) fs.rmSync(env.socketPath, { force: true });
    gatewayApp.listen(env.socketPath, () => {
      console.log(`[gateway] listening on ${env.socketPath} (prefix: ${env.gatewayPrefix})`);
    });
  } else {
    gatewayApp.listen(env.port, () => {
      console.log(`[gateway] listening at http://localhost:${env.port}${env.gatewayPrefix}`);
    });
  }

  // 分享端口监听
  shareApp.listen(env.sharePort, () => {
    console.log(`[share] listening at http://localhost:${env.sharePort}`);
  });

  // 自动定时备份（每日凌晨打包到 backups 共享目录，保留最近 7 份）
  startAutoBackup(env);

  // 优雅退出：强制落盘
  const shutdown = (signal) => {
    console.log(`[app] ${signal} received, flushing db...`);
    try {
      flushSync();
    } catch (e) {
      console.error('[app] flush failed:', e.message);
    }
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[app] fatal:', err);
  process.exit(1);
});
