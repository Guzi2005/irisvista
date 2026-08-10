# 域名迁移方案（florescent → fluorescent）

## 背景

| 域名 | 状态 | 说明 |
|---|---|---|
| `irisvista.florescentmice.fun` | **已在用 / 已投稿** | 拼写缺字母 *u*（florescent） |
| `florenscentmice.fun` | 文案中出现过 | 另一错误拼写 |
| `fluorescentmice.fun` | **新购正确域名** | fluorescent（正确拼写） |
| `irisvista.fluorescentmice.fun` | 建议新建 | 作品正式子域 |
| `irisvista.vercel.app` | 曾用 / 可能失效 | Vercel 默认域，勿作为唯一对外入口 |

IDHFUS 2026 投稿材料中已填写旧址（`https://irisvista.florescentmice.fun` 或同类旧链）。活动日为 **2026-09-18～20**，在此之前旧链必须可打开。

---

## 推荐策略：双轨并存 + 301，不立刻弃旧

**结论：不要马上关掉旧域名；以新域名为「规范主站」，旧域名永久（至少赛后 6～12 个月）301 到新域名。**

这样：
1. 评委点开投稿里的旧链接 → 仍能进站（先直出或自动跳到新域，内容一致）
2. 对外名片、页脚、README 逐步改用正确拼写
3. SEO / 书签 / 截图里的旧 URL 不失效

### 推荐目标架构

```
fluorescentmice.fun              → 工作室主页（或跳到 irisvista 子域）
www.fluorescentmice.fun          → 301 → fluorescentmice.fun
irisvista.fluorescentmice.fun    → IrisVista 生产站（规范入口）【主】

irisvista.florescentmice.fun     → 301 → irisvista.fluorescentmice.fun 【保投稿】
florescentmice.fun（若仍持有）   → 301 → fluorescentmice.fun
```

### Vercel 操作顺序（约 15 分钟）

1. **DNS（新域名注册商）**  
   - 按 Vercel 提示给 `fluorescentmice.fun` 加 A/ALIAS/CNAME  
   - 给 `irisvista.fluorescentmice.fun` 加 CNAME → `cname.vercel-dns.com`（以控制台为准）

2. **Vercel Project → Settings → Domains**  
   - 添加 `irisvista.fluorescentmice.fun`，设为 Production  
   - 添加 `fluorescentmice.fun` / `www`（按你是否要工作室根域）  
   - **保留** `irisvista.florescentmice.fun`，不要删除

3. **Redirect**  
   - 将旧子域 `irisvista.florescentmice.fun` 设为 **Redirect to** `irisvista.fluorescentmice.fun`（301）  
   - 或在 `vercel.json` 里写 redirects（见下）

4. **Redeploy Production**（环境变量已配置的前提下再部署一次）

5. **验收**  
   - 旧链：投稿 URL 打开应 200 或 301 后内容正常  
   - 新链：`https://irisvista.fluorescentmice.fun/` 首页非白屏  
   - Supabase Auth 若启用了 Site URL / Redirect URLs，把新旧域名都加进去

### 可选：`vercel.json` 重定向示例

若控制台不方便配 Redirect，可在合并进生产后使用：

```json
{
  "redirects": [
    {
      "source": "/:path*",
      "has": [{ "type": "host", "value": "irisvista.florescentmice.fun" }],
      "destination": "https://irisvista.fluorescentmice.fun/:path*",
      "permanent": true
    }
  ],
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

（以 Vercel 对 host 条件 redirects 的当前文档为准；控制台 Redirect 往往更省事。）

---

## 已投稿数字人文节：怎么处理旧网址？

### 原则
- **投稿截止后改材料不一定被受理**；默认假定评委只会点你邮件里的旧链接。
- 因此：**技术上保证旧链接可用** 比「立刻换成新域名」更重要。

### 建议动作（按优先级）

1. **立刻（技术）**  
   旧域继续解析到同一 Vercel 项目；新域加上后，旧→新 301。两边内容同一部署。

2. **尽快（会务）**  
   给 `idhfus@ruc.edu.cn`（胡老师）发一封简短更正信，说明拼写勘误，**新旧两个 URL 都写上**，请备案。参考：

   > 主题：IDHFUS2026 作品访问地址勘误-苏致月-云上虹IrisVista  
   >  
   > 您好，此前投稿作品《云上虹 IrisVista》访问地址因域名拼写笔误，现已购得正确域名。  
   > 原地址（保持有效）：https://irisvista.florescentmice.fun/  
   > 规范地址（推荐）：https://irisvista.fluorescentmice.fun/  
   > 两地址指向同一作品，旧链已设置跳转。烦请更新备案，谢谢！

3. **材料**  
   本地保留的提交表 / 作品说明可改「规范地址」，并注明「投稿所用旧址永久重定向」。不必指望组委会一定替换附件。

4. **展示周（9 月）**  
   海报 / PPT / 口播用 **新域名**；QR 码建议指向新域，同时准备旧域备用二维码。

### 不建议
- 赛前删除旧域名或停止解析  
- 只换新域、旧域返回 DNS 失败  
- 把唯一入口改成尚未绑定好的新域就通知评委「请改用新链」却不保旧链  

---

## 仓库内文案

- 页脚 / README 的对外主链改为 `fluorescentmice.fun` / `irisvista.fluorescentmice.fun`  
- `CHANGELOG` / 本文件保留旧域说明，便于追溯参赛材料  

## LTS 关系

**v1.0.0-LTS** 冻结的是作品能力基线；域名迁移属于运维配置，不改变 LTS 功能范围。迁移期间两侧必须打开同一 Production 部署。
