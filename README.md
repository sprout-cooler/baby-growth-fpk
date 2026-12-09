# 宝宝成长记（baby-growth）

面向多子女家庭的飞牛 fnOS 成长记录应用（FPK 格式）。为每个宝宝建立独立成长空间，记录成长路上的每一个"第一次"。

![图标](baby-growth/ICON_256.PNG)

## 功能

- 🕰️ **成长时间轴**：按月归档、日期倒序，支持分类/标签/关键词/日期筛选，自动计算事件月龄
- 📷 **照片相册**：批量上传、自动读取 EXIF 拍摄时间、前端生成缩略图、相册分类、关联时间轴事件
- 📈 **成长曲线**：身高/体重/头围记录，与 WHO 0-60 月龄 P3-P97 百分位标准曲线对比
- ⭐ **里程碑提醒**：内置 0-36 月龄 33 项发育里程碑（大运动/精细/语言/认知/社交），本阶段应达成与即将到来自动提示
- 🎙️ **语音记录**：事件随附录音，随时回听
- 📊 **成长报告**：年度聚合统计，一键打印导出 PDF
- 📚 **育儿知识库**：按月龄段 46 条常见问答，支持自定义
- 🔗 **亲友分享**：只读分享链接（独立端口 + token 鉴权），家人无需登录即可查看
- ⏰ **自动备份**：每日凌晨自动打包数据库与媒体到共享目录，保留最近 7 份
- 👶 **多子女空间**：独立档案，顶栏一键切换

## 关于与仓库地址

| 项目         | 用途              | 地址                                                                 |
| ---------- | --------------- | ------------------------------------------------------------------ |
| 官网         | 项目对外主页          | <https://blog.kwink.cn>                                            |
| Gitee 仓库   | 主远端（`origin`）   | <https://gitee.com/cool_fashion_palace_2514978304/baby-growth-fpk> |
| GitCode 仓库 | 镜像远端（`gitcode`） | <https://gitcode.com/qq_38832318/baby-growth-fpk>                  |


## 发行版发布（推 tag 即自动发布）

打包产物（`releases/` 下的 fpk 与浏览器插件 zip）会在**推 tag 之后**由 CI 自动发布到
GitHub / Gitee / GitCode 三个平台的「发行版」页面，并挂上附件供用户下载。

```bash
# 1) 构建（自动递增版本号，产物落在 releases/）
node scripts/build-fpk.js <包目录> --tag      # KwinkGuide 用：bash scripts/build.sh --tag

# 2) 提交并推送 tag —— 推到 GitHub 即触发 CI
git add releases/ && git commit -m "v<版本>: <本次改动>"
git push <每个远端> main --tags
```

CI 会做三件事：

1. **预演**：先跑一次 `--dry-run`，确认附件清单与三平台映射正确（失败即中止，不会发半成品）
2. **发布**：创建发行版并上传附件
3. **幂等**：发行版已存在就复用，同名附件跳过不覆盖 —— 重跑安全

### 需要配置一次的 Secrets

在 GitHub 仓库 `Settings → Secrets and variables → Actions` 添加：

| Secret | 说明 |
|---|---|
| `GITEE_TOKEN` | Gitee 私人令牌，勾选 `projects` 权限 |
| `GITCODE_TOKEN` | GitCode / AtomGit 用户访问令牌 |
| `GITHUB_TOKEN` | Actions 内置，无需添加（工作流已申请 `contents: write`） |

未配置某个平台的令牌时，该平台会被跳过（不影响其余平台）。

### 本地手动发布（CI 不可用时的兜底）

```bash
export GITHUB_TOKEN=... GITEE_TOKEN=... GITCODE_TOKEN=...
node scripts/publish-release.mjs --dry-run     # 先预演
node scripts/publish-release.mjs                # 真发布
```

