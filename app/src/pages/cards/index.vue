<template>
  <view class="page cards-home">
    <view :style="{ height: statusBar }"></view>
    <view class="chead">
      <view>
        <text class="ctitle">速查</text>
        <text class="csub">按主题整理的知识卡，考前翻一翻</text>
      </view>
    </view>

    <view class="body">
      <view class="searchbox" @tap="goSearch">
        <view class="mg"></view>
        <text>搜知识点、语法、公式、方法</text>
      </view>

      <view v-if="!child" class="emptybox">
        <text class="etitle">还没有孩子档案</text>
        <text class="hint center">先到「我的」添加孩子，速查卡会按年级和学期显示。</text>
      </view>

      <template v-else>
        <view class="sec-head">
          <text class="sec-title">{{ child.grade }} 年级 · {{ child.term }}学期</text>
          <text class="sec-more">共 {{ totalCards }} 张</text>
        </view>
        <view class="subjrow">
        <view
          v-for="item in subjects"
          :key="item.code"
          class="s"
          :class="{ off: !item.count }"
          @tap="openSubject(item)"
        >
          <view class="ic" :style="{ background: colorOf(item.code) }">{{ item.name.slice(0, 1) }}</view>
          <text class="nm">{{ item.name }}</text>
          <text class="ct">{{ item.count }} 张</text>
        </view>
      </view>

      <view v-if="recent.length" class="sect"><text class="tt">最近查看</text><text class="more">{{ recent.length }} 条</text></view>
      <view class="recent">
        <view v-for="item in recent" :key="item.id" class="r" @tap="openCard(item.id)">
          <view class="mid">
            <text class="tt">{{ item.title }}</text>
            <text class="dd">{{ subjectName(item.subject) }} · {{ item.category }}</text>
          </view>
          <text class="v">›</text>
        </view>
      </view>

      <view class="favline" @tap="openFavorites">
        <text class="ic">★</text>
        <text>我的收藏</text>
        <text class="v">{{ favorites }} 张 ›</text>
      </view>
      </template>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client'
import { useFamilyStore } from '../../store/family'
import { readRecent, subjectName } from '../../utils/recentCards'

const family = useFamilyStore()
const subjects = ref([
  { code: 'zh', name: '语文', count: 0 },
  { code: 'ma', name: '数学', count: 0 },
  { code: 'en', name: '英语', count: 0 },
])
const favorites = ref(0)
const recent = ref([])

const child = computed(() => family.currentChild)
const totalCards = computed(() => subjects.value.reduce((n, s) => n + (s.count || 0), 0))
const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
const statusBar = `${info.statusBarHeight || 20}px`

const COLORS = {
  zh: 'linear-gradient(150deg,#e06a5a,#f0917f)',
  ma: 'linear-gradient(150deg,#3b6ef5,#6f95ff)',
  en: 'linear-gradient(150deg,#2b8fa8,#57bdd1)',
}

function colorOf(code) {
  return COLORS[code] || COLORS.en
}

onShow(() => {
  loadPage()
})

onPullDownRefresh(async () => {
  await loadPage()
  uni.stopPullDownRefresh()
})

async function loadPage() {
  try {
    await family.load()
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  }
  recent.value = readRecent(child.value?.id)
  if (!child.value) return
  try {
    const data = await api.getCardsOverview(child.value.grade, child.value.term, child.value.id)
    subjects.value = data.subjects
    favorites.value = data.favorites
  } catch (err) {
    uni.showToast({ title: err.message || '卡数没拉到', icon: 'none' })
  }
}

function goSearch() {
  uni.navigateTo({ url: '/pages/cards/search' })
}

function openSubject(item) {
  if (!child.value) return
  uni.navigateTo({
    url: `/pages/cards/list?subject=${item.code}&grade=${child.value.grade}&term=${encodeURIComponent(child.value.term)}`,
  })
}

function openCard(id) {
  uni.navigateTo({ url: `/pages/cards/detail?id=${id}` })
}

function openFavorites() {
  if (!child.value) return
  uni.navigateTo({ url: `/pages/cards/list?favorites=1&childId=${child.value.id}` })
}
</script>

<style lang="scss" scoped>
.cards-home {
  padding-top: 0;
}
.chead {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 18rpx 0 4rpx;
}
.ctitle {
  display: block;
  font-size: 40rpx;
  font-weight: 700;
  line-height: 1.25;
}
.csub {
  display: block;
  font-size: 22rpx;
  color: var(--c-sub);
  margin-top: 4rpx;
}
.body {
  padding-top: 20rpx;
}
.searchbox {
  height: 88rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 0 24rpx;
  color: var(--c-muted);
  font-size: 26rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.mg {
  width: 26rpx;
  height: 26rpx;
  border: 3rpx solid #b9c3d6;
  border-radius: 50%;
  position: relative;
}
.mg::after {
  content: '';
  position: absolute;
  width: 3rpx;
  height: 12rpx;
  background: #b9c3d6;
  transform: rotate(45deg);
  right: -4rpx;
  bottom: -7rpx;
}
.subjrow {
  display: flex;
  gap: 18rpx;
  margin-top: 24rpx;
}
.s {
  flex: 1;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 24rpx;
  padding: 24rpx 12rpx;
  text-align: center;
  box-shadow: 0 10rpx 30rpx rgba(31, 42, 68, 0.05);
}
.s.off {
  opacity: 0.55;
}
.s .ic {
  width: 72rpx;
  height: 72rpx;
  border-radius: 20rpx;
  margin: 0 auto 10rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 28rpx;
  font-weight: 700;
}
.s .nm {
  display: block;
  font-size: 27rpx;
  font-weight: 600;
  line-height: 1.3;
}
.s .ct {
  font-size: 21rpx;
  color: var(--c-sub);
}
.sect {
  display: flex;
  align-items: baseline;
  margin: 28rpx 4rpx 12rpx;
}
.sect .tt {
  font-size: 26rpx;
  font-weight: 700;
}
.sect .more {
  margin-left: auto;
  font-size: 21rpx;
  color: var(--c-sub);
}
.recent .r {
  display: flex;
  align-items: center;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 20rpx;
  padding: 18rpx 22rpx;
  margin-bottom: 14rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.recent .mid {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.recent .tt {
  font-size: 27rpx;
  font-weight: 600;
}
.recent .dd {
  font-size: 21rpx;
  color: var(--c-sub);
}
.recent .v {
  margin-left: auto;
  color: var(--c-muted);
}
.favline {
  display: flex;
  align-items: center;
  gap: 16rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 20rpx;
  padding: 22rpx;
  margin-top: 20rpx;
  font-size: 27rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.favline .ic {
  width: 56rpx;
  height: 56rpx;
  border-radius: 16rpx;
  background: var(--c-orange-soft);
  color: #a75f10;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26rpx;
}
.favline .v {
  margin-left: auto;
  font-size: 22rpx;
  color: var(--c-sub);
}
.emptybox {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 140rpx 30rpx;
  text-align: center;
}
.emptybox .etitle {
  font-size: 30rpx;
  font-weight: 700;
}
</style>