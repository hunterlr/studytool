# StudyTool · 家庭学习

**English** | [中文](#中文摘要)

> A WeChat mini program for parents of primary-school children: nightly dictation, a mistake book
> that actually gets reviewed, recitation scheduling, and a parent view.
> uni-app (Vue 3) client + self-hosted Fastify/Prisma/MySQL server.

<p align="center">
  <img src="screenshots/ui-01-home.png" width="24%">
  <img src="screenshots/ui-02-dictation.png" width="24%">
  <img src="screenshots/ui-05-cards.png" width="24%">
  <img src="screenshots/ui-07-parent.png" width="24%">
</p>

## Why it exists

Dictation is the part of primary-school homework that parents cannot delegate. It happens every
night, it takes twenty minutes, and the only record of it is a paper notebook that nobody reads
again. The words a child gets wrong are exactly the words that need repeating, and that
information is thrown away every evening.

This app keeps that record. A parent picks a textbook unit, runs a dictation session, and the
wrong words land in a mistake book with a reason tag ("misspelled", "confused with another word",
"didn't know it") and an optional photo of the paper. The mistake book then feeds a review
schedule, so the next session is built from what the child actually got wrong.

## What it does

| Area | Behaviour |
|---|---|
| Dictation | Pick a textbook → unit → word range; the app reads each word, the child writes, the parent marks right/wrong |
| Mistake book | Per child, per subject; reason tags, photo attachments, edit and merge duplicates |
| Review | Spaced repetition over wrong words and poems, with a daily queue and a completion record |
| Recitation | Poem and classical-text passages with fill-in-the-blank and full-text modes |
| Quick-reference cards | Tappable cards for formulas, vocabulary and grammar points, searchable |
| Check-in | Daily streak, visible to the parent |
| Parent view | Per-child progress, recent sessions, accuracy trend, mistakes by reason |
| Sharing | Share a card or a result to a WeChat contact or group |

Thirteen pages, one WeChat identity, multiple children per family account.

## Architecture

```
app/          uni-app, Vue 3 + Vite, build target mp-weixin only
  src/pages/  index · dictation · mistakes · review · cards · records · parent · child · me · …
  src/api/    request wrapper with JWT refresh
server/       Fastify 5 · Prisma 6 · MySQL 8
  src/routes/ REST under /api/v1: auth, family, children, textbooks, dictation,
              mistakes, review, cards, records, uploads
  prisma/     20 models — Edition/Textbook/Unit/Lesson/Word, Family/Member/Child,
              DictationSession, WrongWord, Mistake, ReasonTag, ReviewItem, Poem, Card, …
  tools/      import-content: JSON word lists → database
data/         content source files: per-textbook word lists, poems, cards
deploy/       systemd unit, Caddyfile, backup script
```

**No cloud functions.** The server is a single Node process behind Caddy with a MySQL instance
next to it, because the data is a child's schoolwork and the point of the project was to own it.
Auth is WeChat `code2session` → JWT; the client never stores a WeChat session key.

Content is versioned as JSON files under `data/`, imported by `server/tools/import-content`.
That keeps a textbook correction to a one-line diff instead of a database edit, and it means the
word lists can be reviewed in a pull request.

## Running it

```bash
# server
cd server
cp .env.example .env          # DATABASE_URL, JWT_SECRET (>= 32 chars), WX_APPID/WX_SECRET
npm install
npx prisma migrate dev
npm run seed
npm run import -- ../data/words.sample.json
npm run dev                   # http://127.0.0.1:3000

# client
cd app
npm install
npm run dev:mp-weixin         # then open app/dist/dev/mp-weixin in WeChat DevTools
```

Tests: `npm test` in both `server/` and `app/` (Vitest).

`data/*.sample.json` shows the expected shape for word lists, poems and cards. The real textbook
files are not included in this repository.

## Notes

- **One platform on purpose.** The client builds only for `mp-weixin`; there is no H5 or App
  build to keep in sync.
- **Server-side enforcement.** Entitlements, child ownership and rate limits are checked in
  Fastify, not in the client, because a mini program bundle is not a trust boundary.
- **Photos stay private.** Uploaded mistake photos are served through an authenticated route, not
  as static files.
- **Deferred by design.** Photograph-to-recognise and AI-assisted grading are planned but not
  built; the mistake book works without them.

---

## 中文摘要

面向小学家长的微信小程序：每晚听写、错题本、背诵复习、速查卡、打卡和家长视图。uni-app（Vue 3）
客户端 + 自建 Fastify / Prisma / MySQL 服务端。

听写是家长没法外包的那部分作业：每天二十分钟，写完就扔，唯一记录是没人再翻的本子。孩子写错的
词恰恰最该重复，可这信息每晚都被丢掉。

这个小程序把那本本子留下来：选课本 → 单元 → 词表，跑一次听写，错的词进错题本，带错因标签和
作业纸照片；错题本再喂给复习计划，下次就从真正错过的词里出题。

完整中文说明见 [README.zh-CN.md](README.zh-CN.md)。
