# 英语测试 · 四六级 / 雅思

一个纯前端、完全离线的英语单词自测应用：单文件 HTML，双击即用，无需安装、无需联网、无需后端。

词库分为 **四级 / 六级 / 雅思** 三套，均已剔除**高考 3500 大纲词汇**，只保留对应考试真正需要记的词。覆盖 **看中文选英文**、**看英文选中文**、**看音标拼写** 三种题型，做完立刻给出用时与正确率统计。

![首页](screenshots/setup.png)

## 功能

| 功能 | 说明 |
| --- | --- |
| 词库分离 | 四级 1836 词、六级 1902 词、雅思 3825 词，三套独立选择 |
| 剔除基础词 | 三套词库都去掉了高考 3500 大纲词汇（3740 个基础词） |
| 看中文选英文 | 题干为中文释义，5 个英文单词选项 |
| 看英文选中文 | 题干为单词 + 音标，5 个中文释义选项 |
| 看音标拼写 | 显示中文释义与音标，手动拼出英文单词，回车判分 |
| 干扰项 | 从同一词库随机抽词，并自动排除与正确答案释义重复的词，避免出现两个正确答案 |
| 题量自定义 | 10 / 20 / 30 / 50 一键选，或输入 5–100 任意数量 |
| 限时模式 | 每题倒计时 5 / 7 / 10 秒，超时自动判错并跳下一题（仅选择题，无拼写） |
| 成绩统计 | 正确率环形图、总用时、平均每题用时、分题型正确率 |
| 错题回顾 | 列出全部错题（词、音标、释义、你的答案），可一键「重练错题」 |
| 键盘操作 | `1`–`5` 选择答案，`Enter` 下一题 |
| 深浅主题 | 深色 / 浅色主题切换，首屏无闪烁，移动端自适应 |
| 本地记录 | 上次成绩、累计练习题量、最佳正确率（localStorage） |

## 截图

| 看中文选英文 | 看音标拼写 |
| --- | --- |
| ![选择题](screenshots/quiz-choice.png) | ![拼写题](screenshots/quiz-spell.png) |

| 成绩统计 | 移动端 |
| --- | --- |
| ![结果页](screenshots/result.png) | ![移动端](screenshots/mobile.png) |

限时模式（每题 7 秒倒计时）：

![限时模式](screenshots/timed.png)

## 使用

直接双击打开 `英语测试.html` 即可（Chrome / Edge / Firefox / Safari 均可）。

这个单文件内部已经内联了词库、样式与全部逻辑，可以随意拷贝到 U 盘或手机浏览器离线使用。

测试模式有两种：

- **普通模式**：三种题型都可选，不限时，拼写题按 `Enter` 判分。
- **限时模式**：只出「看英选中 / 看中选英」选择题（每题 5 个选项），每题倒计时可选 5 / 7 / 10 秒；倒计时归零自动判为错误、高亮正确答案并跳到下一题，错题记录里会标注「（超时）」。

## 词库说明

| 词库 | 唯一词条 | 剔除高考 3500 | 最终 | 说明 |
| --- | --- | --- | --- | --- |
| 四级 CET-4 | 4542 | 2706 | **1836** | — |
| 六级 CET-6 | 3991 | 1087 | **1902** | 另剔除与四级重复的 1002 词 |
| 雅思 IELTS | 5253 | 1428 | **3825** | 与四六级有部分重叠，属考纲正常现象 |

"高中及以下"过滤集采用**高考 3500 大纲词汇**：`GaoZhong_2`（3665 词，高考核心）+ `GaoZhong_3`（2337 词，拓展），合并去重后共 3740 词。只要某个词在这份大纲里出现过，就会从考试词库中剔除。

> 早先版本用过"四套教材并集"（6100 词）作为过滤集，覆盖过宽，会把 `abstract`、`abruptly` 这类四六级词也剔掉，因此改为只按高考大纲过滤。

## 安卓版（APK）

打包好的安装包在 `dist/android/英语测试.apk`，约 0.25 MB。

| 项目 | 值 |
| --- | --- |
| 包名 | `com.xmi.englishtest` |
| 版本 | 1.0 |
| 最低系统 | Android 5.0（建议 Android 7.0+，WebView 需较新） |
| 权限 | 无（完全离线，不联网） |
| 签名 | 自签名（v1 + v2 + v3），非商店渠道需允许"未知来源" |

安装方式：把 APK 传到手机（数据线 / 微信 / QQ / 网盘），点击安装，按提示允许安装未知来源应用。

