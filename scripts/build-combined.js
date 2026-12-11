/**
 * 构建打包脚本（参考飞牛 Native 应用案例 build-combined 模式）：
 * 1. vite build 前端
 * 2. 组装 dist/：server 源码（滤 node_modules）+ 前端 dist → dist/public
 * 3. 生成 combined package.json（仅生产依赖）
 * 4. dist 内 npm install --omit=dev（全部依赖纯 JS，产物跨架构可跑 NAS x86/arm）
 * 5. 拷入 baby-growth/app/server/
 * 6. 打包：转交 scripts/build-fpk.js（自动递增版本号 + 版本化归档到 releases/）
 *
 * 用法：
 *   node scripts/build-combined.js            # 完整构建并出 fpk（归档到 releases/）
 *   node scripts/build-combined.js --no-fpk   # 仅组装到 baby-growth/app/server
 *   node scripts/build-combined.js --serve    # 构建后本地起服务（模拟 NAS 环境）
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const frontendDir = path.join(root, 'frontend');
const serverDir = path.join(root, 'server');
const outDir = path.join(root, 'dist');
const packDir = path.join(root, 'baby-growth');
const packServerDir = path.join(packDir, 'app', 'server');

const args = new Set(process.argv.slice(2));

function run(command, cwd) {
  console.log(`\n> ${command}  (cwd: ${path.relative(root, cwd)})`);
  execSync(command, { stdio: 'inherit', cwd });
}

function emptyDir(dir) {
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function copyServer() {
  fs.cpSync(serverDir, outDir, {
    recursive: true,
    filter: (src) => !src.includes('node_modules'),
  });
}

function copyFrontend() {
  fs.mkdirSync(path.join(outDir, 'public'), { recursive: true });
  fs.cpSync(path.join(frontendDir, 'dist'), path.join(outDir, 'public'), { recursive: true });
}

function writeCombinedPkg() {
  const backendPkg = JSON.parse(fs.readFileSync(path.join(serverDir, 'package.json'), 'utf8'));
  fs.writeFileSync(
    path.join(outDir, 'package.json'),
    JSON.stringify(
      {
        name: 'baby-growth-combined',
        version: backendPkg.version || '0.1.0',
        private: true,
        main: 'src/index.js',
        scripts: { start: 'node src/index.js' },
        dependencies: backendPkg.dependencies || {},
      },
      null,
      2
    )
  );
}

function deployToPack() {
  emptyDir(packServerDir);
  fs.cpSync(outDir, packServerDir, { recursive: true });
}

/** 打包前规范化包内文本文件（去除 BOM/CRLF，防止 NAS 上脚本执行失败） */
function normalizePack() {
  console.log('\n> 规范化包内文本文件（UTF-8 无 BOM + LF）');
  execSync(`node "${path.join(__dirname, 'normalize-encoding.js')}"`, { stdio: 'inherit', cwd: root });
}

async function serve() {
  console.log('\n=== 本地模拟 NAS 环境启动 ===');
  const env = {
    ...process.env,
    PORT: '5001',
    SHARE_PORT: '9602',
    GATEWAY_PREFIX: '/app/baby-growth',
    DATA_DIR: path.join(root, '.devdata', 'photos'),
    BACKUP_DIR: path.join(root, '.devdata', 'backups'),
  };
  const { spawn } = require('child_process');
  const child = spawn(process.execPath, [path.join(outDir, 'src', 'index.js')], {
    env,
    stdio: 'inherit',
  });
  child.on('exit', (code) => process.exit(code));
}

async function main() {
  console.log('=== 宝宝成长记 构建 ===');
  run('npm run build', frontendDir);
  emptyDir(outDir);
  copyServer();
  copyFrontend();
  writeCombinedPkg();
  run('npm install --omit=dev --no-audit --no-fund', outDir);
  deployToPack();
  normalizePack();
  console.log('\n✅ 组装完成 → baby-growth/app/server');

  if (args.has('--no-fpk')) return;

  // 打包交给 scripts/build-fpk.js（fnos-app-sync-expert 金标准 A1/A3）：
  //   自动递增 manifest.version → fnpack build → 移动归档到 releases/（不留残骸）
  //   → 写 build-log.json。绝不在这里自己 fnpack build + 手工 cp，那会绕过
  //   版本递增并在项目根留下散落的 .fpk。
  // 前置的 dist 组装 / npm install / 编码归一化仍由本脚本负责。
  try {
    run(`node ${path.join(__dirname, 'build-fpk.js')} baby-growth`, root);
    console.log('\n✅ 打包完成 → releases/（版本化归档，产物不留在项目根）');
  } catch (e) {
    console.error('\n⚠️ 打包失败：请检查 .tools/fnpack 是否就绪后重试。');
    console.error('   （组装产物已就绪：baby-growth/app/server，可先用 --no-fpk 产出）');
    if (!args.has('--serve')) process.exitCode = 2;
  }

  if (args.has('--serve')) await serve();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
