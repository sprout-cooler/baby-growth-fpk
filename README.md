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


## 发行版发布（一条命令发三平台）

打包产物（`releases/` 下的 fpk 与浏览器插件 zip）通过**本地一键入口**发布到
GitHub / Gitee / GitCode 三个平台的「发行版」页面，并挂上附件供用户下载。

**开发完成的标志不是「代码写完」，而是「用户能下载到这一版」** —— 所以构建成功后
直接跑一键发布，不必停在「等你发版」。

### 用法

```bash
# 1) 构建（自动递增版本号，产物落在 releases/）
node scripts/build-fpk.js <包目录> --tag      # KwinkGuide 用：bash scripts/build.sh --tag

# 2) 一键发布：提交 → 打 tag → 推 tag 到所有远端 → 发三平台发行版
node scripts/release.mjs --dry-run     # 先预演，确认附件与平台映射
node scripts/release.mjs --yes         # 真发布
```

一键发布会做四件事：

1. **预演**：先跑一次 `--dry-run`，确认附件清单与三平台映射正确（失败即中止，不会发半成品）
2. **提交 + 打 tag**：版本号与 tag 强绑定；已有 tag 则复用，不重复打
3. **推 tag**：推到所有远端
4. **发布 + 幂等**：创建发行版并上传附件；发行版已存在就复用，同名附件跳过不覆盖 —— 重跑安全

### 令牌

令牌存在**用户级目录**（不在项目里，不可能被 git 收进去）：

```
~/.workbuddy/credentials/fpk-release/tokens.enc（Windows DPAPI 加密）
```

```bash
node scripts/release.mjs --set-token gitee <Gitee 令牌>      # 首次配置，配一次 6 个项目通用
node scripts/release.mjs --set-token gitcode <GitCode 令牌>
node scripts/release.mjs --set-token github <GitHub PAT>
node scripts/release.mjs --show-tokens                        # 查看状态（不显示内容）
```

读取优先级：环境变量 > 令牌文件。令牌**绝不写进仓库、文档、提交记录或日志**。

未配置某个平台的令牌时，该平台会被跳过（不影响其余平台），**并且会明确告诉你
「哪几个平台发了、哪几个没发」**。

> **GitCode 注意**：git 用的个人访问令牌与 API 用的 AtomGit 用户访问令牌是**两种凭证**。
> git 层能用不代表 API 能用（API 会 401）。API 令牌请到
> <https://atomgit.com/setting/token-classic> 创建。

### 常用开关

| 开关 | 作用 |
|---|---|
| `--dry-run` | 只预演，不做任何实际改动 |
| `--no-commit` | 不自动提交（自己先提交好） |
| `--no-push` | 不推 tag |
| `--no-publish` | 只提交与推 tag，不发发行版 |
| `--platform gitee` | 只发一个平台 |
| `--tag v1.2.8` | 指定 tag（默认按 manifest 版本推算） |
| `--yes` | 跳过交互确认 |

### 发布后验证

一键发布后会做验证（不是「命令没报错」就算完）：

1. **匿名**读回发行版元数据（不带任何令牌）
2. **匿名**下载每个附件，与仓库正本**比对 sha256**
3. 插件 zip 另看：条目数 / `manifest.json` 在根 / 压缩包完整性
4. **重跑一次**验证幂等（发行版数量不变、附件数不变）

### 附件体积限制

| 平台 | 单附件上限 | 仓库总额 |
|---|---|---|
| GitHub | 2 GiB | 无限制 |
| Gitee | 100 MB（GVP 200 MB） | 1 GB（GVP 20 GB） |

超过上限时脚本会在**发布前**报错，而不是上传到一半才失败。

> 注：飞牛应用中心上架是另一条链路（需人工提交审核），不由本流程覆盖。

### 踩坑与经验

22 条真坑的症状→根因→修法→判据，见项目群根目录的
`发行版发布-踩坑与经验.md`。

## 更新说明