实现方式：原生 Activity + 系统 WebView，把单文件版网页内联进 `assets/index.html`，用 `loadDataWithBaseURL` 以固定 https 源加载（保证 localStorage 可用）。

重新打包：

```bash
# 1. 生成网页版
node tools/bundle.mjs

# 2. 下载 Android SDK 组件（build-tools 34 + platform 34，约 116 MB）
node tools/android/fetch-sdk.mjs

# 3. 构建并签名 APK（需要 JDK 21，此处使用 Android Studio 自带的 JDK）
#    由于脚本含中文，Windows PowerShell 5.1 请用下面的方式执行
$code = [System.IO.File]::ReadAllText("tools\android\build-apk.ps1", [System.Text.Encoding]::UTF8)
Invoke-Expression $code
```

> 证书在 `tools/android/release.keystore`（密码 `englishtest2026`）。升级已安装应用必须用同一个证书，请勿删除。

## 项目结构

```
├── 英语测试.html           # 网页版：内联全部资源，双击即用
├── index.html              # 开发版页面
├── style.css               # 样式（深/浅色主题、响应式）
├── app.js                  # 界面与交互逻辑
├── quiz-core.js            # 出题核心（纯函数，可单测）
├── vocab-data.js           # 词库数据（由脚本从开源词书生成）
├── screenshots/            # 截图
└── tools/
    ├── build-vocab.mjs     # 抓取词书 → 过滤基础词 → 生成 vocab-data.js
    ├── test-core.mjs       # 出题逻辑校验（题量、选项、题型分布等）
    ├── bundle.mjs          # 打包成单文件 HTML
    ├── build-app.mjs       # 组装桌面版（Electron 运行时 + 页面）
    ├── download-electron.mjs # 下载 Electron 发行包
    ├── make-icon.mjs       # 生成应用图标
    ├── make-previews.mjs   # 生成自动化预览页（截图用）
    └── electron/           # 桌面版外壳（main.js / 启动器 / 图标）
```

## 桌面版（Windows）

打包好的应用在 `dist/英语测试/` 下，约 311 MB：

```
dist/英语测试/
├── 英语测试.exe        # 双击启动（原生启动器）
├── core.exe           # Electron 运行时
├── resources/app/     # 页面 + 壳代码
└── 使用说明.txt
```

- 整个文件夹可以整体移动或拷到 U 盘，`英语测试.exe` 与 `core.exe` 必须放在同一目录。
- 启动器会带上 `--no-sandbox --disable-gpu`：这是纯离线单窗口应用，不需要 Chromium 沙箱和 GPU 加速，可兼容老机器、虚拟机与受限环境。
- 用户数据（历史成绩、设置）保存在 `%APPDATA%\英语测试`。

重新打包：

```bash
# 1. 生成网页版（桌面版会把这个文件作为 index.html）
node tools/bundle.mjs

# 2. 下载 Electron 发行包（约 151 MB，解压到 tools/.build）
node tools/download-electron.mjs tools/.build/electron.zip
Expand-Archive tools/.build/electron.zip tools/.build/electron-dist -Force

# 3. 生成图标（需要 Chrome）与启动器（需要 .NET Framework 的 csc.exe）
node tools/make-icon.mjs tools/electron/icon.png tools/electron/icon.ico
csc /target:winexe /out:tools/electron/launcher.exe /win32icon:tools/electron/icon.ico /r:System.Windows.Forms.dll tools/electron/Launcher.cs

# 4. 组装应用目录
node tools/build-app.mjs
```

## 本地开发与构建

需要 Node.js 18+。

```bash
# 重新生成词库（会下载 45 本教材词书 + 四六级/雅思词书，缓存到 tools/.cache）
node tools/build-vocab.mjs

# 校验出题逻辑
node tools/test-core.mjs

# 打包成单文件 英语测试.html
node tools/bundle.mjs
```

开发时直接打开 `index.html` 即可；改完源码后运行 `node tools/bundle.mjs` 重新生成发布版。

## 数据来源

词库取自开源项目 [KyleBing/dict](https://github.com/KyleBing/dict) 的 CET4 / CET6 / IELTS 词书及各类教材词书，构建脚本做了以下处理：

- 只保留单词条（去掉短语、例句），保留释义与美式/英式音标
- 清洗释义：去掉英文解释、控制义项数量与长度
- 音标只保留第一个读音变体
- 按小写词形去重，剔除出现在高考 3500 大纲词表中的词
- 六级池再剔除与四级重复的词

词书内容版权归原项目及相应词典来源所有，本项目仅用于个人学习。

## License

未指定开源许可证，转载请注明来源。
