# 方案 3：GitHub 云端打包 APK（无需 Android Studio）

整个 `pass-lite` 文件夹就是一个独立仓库，推送到 GitHub 后，在网页上点一次即可下载 **app-debug.apk**（约 2～4MB）。

---

## 第一步：准备本地文件（在你电脑上）

```powershell
cd D:\LiJinWorkFile\Project\offices\pass-lite
.\sync-web-assets.ps1
```

（若未装 Git： `winget install Git.Git`）

---

## 第二步：在 GitHub 新建仓库

1. 打开 [https://github.com/new](https://github.com/new)
2. 仓库名例如：`coffice-pass-lite`
3. 选 **Private**（推荐，含通行相关代码）
4. **不要**勾选 “Add a README”（保持空仓库）
5. 创建仓库，记下地址，例如：  
   `https://github.com/你的用户名/coffice-pass-lite.git`

---

## 第三步：首次推送代码

在 PowerShell 中（把下面的用户名、仓库名改成你的）：

```powershell
cd D:\LiJinWorkFile\Project\offices\pass-lite

git init
git add .
git commit -m "pass-lite: GitHub Actions 云端构建"
git branch -M main
git remote add origin https://github.com/GreenGrasslandChef/coffice-pass-lite.git
git push -u origin main
```

若提示 `remote origin already exists` 或地址错了：

```powershell
git remote set-url origin https://github.com/GreenGrasslandChef/coffice-pass-lite.git
git push -u origin main
```

首次 `git push` 会弹出浏览器或要求输入 GitHub 账号 / Personal Access Token。

> 若公司电脑不能 `git push`，可把 `pass-lite` 文件夹打成 zip，在家用电脑解压后再执行上述 git 命令。

---

## 第四步：运行构建并下载 APK

1. 打开 GitHub 仓库页面 → 顶部 **Actions**
2. 左侧选 **Build Pass Lite APK**
3. 右侧 **Run workflow** → 再点绿色 **Run workflow**
4. 等待约 3～8 分钟，点开本次运行记录
5. 页面底部 **Artifacts** → 下载 **pass-lite-debug-apk**（zip 里是 `app-debug.apk`）
6. 传到手机安装（需允许“未知来源应用”）

**以后每次改了 `web/` 里的页面**，重新 `git add` / `commit` / `push` 后，再跑一遍 Actions 即可得到新 APK。

---

## 手机使用说明

1. 安装 `app-debug.apk`
2. 首次打开：输入与大管家 **相同的手机号、密码**
3. 若提示缺项目：在「项目 ID」填原 App 里选的写字楼项目（可先留空试自动拉列表）
4. 之后打开会 **自动登录并直接显示通行二维码**（约 15 秒刷新）

---

## 常见问题

| 现象 | 处理 |
|------|------|
| Actions 里看不到工作流 | 确认已 push 含 `.github/workflows/build-apk.yml` 的 `main` 分支 |
| 构建失败 | 打开失败记录里红色步骤，把日志最后几十行发给维护者 |
| 安装提示未签名 / 无法安装 | 这是 debug 包，在系统设置里允许安装未知应用；部分企业机可能禁止，需 IT 放行 |
| 登录失败 | 检查账号密码；若公司改了登录策略，可能仍需官方 App |

---

## 安全提示

- 仓库建议 **私有**，不要公开手机号、Token。
- APK 与官方使用同一 `opapp.grandjoy.com` 接口，请遵守公司规定。