# COFFICE 通行二维码精简版

原 **COFFICE管家** APK（约 39MB）是 DCloud 壳 + 整套 H5（社区、支付、地图等）。你日常只会用到 **通行二维码**，核心只有下面这些。

## 原应用里真正用到的部分

| 项目 | 说明 |
|------|------|
| 接口基址 | `https://opapp.grandjoy.com/api` |
| 通行码 | `POST /door/doorQuickMark` |
| 登录 | `POST /login/login`，之后可用 `POST /login/autoLogin` |
| 请求格式 | URL 带 `?projectId=&userId=`，Body 为 JSON，内含 `token`、`data` 等（与原 `api.js` 一致） |
| 刷新 | 约 **15 秒** 自动重新拉取（见 `go_through_QR_code.js`） |
| 二维码内容 | 接口返回的 `result` 字符串，用 QR 库渲染 |

本目录下的 **pass-lite** 只实现上述流程：启动 →（首次登录）→ 全屏二维码 → 自动刷新。

## 使用方式（无需 Android Studio）

### 方式 A：手机浏览器 + 加到主屏幕（推荐，零安装 IDE）

电脑上：

```powershell
cd D:\LiJinWorkFile\Project\offices\pass-lite
.\start-phone-server.ps1
```

手机连 **同一 WiFi**，Chrome 打开脚本里显示的 `http://你的电脑IP:8765/`。首次登录后，Chrome 菜单选 **「添加到主屏幕」**，之后像 App 一点就出码。  
官方接口已允许跨域，用浏览器即可，无需新 APK。

若没有 Python：`winget install Python.Python.3.12` 后再运行上述脚本。

### 方式 B：改原 APK 启动页 → 打开即通行页（仍约 39MB）

不装 Android Studio，只需 **Java**（约几十 MB）：

```powershell
winget install Microsoft.OpenJDK.17
cd D:\LiJinWorkFile\Project\offices\pass-lite
.\patch-original-launch.ps1
```

会生成 `COFFICE-通行直达.apk`：还是原功能，但 **启动直接进入通行二维码**（你已在原 App 里登录过即可）。

### 方式 C：小体积 APK（约 2～4MB，GitHub 云端编译）★ 你选的方案

**详细步骤见 [BUILD-GITHUB.md](./BUILD-GITHUB.md)**（新建私有仓库 → 推送 `pass-lite` → Actions 里点 Run workflow → 下载 Artifact）。

推送前可执行：`.\prepare-for-github.ps1`

### 方式 D：已安装 Android Studio 时

见 `android/` 目录，Build APK；或用 `.\sync-web-assets.ps1` 同步网页后再编译。

## 目录结构

```
pass-lite/
  web/           # 单页：登录 + 二维码
  android/       # 极简 WebView 壳
  sync-web-assets.ps1
apk_extracted/   # 从原 APK 解包分析用（可删）
```

## 安全说明

- 账号密码保存在本机 `localStorage`（与浏览器类似）；请勿在公用手机使用。
- 与本应用使用同一套中粮 / Grandjoy 正式接口，请遵守公司规定；本工具仅供个人便捷，不替代官方客户端。

## 体积对比（约）

| 包 | 大小 |
|----|------|
| 原 COFFICE管家 | ~39 MB |
| pass-lite Release（WebView + 网页） | ~2–4 MB |

## 从原 APK 手动对照（可选）

解包路径：`apk_extracted/assets/apps/H56EA57A8/www/js/main/go_through_QR_code.js`  
接口定义：`js/common/api.js` 中 `GO_THROUGH_QR_CODE`。