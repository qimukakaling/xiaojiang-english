# 小酱英语巩固训练 v2｜一次部署，之后只换题库

## 这次要不要重新部署？
要。只需要这一次，把旧版训练平台替换成 v2。

以后每天学习新内容后，不需要再改 GitHub 代码。只要在 ChatGPT 里生成“今晚 Pad 巩固题”，复制 JSON 到家长中心即可。

## 最简单的更新方法
1. 解压这个 zip。
2. 打开 GitHub 仓库 `qimukakaling/xiaojiang-english`。
3. 选择 Add file → Upload files。
4. 把本压缩包解压后的这些内容上传到仓库根目录：
   - index.html
   - app.js
   - style.css
   - default_deck.json
   - manifest.webmanifest
   - service-worker.js
   - assets 文件夹中的两个图标（如果 GitHub 已有同名图标，可不重复上传）
5. GitHub 会提示同名文件被替换。提交 Commit changes。
6. GitHub Pages 会自动重新发布，不需要重新设置 Pages。
7. 等 1～3 分钟后刷新原网址。

原网址仍然是：
https://qimukakaling.github.io/xiaojiang-english/

## 如果刷新后还是旧页面
这是 PWA/Service Worker 缓存造成的。先在浏览器里强制刷新；安卓端可关闭该页面后重新打开。v2 已更换缓存版本，通常会自动更新。

## v2 的训练流程
- 自动显示一个场景
- 显示并朗读英文问题
- 小酱点“开始回答”
- 说完再点“说完并判断”
- 浏览器把语音识别成文字
- 与标准答案比对
- 显示“说对啦 / 很接近 / 再想一想”
- 如果卡住，可点“给我一点提示”
- 再不会可点“看答案”，网页显示并慢速朗读完整答案
- 家长中心记录是否独立完成、看过答案、识别内容、提示次数

## 浏览器
语音识别在 Chrome 上兼容性通常最好。系统浏览器如果能正常识别也可以继续用。

## 每天更新题库
以后只要在 ChatGPT 里说：
“生成今晚 Pad 巩固题。”

ChatGPT 会给出一份完整 JSON。复制到：
家长中心 → 导入今晚的新题库 → 导入今天训练

不需要再打开 GitHub。
