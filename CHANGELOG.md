# Changelog

本项目采用语义化版本，并维护 **LTS（长期支持）** 标记。

格式大致遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)。

## [1.0.0-LTS] — 2026-08-10

首个长期支持版本（LTS-1）。以可公开展示、可参赛演示的 IrisVista 平台为准。

### 范围
- 民族服饰色彩数字人文平台：摄影档案、色彩库、染料知识图谱、色谱轮盘、虹织配色工坊、文化地图、专家点评与社区互动
- 前端：React 19 + TypeScript + Vite 6 + Tailwind CSS 4
- 后端：Supabase（PostgreSQL + Auth + Storage）
- 线上入口（迁移期）：`https://irisvista.florescentmice.fun/`（旧拼写域名，须保持可访问）
- 规范主域名（目标）：`https://fluorescentmice.fun/` 与 `https://irisvista.fluorescentmice.fun/`

### 修复纳入本 LTS
- 生产构建缺少 `VITE_SUPABASE_*` 时首页白屏（`supabase.from is not a function`）——回退到项目凭证并加固 mock

### 版本策略（自本版起）
| 类型 | 约定 |
|---|---|
| LTS | `x.y.z-LTS` 或 git tag `vX.Y.Z-lts`：对外展示/参赛冻结基线，只合入严重缺陷与安全修复 |
| 常规 | `x.y.z`：功能迭代 |
| 预览 | `x.y.z-rc.N` / 分支预览部署 |

打 tag 示例：

```bash
git tag -a v1.0.0-lts -m "IrisVista 1.0.0 LTS"
git push origin v1.0.0-lts
```

### 域名迁移说明
见 [`docs/DOMAIN_MIGRATION.md`](./docs/DOMAIN_MIGRATION.md)。
