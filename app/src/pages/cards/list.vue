<template>
  <view class="page card-list">
    <AppBar :title="title" />

    <view class="body">
      <view v-if="!isFav" class="filter">
        <picker mode="selector" :range="gradeLabels" :value="grade - 1" @change="onGrade">
          <view class="chip on">{{ grade }} 年级 ▾</view>
        </picker>
        <view class="chip" :class="{ on: term === '上' }" @tap="setTerm('上')">上</view>
        <view class="chip" :class="{ on: term === '下' }" @tap="setTerm('下')">下</view>
        <view v-if="group" class="chip on">{{ group }}</view>
      </view>

      <view v-if="items.length" class="countline">
        {{ headLabel }}<text v-if="!isFav && groups.length"> / {{ groups.length }} 组</text>
      </view>

      <view v-if="loading && !items.length" class="emptybox">
        <text class="tt">正在加载…</text>
      </view>
      <view v-else-if="error && !items.length" class="emptybox">
        <text class="tt">{{ error }}</text>
        <view class="btn" @tap="load">重新加载</view>
      </view>
      <view v-else-if="!items.length" class="emptybox">
        <view class="ic">□</view>
        <text class="tt">这部分内容还没录入</text>
        <text class="dd">先看看别的分组，或者搜关键词。</text>
        <view class="btn" @tap="backAll">{{ group ? '返回全部分组' : '返回上一页' }}</view>
      </view>

      <block v-for="g in shownGroups" :key="g.unit">
        <view class="grouptitle"><text class="b">{{ g.unit }}</text><text class="c"> · {{ g.items.length }} 张</text></view>
        <view v-for="item in g.items" :key="item.id" class="cl" @tap="openCard(item.id)">
          <view class="main">
            <text class="tt">{{ item.title }}</text>
            <text class="dd">{{ item.summary }}</text>
          </view>
          <text class="tag">{{ item.category }}</text>
          <text class="v">›</text>
        </view>
      </block>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { GRADE_NAMES } from '../../config/subjects'

const gradeLabels = GRADE_NAMES.map((n) => `${n}年级`)
const subject = ref('zh')
const grade = ref(4)
const term = ref('上')
const group = ref('')
const isFav = ref(false)
const childId = ref('')
const items = ref([])
const groups = ref([])
const loading = ref(false)
const error = ref('')

let reqSeq = 0

const title = computed(() => {
  if (isFav.value) return '我的收藏'
  const names = { zh: '语文', ma: '数学', en: '英语' }
  return `${names[subject.value] || ''} · ${grade.value}${term.value === '上' ? '上' : '下'}`
})

const headLabel = computed(() => {
  const scope = isFav.value ? '收藏' : group.value || '全部'
  return `${scope} · 共 ${items.value.length} 张`
})

const shownGroups = computed(() => {
  if (isFav.value) return [{ unit: '收藏的卡', items: items.value }]
  if (!groups.value.length) return []
  return groups.value.map((g) => ({
    unit: g.unit,
    items: items.value.filter((item) => item.unit === g.unit),
  }))
})

onLoad(async (query) => {
  isFav.value = query.favorites === '1'
  if (query.childId) childId.value = query.childId
  if (query.subject) subject.value = query.subject
  if (query.grade) grade.value = Number(query.grade)
  if (query.term) term.value = safeDecode(query.term)
  if (query.group) group.value = safeDecode(query.group)
  await load()
})

function safeDecode(value) {
  try {
    return decodeURIComponent(value)
  } catch (e) {
    return value
  }
}

async function load() {
  const seq = ++reqSeq
  loading.value = true
  error.value = ''
  try {
    if (isFav.value) {
      const data = await api.getFavorites(childId.value)
      if (seq !== reqSeq) return
      items.value = data.items
      return
    }
    const data = await api.getCards(subject.value, grade.value, term.value, group.value)
    if (seq !== reqSeq) return
    items.value = data.items
    groups.value = data.groups
  } catch (err) {
    if (seq !== reqSeq) return
    error.value = err.message || '没拉到卡片'
    uni.showToast({ title: error.value, icon: 'none' })
  } finally {
    if (seq === reqSeq) loading.value = false
  }
}

function onGrade(e) {
  grade.value = Number(e.detail.value) + 1
  load()
}

function setTerm(next) {
  if (term.value === next) return
  term.value = next
  load()
}

function openCard(id) {
  uni.navigateTo({ url: `/pages/cards/detail?id=${id}` })
}

function backAll() {
  if (!group.value) {
    uni.navigateBack()
    return
  }
  group.value = ''
  load()
}
</script>

<style lang="scss" scoped>
.card-list {
  padding-top: 0;
}
.body {
  padding-top: 20rpx;
}
.countline {
  font-size: 22rpx;
  color: var(--c-sub);
  margin: 0 6rpx 14rpx;
}
.filter {
  display: flex;
  gap: 14rpx;
  margin-bottom: 16rpx;
}
.chip {
  font-size: 23rpx;
  padding: 10rpx 22rpx;
  border-radius: 999rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  color: var(--c-sub);
}
.chip.on {
  background: var(--c-blue-soft);
  border-color: #c9d7ff;
  color: var(--c-blue);
  font-weight: 600;
}
.grouptitle {
  margin: 24rpx 6rpx 12rpx;
  font-size: 23rpx;
  color: var(--c-sub);
}
.grouptitle .b {
  color: var(--c-ink);
  font-size: 25rpx;
  font-weight: 700;
}
.cl {
  display: flex;
  align-items: flex-start;
  gap: 14rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 20rpx;
  padding: 22rpx;
  margin-bottom: 14rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.cl .main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.cl .tt {
  font-size: 28rpx;
  font-weight: 600;
  line-height: 1.4;
}
.cl .dd {
  font-size: 22rpx;
  color: var(--c-sub);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tag {
  flex: none;
  font-size: 20rpx;
  color: var(--c-teal);
  background: var(--c-teal-soft);
  border-radius: 999rpx;
  padding: 2rpx 14rpx;
  margin-top: 4rpx;
}
.cl .v {
  color: var(--c-muted);
  font-size: 24rpx;
  margin-top: 6rpx;
}
.emptybox {
  padding: 140rpx 40rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.emptybox .ic {
  width: 120rpx;
  height: 120rpx;
  border-radius: 36rpx;
  border: 1rpx dashed #cfd8e8;
  background: #fff;
  color: #b9c3d6;
  font-size: 44rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 22rpx;
}
.emptybox .tt {
  font-size: 29rpx;
  font-weight: 700;
}
.emptybox .dd {
  font-size: 23rpx;
  color: var(--c-sub);
  margin: 8rpx 0 26rpx;
}
.emptybox .btn {
  width: 300rpx;
  height: 84rpx;
  border-radius: var(--radius-btn);
  border: 1rpx solid #b7dbe4;
  color: var(--c-teal);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 27rpx;
}
</style>