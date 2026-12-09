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


## 更新说明

| 版本 | 日期 | 变更要点 |
|---|---|---|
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
