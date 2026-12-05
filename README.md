<div align="center">

<img src="assets/logo.png" width="96" height="96" alt="果冻">

# 果冻 GUODONG

**基于 `lvguo-core` 的短剧微信小程序客户端**

[![Core Dependency](https://img.shields.io/badge/core-lvguo--core-16a34a?style=flat-square)](https://github.com/Amor5207/lvguo-core)
[![Platform](https://img.shields.io/badge/WeChat-Mini%20Program-07c160?style=flat-square)](https://developers.weixin.qq.com/miniprogram/dev/framework/)
[![License](https://img.shields.io/badge/license-GPL--3.0-blue?style=flat-square)](LICENSE)

[界面预览](#界面预览) · [功能特性](#功能特性) · [架构与依赖](#架构与依赖) · [快速开始](#快速开始) · [反向代理参考](#反向代理参考) · [目录结构](#目录结构) · [lvguo-core](https://github.com/Amor5207/lvguo-core)

</div>

**果冻（Guodong）** 是 [lvguo-core](https://github.com/Amor5207/lvguo-core) 生态的微信小程序衍生客户端，采用原生微信小程序框架开发，支持浅色 / 深色双主题，提供首页推荐、沉浸式竖屏刷剧、全屏横屏播放、实时弹幕与评论互动，以及跨端云同步体验。

> **重要说明**：本项目为纯前端微信小程序客户端，**依赖 [lvguo-core](https://github.com/Amor5207/lvguo-core) 提供的 `lvguo-web` 服务端**运行，不包含任何后端与核心解析逻辑。使用前请先自行部署 `lvguo-web` 服务端并替换项目中的示例域名。

## 界面预览

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/home.webp" width="260" alt="果冻首页"></td>
    <td align="center" width="33%"><img src="docs/screenshots/feed.webp" width="260" alt="沉浸式竖屏刷剧"></td>
    <td align="center" width="33%"><img src="docs/screenshots/me.webp" width="260" alt="个人中心与观看历史"></td>
  </tr>
  <tr>
    <td align="center"><sub>首页推荐与继续观看</sub></td>
    <td align="center"><sub>沉浸式竖屏刷剧流</sub></td>
    <td align="center"><sub>个人中心与云端同步</sub></td>
  </tr>
</table>

## 功能特性

- **液态玻璃质感界面**：支持浅色 / 深色双主题与自定义底部导航栏，涵盖首页精选、继续观看、热播榜单、多维分类筛选与实时搜索联想。
- **沉浸式刷剧与流畅切集**：提供竖屏信息流刷剧与剧集播放双模式，支持三容器预载滑切、HTTP Range 流式起播、自动连播与清屏观影。
- **横屏全屏播放**：支持原生横屏全屏切换、双击播放/暂停、倍速与清晰度调节、侧滑选集抽屉与手势防误触。
- **完整弹幕与评论系统**：支持弹幕开关、字号、透明度、滚动速度、密度与显示区域 6 项调节及表情弹幕；支持评论浏览、点赞、回复与图片评论。
- **跨端账号云同步**：支持扫码登录与手机号短信验证登录，自动同步观看历史、我的追剧与开播预约，与桌面端 / TV 端共享进度。

## 架构与依赖

```text
微信小程序（果冻）
  └─ HTTPS 请求（/api/*、/media/*、/shared/emoji/*）
       └─ 反向代理（Nginx / Caddy 等，提供 HTTPS）
            └─ lvguo-web 服务端 → lvguo-core 动态库
```

- **核心依赖**：[Amor5207/lvguo-core](https://github.com/Amor5207/lvguo-core)（需要对应平台的 `lvguo-web` 宿主程序与 `lvguo-core` 核心动态库）。
- 小程序通过 `POST /api/call`（RPC 接口）和只读 `GET /api/*` 接口获取剧集、榜单、分类、弹幕与账号数据，并通过 `/media/<vid>.mp4` 进行流式播放。

## 快速开始

### 1. 部署 `lvguo-web` 服务端

从 [lvguo-core Releases](https://github.com/Amor5207/lvguo-core/releases) 下载对应操作系统的 **Web 服务端包**，启动服务并配置 HTTPS 反向代理（例如绑定到 `https://example.com`）。详细部署说明请参阅 [lvguo-core 文档](https://github.com/Amor5207/lvguo-core#readme)。

### 2. 配置后端地址

克隆本仓库后，打开 `utils/api.js`，将第 1 行的示例地址替换为你自己部署的 `lvguo-web` 服务端 HTTPS 域名：

```js
// utils/api.js
const BASE_URL = 'https://example.com'; // 替换为你的 lvguo-web 服务端地址（不要以 / 结尾）
```

> `utils/emoji.js` 会自动复用 `BASE_URL` 加载表情资源，无需重复修改。

### 3. 导入微信开发者工具

1. 使用 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html) 打开本项目根目录。
2. 将 `project.config.json` 中的 `appid` 替换为你的小程序 AppID（本地开发预览也可直接使用测试号或 `touristappid`）。
3. 如需真机预览或发布，请在微信公众平台「开发管理 → 开发设置 → 服务器域名」中将你的服务端域名加入 **request 合法域名** 与 **downloadFile 合法域名**（本地调试阶段也可在开发者工具详情中勾选「不校验合法域名」）。

## 反向代理参考

微信小程序要求线上接口与媒体流均走 HTTPS。使用 Nginx 反向代理 `lvguo-web`（默认监听 `127.0.0.1:8780`）时，建议对 `/media/` 关闭缓冲和压缩，以确保 `<video>` 组件的 HTTP Range 拖动与流式起播正常：

```nginx
server {
    listen 443 ssl http2;
    server_name example.com;

    # 请配置你的 SSL 证书
    # ssl_certificate     /path/to/fullchain.pem;
    # ssl_certificate_key /path/to/privkey.pem;

    location /media/ {
        proxy_pass http://127.0.0.1:8780;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        gzip off;
    }

    location / {
        proxy_pass http://127.0.0.1:8780;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 目录结构

```text
guodong/
├── app.js / app.json / app.wxss   # 应用入口、路由配置与全局主题样式
├── assets/                        # Logo 与界面图标
├── components/
│   ├── comment-sheet/             # 评论与楼中楼弹窗组件
│   ├── navbar/                    # 自定义顶部导航栏
│   └── poster-tile/               # 剧集海报卡片组件
├── custom-tab-bar/                # 自定义悬浮底部导航栏
├── pages/
│   ├── home/                      # 首页推荐与继续观看
│   ├── feed/                      # 沉浸式竖屏刷剧流
│   ├── rank/                      # 热播榜单
│   ├── browse/                    # 多维分类筛选
│   ├── board/                     # 专题 / 榜单二级页
│   ├── search/                    # 搜索与联想
│   ├── detail/                    # 剧集详情与多季切换
│   ├── player/                    # 选集播放、横屏全屏与弹幕
│   ├── me/                        # 个人中心（历史 / 追剧 / 预约）
│   └── login/                     # 扫码与短信登录
└── utils/
    ├── api.js                     # lvguo-web 接口封装与会话管理
    ├── emoji.js                   # 表情解析与资源映射
    └── format.js                  # 格式化工具
```

## 开源协议与免责声明

本项目基于 [GNU General Public License v3.0](LICENSE) 开源，仅供个人学习、研究与技术交流使用。请遵守相关平台服务条款及当地法律法规，切勿用于任何商业或违规用途。
