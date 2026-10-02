/**
 * 构建打包脚本（参考飞牛 Native 应用案例 build-combined 模式）：
 * 1. vite build 前端
 * 2. 组装 dist/：server 源码（滤 node_modules）+ 前端 dist → dist/public
 * 3. 生成 combined package.json（仅生产依赖）
 * 4. dist 内 npm install --omit=dev（全部依赖纯 JS，产物跨架构可跑 NAS x86/arm）
 * 5. 拷入 baby-growth/app/server/
 * 6. fnpack build（--fpk-only 时跳过 fnpack，仅组装）
 *
 * 用法：
 *   node scripts/build-combined.js            # 完整构建并出 fpk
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

  const fnpack = process.env.FNPACK_PATH || 'fnpack';
  try {
    run(`${fnpack} build --directory ${packDir}`, root);
    console.log('\n✅ 已生成 baby-growth.fpk');
  } catch (e) {
    console.error('\n⚠️ fnpack 不可用或打包失败：请安装 fnpack 后重试，或在设备上打包。');
    console.error('   （组装产物已就绪：baby-growth/app/server）');
    if (!args.has('--serve')) process.exitCode = 2;
  }

  if (args.has('--serve')) await serve();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