| 版本 | 日期 | 变更要点 |
|---|---|---
| 0.2.6 | 2026-12-18 | 检查更新与共享胶囊的健壮性收口（不改版式、不改接口契约）：① 后端在更新源**响应体中途断连**时立即降级提示 —— 原来只监听了 `req` 的 error，`res` 的错误没人接，Promise 永不 settle（实测 3.5s 仍未返回，前端只能空转到自己 12s 超时）；② 响应体加 512 KiB 上限（实测现网发行版接口响应 2820 字节），异常大响应不再无上限缓冲；③ 版本号比较修正：`normalize()` 改为先 trim 再去 `v` 前缀（原来反着来，带空白的 tag 会被当成 0.x，且 `latest` 回给前端会变成 `vv1.2.3`）；④ 共享脚本：点 × 或点遮罩关闭弹窗后不再残留 document 级键盘监听，版本徽章请求加 `cache: 'no-store'` 不再显示升级前的旧版本号；⑤ 单测 7 → 13 条（补响应中断、超上限、非 JSON、版本比较边界）。 |
| 0.2.5 | 2026-12-13 | 版本号兜底改为构建时注入（TRIM_APPVER → 构建写入的 server/version.json → package.json），不再在代码里写死 0.1.0；为更新检查补 404 / 超时 / 无版本号三条负向单测，断言"降级返回而不是抛错" |
| 0.2.4 | 2026-12-12 | 版本徽章与「检查更新」落地：应用标题旁显示版本徽章，右下角散落的「源码」浮动徽标收敛为「源码 / 检查更新」双按钮胶囊——整页内联实现删除，改用项目群共享脚本（`_shared/fn-app-chrome.js` → `frontend/public/`），本应用只保留配置块与徽章挂载点；新增 `GET /api/update-check` 由服务端代理 Gitee 发行版（6 秒超时，超时/404/JSON 非法一律转成 `ok:false` 仍返回 200），前端据此提示新版本并引导去飞牛应用中心更新，取不到更新源时同样优雅降级，不白屏不报错；顺带修复版本漂移——根 / server / frontend 三份 `package.json` 对齐 manifest 的 0.2.2，打包脚本每次把 manifest 版本同步写回这三份 package.json，杜绝下次再漂 |
| 0.2.3 | 2026-12-09 | releases/ 只保留最新版本：新增 `scripts/prune-releases.mjs`（按应用/插件分组只留最高版本，旧品牌归一，元数据不动），`release.mjs` 发布成功后自动清理（`--no-prune` 可跳过）；清理 releases/ 历史包 166 个，仅留 14 个当前版本包，三平台发行版附件不受影响 |
| 0.2.3 | 2026-12-09 | 移除 CI 发布路线，只保留本地一键发三平台：删除 `.github/workflows/publish-release.yml`（不再需要 Actions 与 Secrets），改由 `node scripts/release.mjs` 一键完成提交 → 打 tag → 推 tag → 发三平台发行版；发布流程与踩坑文档同步更新 |

| 0.2.3 | 2026-12-09 | 发版流程收拢：新增铁律 0-H「开发完直接发三平台」——开发完成的标志是用户能下载到这一版，`node scripts/release.mjs` 一键走完提交 → 打 tag → 推 tag → 发发行版；发布后强制匿名读回 + 下载比对 sha256 + 重跑验幂等；另附《发行版发布-踩坑与经验》22 条真坑文档（项目群根目录） |

| 0.2.3 | 2026-12-09 | 新增本地一键发三平台入口 `scripts/release.mjs`：一条命令完成提交 → 打 tag → 推 tag → 发三平台发行版；令牌存用户级目录（`~/.workbuddy/credentials/fpk-release/tokens.enc（Windows DPAPI 加密）`，项目内不可能被 git 收进去）；自动提交带安全护栏，工作区里「文件被删除」的项不会被顺手提交 |

| 0.2.3 | 2026-12-09 | 发行版自动发布：新增 `scripts/publish-release.mjs` 与 `.github/workflows/publish-release.yml`，推 tag 后由 CI 把 fpk 与插件 zip 发到 GitHub / Gitee / GitCode 三平台「发行版」并挂附件（幂等，不覆盖同名附件） |

| 0.2.3 | 2026-12-09 | 产物落点统一：最终打包产物（fpk / 插件分发 zip / 镜像归档）只落 `releases/`，其余目录不留最终包；构建脚本改为「移动归档 + 清理原处残骸」，落点校验覆盖 zip/tar |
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