平台归属写在 `release.config.json`（CI 里 `actions/checkout` 只有 GitHub 远端，
Gitee / GitCode 的 owner/repo 从这里取）。也可用环境变量
`GITHUB_OWNER` / `GITEE_OWNER` / `GITCODE_OWNER` 等覆盖。

### 附件体积限制

| 平台 | 单附件上限 | 仓库总额 |
|---|---|---|
| GitHub | 2 GiB | 无限制 |
| Gitee | 100 MB（GVP 200 MB） | 1 GB（GVP 20 GB） |

超过上限时脚本会在**发布前**报错，而不是上传到一半才失败。

> 注：飞牛应用中心上架是另一条链路（需人工提交审核），不由本流程覆盖。

### 本地一键发布（不想配 CI 时用这个）

```bash
# 首次：把令牌存到用户级目录（一次性，配一次 6 个项目都能用）
node scripts/release.mjs --set-token gitee <Gitee 令牌>
node scripts/release.mjs --set-token gitcode <GitCode 令牌>
node scripts/release.mjs --set-token github <GitHub 令牌>   # 可选

# 之后每次发版，一条命令搞定
node scripts/release.mjs --dry-run     # 先预演，看清楚要做什么
node scripts/release.mjs --yes         # 提交 → 打 tag → 推 tag → 发三平台发行版
```

令牌存放位置：`~/.workbuddy/credentials/fpk-release/tokens.json`
（**在用户目录，项目内不可能被 git 收进去**）。查看状态：`node scripts/release.mjs --show-tokens`

常用开关：

| 开关 | 作用 |
|---|---|
| `--dry-run` | 只预演，不做任何实际改动 |
| `--no-commit` | 不自动提交（自己先提交好） |
| `--no-push` | 不推 tag |
| `--no-publish` | 只提交与推 tag，不发发行版 |
| `--platform gitee` | 只发一个平台 |
| `--tag v1.2.8` | 指定 tag（默认按 manifest 版本推算） |
| `--yes` | 跳过交互确认 |

**自动提交有安全护栏**：工作区里若存在「文件被删除」状态的项（别的流程留下的删除意图），
**本次发布不会把它们一起提交** —— 提交即从 Git 历史移除，且未必有备份，这类操作必须由你单独拍板。

**GitCode 注意**：git 用的个人访问令牌与 API 用的 AtomGit 用户访问令牌是**两种凭证**。
git 层能用不代表 API 能用（API 会 401）。API 令牌请到
<https://atomgit.com/setting/token-classic> 创建。

### 开发完成后：直接发三平台发行版

**开发完成的标志不是「代码写完」，而是「用户能下载到这一版」。**

```bash
node scripts/release.mjs --dry-run     # 先预演，确认附件与平台映射
node scripts/release.mjs --yes         # 提交 → 打 tag → 推 tag → 发三平台发行版
```

发版后会自动做发布后验证：匿名读回发行版元数据 → 匿名下载每个附件与仓库正本比对
sha256 → 插件 zip 查结构完整性 → 重跑一次验幂等。

**若某平台缺令牌，会明确告诉你「哪几个平台发了、哪几个没发」** —— 不会含糊地说成
「已发布三平台」。Gitee 令牌已配置；GitHub 需 PAT，GitCode 需 AtomGit 用户访问令牌。

> 踩坑与经验教训见项目群根目录的 `发行版发布-踩坑与经验.md`
> （22 条真坑的症状→根因→修法→判据）。

## 更新说明

| 版本 | 日期 | 变更要点 |
|---|---|---
| 未发布 | 2026-12-09 | 发版流程收拢：新增铁律 0-H「开发完直接发三平台」——开发完成的标志是用户能下载到这一版，`node scripts/release.mjs` 一键走完提交 → 打 tag → 推 tag → 发发行版；发布后强制匿名读回 + 下载比对 sha256 + 重跑验幂等；另附《发行版发布-踩坑与经验》22 条真坑文档（项目群根目录） |

