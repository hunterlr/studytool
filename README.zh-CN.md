# 家庭学习 · StudyTool

> 面向家长的微信小程序：听写、错题本、背诵复习、速查卡、打卡与家长视图。
> uni-app（Vue 3）+ 自建 Fastify / Prisma / MySQL 服务端。

**English:** [README.md](README.md)

<p align="center">
  <img src="screenshots/ui-01-home.png" width="24%">
  <img src="screenshots/ui-02-dictation.png" width="24%">
  <img src="screenshots/ui-05-cards.png" width="24%">
  <img src="screenshots/ui-07-parent.png" width="24%">
</p>

## 解决什么问题

听写是家长没法外包的那部分作业：每天二十分钟，写完就扔，唯一记录是没人再翻的本子。孩子
写错的词恰恰是最该重复的词，可这些信息每晚都被丢掉。

这个小程序把那本本子留下来：家长选课本 → 单元 → 词表，跑一次听写，错的词进错题本，带上
错因标签（写错 / 混淆 / 不会）和一张作业纸照片。错题本再喂给复习计划，下次听写就从真正
错过的词里出。

## 功能

| 模块 | 行为 |
|---|---|
| 听写 | 选课本 → 单元 → 词范围；逐词朗读，孩子写，家长判对错 |
| 错题本 | 按孩子、按科目；错因标签、拍照附件、编辑与合并重复项 |
| 复习 | 错词与古诗文的间隔重复，每天一个队列，有完成记录 |
| 背诵 | 古诗文填空与全文两种模式 |
| 速查卡 | 公式、词汇、语法点卡片，可搜索、可收藏 |
| 打卡 | 每日连续天数，家长可见 |
| 家长视图 | 每个孩子的进度、最近听写、正确率趋势、按错因分布 |
| 分享 | 卡片或成绩分享给微信联系人或群 |

13 个页面，一个微信身份，一个家庭可挂多个孩子。

## 结构

```
app/          uni-app（Vue 3 + Vite），只编译 mp-weixin
  src/pages/  index · dictation · mistakes · review · cards · records · parent · child · me …
  src/api/    请求封装，带 JWT 续期
server/       Fastify 5 · Prisma 6 · MySQL 8
  src/routes/ /api/v1 下的 REST：auth、family、children、textbooks、dictation、
              mistakes、review、cards、records、uploads
  prisma/     20 个模型：Edition/Textbook/Unit/Lesson/Word、Family/Member/Child、
              DictationSession、WrongWord、Mistake、ReasonTag、ReviewItem、Poem、Card …
  tools/      import-content：JSON 词表导入数据库
data/         内容源文件：各课本词表、古诗文、速查卡
deploy/       systemd、Caddyfile、备份脚本
```

**没有云函数。** 服务端就是一个 Node 进程 + 一台 MySQL，因为数据是孩子的作业，这个项目
的意义就在于数据在自己手里。登录走微信 `code2session` 换 JWT，客户端不保存微信 session_key。

内容以 JSON 文件形式放在 `data/`，由 `server/tools/import-content` 导入。这样改一个错字是
一行 diff，而不是直接改数据库；词表也能在提交里被审阅。

## 跑起来

```bash
# 服务端
cd server
cp .env.example .env          # DATABASE_URL、JWT_SECRET（≥32 位）、WX_APPID/WX_SECRET
npm install
npx prisma migrate dev
npm run seed
npm run import -- ../data/words.sample.json
npm run dev                   # http://127.0.0.1:3000

# 客户端
cd app
npm install
npm run dev:mp-weixin         # 用微信开发者工具打开 app/dist/dev/mp-weixin
```

测试：`server/` 和 `app/` 下各自 `npm test`（Vitest）。

`data/*.sample.json` 是词表、古诗文、速查卡的格式样例；真实课本内容不在本仓库。

## 几点取舍

- **只做一个平台。** 客户端只编译 `mp-weixin`，不维护 H5 和 App 两套。
- **校验放在服务端。** 权限、孩子归属、频率限制都在 Fastify 里做，小程序包不是信任边界。
- **照片不公开。** 错题照片走鉴权路由，不当静态文件直接暴露。
- **明确暂缓。** 拍照识别与 AI 批改在计划里但没做；没有它们，错题本照样能用。