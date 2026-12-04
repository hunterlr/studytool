<template>
  <view class="page dhome">
    <view :style="{ height: statusBar }"></view>

    <view v-if="child" class="kid">
      <view class="av">{{ child.nickname.slice(0, 1) }}</view>
      <view class="who">
        <text class="nm">{{ child.nickname }}</text>
        <text class="gd">{{ gradeLabel(child.grade) }} · {{ child.term }}</text>
      </view>
    </view>

    <view v-if="!child && !loading" class="emptybox">
      <text class="eb">还没有孩子档案</text>
      <text class="hint center">先到「我的」添加孩子，再回来选听写范围。</text>
    </view>

    <view v-else-if="error && !sessions.length" class="emptybox">
      <text class="eb">{{ error }}</text>
      <view class="btn btn-plain retry" @tap="loadData">重新加载</view>
    </view>

    <template v-else>
      <view class="subj">
      <view class="big en" @tap="go('en')">
        <text class="ghost">A</text>
        <text class="tagline">英语</text>
        <view>
          <text class="t">英语听写</text>
          <text class="d">看中文写词 · 听音写词</text>
        </view>
      </view>
      <view class="big zh" @tap="go('zh')">
        <text class="ghost">文</text>
        <text class="tagline">语文</text>
        <view>
          <text class="t">语文听写</text>
          <text class="d">看拼音写词 · 听音写词</text>
        </view>
      </view>
    </view>

    <view class="cell-group">
      <view class="cell" @tap="goWrong">
        <text>错词本</text>
        <view class="v">错 {{ wrongCount }} 个<text class="arrow">›</text></view>
      </view>
    </view>

    <text class="list-title">最近三次</text>
    <view class="cell-group">
      <view v-for="item in sessions" :key="item.id" class="cell recent" @longpress="confirmDeleteSession(item)">
        <text class="d">{{ dayLabel(item.finishedAt) }}</text>
        <text class="r">{{ item.textbookTitle }} · {{ item.lessonCount }} 课</text>
        <text class="s">{{ item.correct }}/{{ item.total }}</text>
      </view>
<view v-if="!sessions.length" class="cell empty">还没有记录</view>
      </view>
      <text v-if="sessions.length" class="hint center deletenote">长按一条记录可以删除</text>
    </template>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client'
import { gradeLabel } from '../../config/subjects'
import { useFamilyStore } from '../../store/family'

const family = useFamilyStore()
const sessions = ref([])
const wrongCount = ref(0)
const loading = ref(false)
const error = ref('')

const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
const statusBar = `${info.statusBarHeight || 20}px`
const child = computed(() => family.currentChild)

onShow(() => {
  loadData()
})

onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    await family.load()
    if (!child.value) return
    const [list, wrong] = await Promise.all([
      api.getSessions(child.value.id, 3),
      api.getWrongWords(child.value.id),
    ])
    sessions.value = list.items
    wrongCount.value = wrong.items.length
  } catch (err) {
    error.value = err.message || '网络不太好，请再试一次'
    uni.showToast({ title: error.value, icon: 'none' })
  } finally {
    loading.value = false
  }
}

function go(subject) {
  if (!child.value) {
    uni.showToast({ title: '先把孩子加进来', icon: 'none' })
    return
  }
  uni.navigateTo({ url: `/pages/dictation/range?subject=${subject}` })
}

function goWrong() {
  if (!child.value) return
  uni.navigateTo({ url: `/pages/dictation/wrong?childId=${child.value.id}` })
}

function confirmDeleteSession(item) {
  uni.showModal({
    title: '删除这次听写记录？',
    content: '只删记录，错词和打卡不受影响',
    confirmText: '删除',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await api.deleteSession(item.id)
        sessions.value = sessions.value.filter((row) => row.id !== item.id)
      } catch (err) {
        uni.showToast({ title: err.message || '删不掉，请再试一次', icon: 'none' })
      }
    },
  })
}

function dayLabel(ms) {
  const d = new Date(ms)
  const today = new Date()
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  if (sameDay(d, today)) return '今天'
  const yesterday = new Date(today.getTime() - 86400000)
  if (sameDay(d, yesterday)) return '昨天'
  return `${d.getMonth() + 1}-${d.getDate()}`
}
</script>

<style lang="scss" scoped>
.dhome {
  padding-top: 0;
}
.kid {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin: 20rpx 0 24rpx;
}
.kid .av {
  width: 64rpx;
  height: 64rpx;
  border-radius: 18rpx;
  background: linear-gradient(150deg, #3b6ef5, #5b8cff);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26rpx;
  font-weight: 700;
}
.who {
  display: flex;
  flex-direction: column;
}
.nm {
  font-size: 29rpx;
  font-weight: 700;
}
.gd {
  font-size: 22rpx;
  color: var(--c-sub);
}
.subj {
  display: flex;
  gap: 20rpx;
  margin-bottom: 20rpx;
}
.big {
  position: relative;
  overflow: hidden;
  flex: 1;
  height: 210rpx;
  border-radius: 28rpx;
  padding: 26rpx;
  color: #fff;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.ghost {
  position: absolute;
  right: 6rpx;
  bottom: -22rpx;
  font-size: 138rpx;
  line-height: 1;
  font-weight: 700;
  opacity: 0.16;
  pointer-events: none;
}
.big.en {
  background: linear-gradient(150deg, #18a978, #3fc79a);
  box-shadow: 0 16rpx 34rpx rgba(24, 169, 120, 0.24);
}
.big.zh {
  background: linear-gradient(150deg, #f08c3c, #f5ac6b);
  box-shadow: 0 16rpx 34rpx rgba(240, 140, 60, 0.24);
}
.tagline {
  align-self: flex-start;
  font-size: 21rpx;
  background: rgba(255, 255, 255, 0.22);
  border-radius: 999rpx;
  padding: 2rpx 16rpx;
}
.t {
  display: block;
  font-size: 36rpx;
  font-weight: 700;
}
.d {
  display: block;
  font-size: 22rpx;
  opacity: 0.92;
  margin-top: 4rpx;
}
.list-title {
  display: block;
  font-size: 23rpx;
  color: var(--c-sub);
  margin: 6rpx 0 12rpx 6rpx;
}
.recent .d {
  width: 108rpx;
  font-size: 23rpx;
  color: var(--c-muted);
  flex: none;
}
.recent .r {
  flex: 1;
  min-width: 0;
  font-size: 25rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.recent .s {
  flex: none;
  color: var(--c-green);
  background: var(--c-green-soft);
  border-radius: 999rpx;
  padding: 2rpx 16rpx;
  font-weight: 700;
  font-size: 23rpx;
}
.empty {
  color: var(--c-muted);
  font-size: 25rpx;
}
.emptybox {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 140rpx 30rpx;
  text-align: center;
}
.emptybox .eb {
  font-size: 29rpx;
  font-weight: 700;
}
.emptybox .retry {
  margin-top: 24rpx;
  width: 260rpx;
  height: 76rpx;
}
.deletenote {
  display: block;
  margin-top: -6rpx;
}
</style>
