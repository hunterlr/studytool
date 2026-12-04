<template>
  <view class="page wrong">
    <AppBar title="错词本" />

    <view class="body">
      <view class="filters">
        <view :class="{ on: subject === '' }" @tap="setSubject('')">全部</view>
        <view :class="{ on: subject === 'en' }" @tap="setSubject('en')">英语</view>
        <view :class="{ on: subject === 'zh' }" @tap="setSubject('zh')">语文</view>
        <view class="due" :class="{ on: dueOnly }" @tap="toggleDue">只看未掌握</view>
      </view>

      <view v-if="loading && !items.length" class="empty">
        <text>正在加载…</text>
      </view>
      <view v-else-if="!items.length" class="empty">
        <text>错词本是空的</text>
        <text class="hint center">听写出错或用了提示的词，会出现在这里。</text>
      </view>

      <view v-else class="cell-group">
        <view v-for="item in items" :key="item.id" class="cell ww" @tap="toggleMastered(item)" @longpress="confirmDelete(item)">
          <view class="info">
            <text class="w">{{ item.text }}</text>
            <text class="meta">{{ subjectLabel(item.subject) }} · {{ item.lessonTitle }}</text>
          </view>
          <view class="right">
            <text class="cnt" :class="{ ok: item.mastered }">{{ masteredLabel(item) }}</text>
            <text class="date">{{ dayLabel(item.lastWrongAt) }}</text>
            <text class="act">{{ item.mastered ? '取消掌握' : '标掌握' }}</text>
          </view>
        </view>
      </view>

      <text v-if="items.length" class="hint">连续 2 次听写对，自动标为已掌握；点一行可以手动改。</text>
      <text v-if="items.length" class="hint">长按一行可以把这个错词删掉；以后再听错还会回来。</text>
      <text v-if="items.length" class="hint">错词听写一次只练一本课本的词，会从第一本书开始。</text>
    </view>

    <view v-if="items.length" class="footbar">
      <view class="btn btn-green" @tap="startWrong">错词听写</view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { useFamilyStore } from '../../store/family'
import { useDictationStore } from '../../store/dictation'

const family = useFamilyStore()
const dictation = useDictationStore()

const childId = ref('')
const subject = ref('')
const dueOnly = ref(false)
const items = ref([])
const busyId = ref('')
const loading = ref(false)

let reqSeq = 0
// 长按删除后可能还会补一个 tap，短时间内忽略，免得顺手改了掌握状态
let longPressedAt = 0

onLoad((query) => {
  childId.value = query.childId || ''
})

onShow(async () => {
  try {
    await family.load()
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  }
  if (!childId.value) childId.value = family.currentChild?.id || ''
  await load()
})

async function load() {
  if (!childId.value) return
  const seq = ++reqSeq
  loading.value = true
  try {
    const data = await api.getWrongWords(childId.value, {
      subject: subject.value || undefined,
      dueOnly: dueOnly.value,
    })
    if (seq !== reqSeq) return
    items.value = data.items
  } catch (err) {
    if (seq !== reqSeq) return
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  } finally {
    if (seq === reqSeq) loading.value = false
  }
}

function setSubject(value) {
  subject.value = value
  load()
}

function toggleDue() {
  dueOnly.value = !dueOnly.value
  load()
}

async function toggleMastered(item) {
  if (busyId.value || Date.now() - longPressedAt < 800) return
  busyId.value = item.id
  try {
    const res = await api.setWrongMastered(item.id, !item.mastered)
    item.mastered = res.mastered
    if (dueOnly.value && res.mastered) {
      items.value = items.value.filter((i) => i.id !== item.id)
    }
  } catch (err) {
    uni.showToast({ title: err.message || '改不了，请再试一次', icon: 'none' })
  } finally {
    busyId.value = ''
  }
}

function confirmDelete(item) {
  longPressedAt = Date.now()
  uni.showModal({
    title: `删除「${item.text}」？`,
    content: '删掉后不在错词本里；以后再听错会重新出现',
    confirmText: '删除',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await api.deleteWrongWord(item.id)
        items.value = items.value.filter((row) => row.id !== item.id)
      } catch (err) {
        uni.showToast({ title: err.message || '删不掉，请再试一次', icon: 'none' })
      }
    },
  })
}

function startWrong() {
  // 一次听写只认一本课本：按第一本的课本与学科取，避免混书提交失败
  const first = items.value[0]
  const picked = items.value.filter(
    (i) => i.textbookId === first.textbookId && i.subject === first.subject,
  )
  if (!picked.length) return
  if (picked.length < items.value.length) {
    uni.showToast({ title: `这次先练第一本的 ${picked.length} 个错词`, icon: 'none' })
  }

  const words = picked.map((i) => ({
    id: i.wordId,
    text: i.text,
    subject: i.subject,
    pinyin: i.pinyin,
    phonetic: i.phonetic,
    meaning: i.meaning,
    audioPath: i.audioPath,
    lessonId: i.lessonId,
  }))

  dictation.setRun(
    {
      childId: childId.value,
      subject: first.subject,
      textbookId: first.textbookId,
      lessonIds: [...new Set(picked.map((i) => i.lessonId))],
      mode: 'listen',
      count: 0,
    },
    words,
    words,
  )
  uni.navigateTo({ url: '/pages/dictation/run' })
}

function subjectLabel(code) {
  return code === 'en' ? '英语' : '语文'
}

function masteredLabel(item) {
  return item.mastered ? '已掌握' : `错 ${item.wrongCount} 次`
}

function dayLabel(ms) {
  const d = new Date(ms)
  const today = new Date()
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  if (sameDay(d, today)) return '今天'
  if (sameDay(d, new Date(today.getTime() - 86400000))) return '昨天'
  return `${d.getMonth() + 1}-${d.getDate()}`
}
</script>

<style lang="scss" scoped>
.wrong {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  padding-top: 24rpx;
  padding-bottom: 140rpx;
}
.filters {
  display: flex;
  gap: 14rpx;
  margin-bottom: 20rpx;
  flex-wrap: wrap;
}
.filters view {
  padding: 8rpx 24rpx;
  border: 1rpx solid var(--c-line);
  border-radius: 999rpx;
  font-size: 24rpx;
  background: #fff;
  color: var(--c-sub);
}
.filters view.on {
  border-color: var(--c-blue);
  background: var(--c-blue-soft);
  color: var(--c-blue);
  font-weight: 600;
}
.filters .due {
  margin-left: auto;
}
.ww .info {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.ww .w {
  font-size: 30rpx;
  font-weight: 700;
}
.ww .meta {
  font-size: 22rpx;
  color: var(--c-muted);
  margin-top: 4rpx;
}
.ww .right {
  margin-left: auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
.ww .cnt {
  font-size: 23rpx;
  color: var(--c-orange);
  font-weight: 600;
}
.ww .cnt.ok {
  color: var(--c-green);
}
.ww .date {
  font-size: 21rpx;
  color: var(--c-muted);
  margin-top: 4rpx;
}
.ww .act {
  font-size: 21rpx;
  color: var(--c-blue);
  font-weight: 600;
  margin-top: 6rpx;
}
.empty {
  padding: 140rpx 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  color: var(--c-sub);
  font-size: 28rpx;
}
.center {
  text-align: center;
  margin-top: 12rpx;
}
.hint {
  display: block;
  margin-top: 16rpx;
}
.footbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 20rpx 32rpx 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.btn-green {
  background: var(--c-green);
  color: #fff;
}
</style>
