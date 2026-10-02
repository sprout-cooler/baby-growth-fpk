# 应用生命周期说明

## 安装 / 升级 / 卸载 / 配置

本应用的基础生命周期由系统按 `cmd/` 约定处理：

- `cmd/install_init`、`cmd/install_callback` 等脚本为可选，本应用未使用（数据目录由 data-share 自动创建）。
- `cmd/main` 处理 start / stop / status。

## 数据位置

- 数据库：`TRIM_PKGVAR`（应用私有数据目录）
- 照片 / 录音 / 头像：`baby-growth/photos` 共享目录
- 备份 zip：`baby-growth/backups` 共享目录

## 卸载提示

卸载应用会清除应用私有数据目录（含数据库）。卸载前请先在应用「设置 → 备份」中导出备份 zip 到 `baby-growth/backups` 共享目录，或直接保留该共享目录中的文件。

## 运行依赖

- nodejs_v22（应用中心运行时应用）
- 统一网关（os_min_version 1.1.3100+）
- 本地服务端口（service_port=9602，用于亲友只读分享链接，仅限局域网）
