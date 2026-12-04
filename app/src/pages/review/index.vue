<template>
  <view class="page review-home">
    <AppBar title="背诵复习" />
    <view class="body">
      <view v-if="!child" class="emptybox">
        <text class="etitle">还没有孩子档案</text>
        <text class="hint center">先到「我的」添加孩子，再开始背单词和默写。</text>
      </view>
      <template v-else>
      <text v-if="loading" class="hint center loadline">正在加载…</text>
      <view v-else-if="error" class="hint center loadline">
        {{ error }}
        <text class="relink" @tap="loadData">重新加载</text>
      </view>
      <view class="bigdue" @tap="startReview">
        <text class="t">今日待复习</text>
        <view class="numline"><text class="n">{{ summary.due }}</text><text class="u">项</text></view>
        <text class="mix">单词 · 古诗文 · 错词</text>
      </view>

      <view class="choose">
        <view class="row" @tap="startReview">
          <view class="ic" style="background:#2b8fa8">复</view>
          <view><text class="tt">开始复习</text><text class="dd">今天到期的合成一轮</text></view>
          <text class="v">›</text>
        </view>
        <view class="row" @tap="sheetVisible = true">
          <view class="ic" style="background:#3b6ef5">新</view>
          <view><text class="tt">背新词</text><text class="dd">按课次选词，第一次评价就排队</text></view>
          <text class="v">›</text>
        </view>
        <view class="row" @tap="goPoems">
          <view class="ic" style="background:#f08c3c">诗</view>
          <view><text class="tt">古诗文默写</text><text class="dd">逐句接龙，标点不计</text></view>
          <text class="v">›</text>
        </view>
      </view>

      <view class="statline">
        <view><text class="b">{{ summary.reviewedToday }}</text><text class="s">今日已复习</text></view>
        <view><text class="b">{{ summary.masteredWords }}</text><text class="s">已掌握单词</text></view>
      </view>

      <view class="tipcard">
        <text class="tt">一轮怎么走</text>
        <text class="dd">单词卡 → 古诗文默写 → 错词复听，走完记一次背诵打卡；中途退出不算。</text>
      </view>
      </template>
    </view>

    <Sheet :visible="sheetVisible" title="背哪一科" @close="sheetVisible = false">
      <view class="cell" @tap="startNewWords('en')">
        <text>英语单词</text>
        <view class="v"><text class="arrow">›</text></view>
      </view>
      <view class="cell" @tap="startNewWords('zh')">
        <text>语文词语</text>
        <view class="v"><text class="arrow">›</text></view>
      </view>
    </Sheet>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import Sheet from '../../components/Sheet.vue'
import { api } from '../../api/client'
import { useFamilyStore } from '../../store/family'
import { useReviewStore } from '../../store/review'
import { goNextReview } from '../../utils/reviewFlow'

const family = useFamilyStore()
const store = useReviewStore()
const summary = ref({ due: 0, reviewedToday: 0, masteredWords: 0 })
const sheetVisible = ref(false)
const loading = ref(false)
const error = ref('')

const child = computed(() => family.currentChild)

onShow(() => {
  loadData()
})

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    await family.load()
    if (!child.value) return
    summary.value = await api.getReviewSummary(child.value.id)
  } catch (err) {
    error.value = err.message || '数据没拉到'
    uni.showToast({ title: error.value, icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function startReview() {
  if (!child.value) return
  try {
    const data = await api.getReviewQueue(child.value.id)
    if (!data.items.length) {
      uni.showToast({ title: '今天没有待复习', icon: 'none' })
      return
    }
    store.reset()
    store.setQueue(data.items, child.value.id)
    goNextReview()
  } catch (err) {
    uni.showToast({ title: err.message || '队列没拉到', icon: 'none' })
  }
}

function startNewWords(subject) {
  sheetVisible.value = false
  uni.navigateTo({ url: `/pages/dictation/range?subject=${subject}&mode=review` })
}

function goPoems() {
  uni.navigateTo({ url: '/pages/review/poems' })
}
</script>

<style lang="scss" scoped>
.review-home {
  padding-top: 0;
}
.body {
  padding-top: 18rpx;
}
.bigdue {
  background: linear-gradient(150deg, #2b8fa8, #57bdd1);
  border-radius: 28rpx;
  padding: 28rpx;
  color: #fff;
  margin-bottom: 20rpx;
}
.bigdue .t {
  font-size: 23rpx;
  opacity: 0.9;
}
.numline {
  display: flex;
  align-items: baseline;
  gap: 8rpx;
}
.numline .n {
  font-size: 76rpx;
  font-weight: 700;
  line-height: 1.1;
}
.numline .u {
  font-size: 26rpx;
}
.bigdue .mix {
  font-size: 22rpx;
  opacity: 0.92;
}
.choose {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.row {
  display: flex;
  align-items: center;
  gap: 18rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 24rpx;
  padding: 22rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.row .ic {
  width: 70rpx;
  height: 70rpx;
  border-radius: 20rpx;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26rpx;
  font-weight: 700;
}
.row .tt {
  display: block;
  font-size: 28rpx;
  font-weight: 700;
}
.row .dd {
  font-size: 21rpx;
  color: var(--c-sub);
}
.row .v {
  margin-left: auto;
  color: #c2cadb;
}
.statline {
  display: flex;
  gap: 16rpx;
  margin-top: 22rpx;
}
.statline view {
  flex: 1;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 18rpx;
  padding: 18rpx;
  text-align: center;
}
.statline .b {
  display: block;
  font-size: 36rpx;
  font-weight: 700;
  line-height: 1.3;
}
.statline .s {
  font-size: 20rpx;
  color: var(--c-sub);
}
.loadline {
  display: block;
  margin-bottom: 12rpx;
}
.relink {
  color: var(--c-blue);
  margin-left: 12rpx;
}
.tipcard {
  margin-top: 22rpx;
  background: #fff;
  border: 1rpx dashed #cfd8e8;
  border-radius: 20rpx;
  padding: 20rpx 22rpx;
}
.tipcard .tt {
  display: block;
  font-size: 24rpx;
  font-weight: 700;
}
.tipcard .dd {
  display: block;
  font-size: 22rpx;
  color: var(--c-sub);
  line-height: 1.7;
  margin-top: 4rpx;
}
.emptybox {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 150rpx 30rpx;
  text-align: center;
}
.emptybox .etitle {
  font-size: 30rpx;
  font-weight: 700;
}
</style>