| 未发布 | 2026-12-09 | 新增本地一键发三平台入口 `scripts/release.mjs`：一条命令完成提交 → 打 tag → 推 tag → 发三平台发行版；令牌存用户级目录（`~/.workbuddy/credentials/fpk-release/tokens.json`，项目内不可能被 git 收进去）；自动提交带安全护栏，工作区里「文件被删除」的项不会被顺手提交 |

| 未发布 | 2026-12-09 | 发行版自动发布：新增 `scripts/publish-release.mjs` 与 `.github/workflows/publish-release.yml`，推 tag 后由 CI 把 fpk 与插件 zip 发到 GitHub / Gitee / GitCode 三平台「发行版」并挂附件（幂等，不覆盖同名附件） |

| 未发布 | 2026-12-09 | 产物落点统一：最终打包产物（fpk / 插件分发 zip / 镜像归档）只落 `releases/`，其余目录不留最终包；构建脚本改为「移动归档 + 清理原处残骸」，落点校验覆盖 zip/tar |
| 0.2.2 | 2026-12-07 | 新增仓库入口按钮：点击跳转 Gitee 主仓库，被拦截时弹窗供复制 |
| 0.2.1 | 2026-12-03 | 补录 `releases/` 版本化归档与 build-log 构建记录机制 |
| 0.2.0 | 2026-10-03 | 新增自动定时备份（每日凌晨自动打包到备份目录，保留最近 7 份，错过时段启动补偿）；修复删除子女时记录未级联删除的问题 |

> 完整发版清单见 `releases/build-log.json`；`manifest` 的 `changelog` 字段与本表保持一致。

## 安装

1. 下载 `releases/` 目录下的版本化安装包（命名 `<appname>_<version>_<platform>_<日期>.fpk`，如 `baby-growth_0.2.0_all_20261003.fpk`；或自行构建，见下文）
2. 飞牛 fnOS 应用中心 → 手动安装 → 选择 fpk 文件
3. 需要运行时依赖：`nodejs_v22`（应用中心安装）
4. 安装后从桌面打开「宝宝成长记」，先在设置中创建宝宝档案

## 构建

```bash
npm install          # 安装依赖（Node 22+）
npm test             # 单元测试（39 项）
npm run build        # 构建 + 打包（需 .tools/fnpack）
```

### 打包产物规则（强制）

- **每次打包自动递增 `manifest.version`**，绝不复用同一版本号重复出包
- **所有 fpk 产物只落在本项目 `releases/`**：`.fpk`、`appdir/`、`output/`、解包目录、临时 `*.tgz` 都不得散落到项目根、包目录、`dist/`、`build/` 或用户主目录
- 归档命名 `<appname>_<version>_<platform>_<YYYYMMDD>[_n].fpk`，**只新增不覆盖**
- 每次构建向 `releases/build-log.json` 追加一条记录（时间/版本/平台/文件名/commit/备注）
- 版本化 fpk 与构建记录**必须提交 Git 留档**（`.gitignore` 已放行 `releases/`），发版时一并 `git add releases/` 提交并推送
- 打包前先跑门禁：`python3 scripts/check_fpk_package.py baby-growth`

直接调用打包脚本（可指定版本段与备注）：

```bash
node scripts/build-fpk.js                 # patch 递增
node scripts/build-fpk.js --bump minor    # minor 递增
node scripts/build-fpk.js --tag --note "M0-M3 全量落地"
```

## 数据与隐私

- 所有数据保存在 NAS 本地：数据库在应用私有目录（`var/`），照片/录音/备份在 `baby-growth` 共享目录
- 不依赖任何外部服务，卸载前请在「设置 → 数据备份」导出备份
- 权限声明最小化：仅两个共享目录 + 一个局域网分享端口

## 技术栈

Vue 3 + Vite 前端 · Node.js + Express + sql.js 后端 · 飞牛统一网关 + 独立分享端口双监听 · 全依赖纯 JS/WASM（`platform=all` 跨 x86/ARM）

## 许可

MIT License
