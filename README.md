# 云上虹 IrisVista — 民族服饰色彩数字人文平台

> **Heritage · Memory · Horizon**
>
> A digital humanities platform for the preservation, excavation, and dissemination of ethnic costume color culture in China.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new)

## 项目简介

云上虹（IrisVista）是一个聚焦中国多民族服饰色彩文化的数字人文平台，收录藏、彝、朝鲜等多民族服饰色彩数据，通过数字化手段系统保存、挖掘与传播民族服饰色彩遗产。

## 核心功能

- **摄影档案** — 多民族服饰影像数据库，支持色带可视化与裁切分析
- **色彩库** — 多民族传统色名库（含藏语/彝语/朝鲜语原生名），RGB/HEX/CMYK 三模式切换
- **染料百科** — D3.js 力导向图可视化染料—色彩知识图谱（植物/矿物/动物等八类染料）
- **色谱轮盘** — 基于 901 色中国传统色典的交互式 Canvas 色谱轮盘
- **虹织配色工坊** — 图像色卡提取 + CSS/Tailwind/JSON 多格式导出
- **文化地图** — 海拔映射式 SVG 可视化，14 个高原文化中心沿海拔梯度排列
- **专家点评** — 认证专家评论系统，含正宗度评分（10 分制）
- **社区互动** — 嵌套评论、点赞、实时通知

## 技术栈

| 层 | 技术 |
|---|---|
| 前端框架 | React 19 + TypeScript |
| 构建工具 | Vite 6 |
| 样式 | Tailwind CSS 4 |
| 动画 | Framer Motion |
| 数据可视化 | D3.js + Canvas |
| 后端/数据库 | Supabase (PostgreSQL + Auth + Storage) |
| 地图 | 手写 SVG（无需第三方地图 API） |
| 路由 | React Router 7 |

## 本地运行

```bash
# 安装依赖
npm install

# 配置环境变量
cp .env.example .env
# 编辑 .env 填入 Supabase 配置

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build
```

## 环境变量

| 变量 | 说明 |
|------|------|
| `VITE_SUPABASE_URL` | Supabase 项目 URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase 匿名密钥 |
| `VITE_SUPABASE_SERVICE_ROLE_KEY` | Supabase 服务端密钥 |
| `GOOGLE_MAPS_PLATFORM_KEY` | Google Maps API Key（可选） |

## 项目结构

```
src/
├── components/     # 共享组件（Navbar, AuthModal, ImageCard 等）
├── contexts/       # React Context（Auth, ColorMode）
├── pages/          # 页面组件
│   ├── Home/       # 首页（Hero + 7 个内容区段）
│   ├── Detail/     # 图片详情页
│   ├── ColorSpectrum/   # 色谱轮盘
│   ├── DyeEncyclopedia/ # 染料百科（D3 力导向图）
│   ├── PaletteLibrary/  # 色彩库
│   ├── PaletteMakerNew/ # 虹织配色工坊
│   ├── ExpertReviews/   # 专家点评
│   └── GarmentGallery/  # 服饰图库
├── utils/          # 工具函数（色彩匹配、中国色字典）
├── lib/            # Supabase 客户端
└── types.ts        # TypeScript 类型定义
```

## 版本

当前对外 LTS：**1.0.0-LTS**（见 `VERSION`、`CHANGELOG.md`）。

## 在线访问

- 规范入口（正确拼写）：https://irisvista.fluorescentmice.fun/ （DNS 绑定完成后启用）
- 参赛/兼容入口（旧拼写，须保持可访问）：https://irisvista.florescentmice.fun/
- 域名迁移说明：[`docs/DOMAIN_MIGRATION.md`](./docs/DOMAIN_MIGRATION.md)

## 作者

**苏致月** / 武汉大学 · 荧光小鼠工作室  
Email: 2024301121018@whu.edu.cn  
Website: [fluorescentmice.fun](https://fluorescentmice.fun)

## License

© 2026 IrisVista Project. All Rights Reserved.
