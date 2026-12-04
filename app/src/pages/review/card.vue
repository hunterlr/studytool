<template>
  <view class="page card-page">
    <AppBar title="单词卡" :back="false">
      <template #right>
        <text class="exit" @tap="quit">退出</text>
      </template>
    </AppBar>

    <view v-if="word" class="body">
      <view class="progress">{{ store.doneWords + 1 }} / {{ store.totalWords || store.doneWords + 1 }}</view>
      <view class="pbar"><view class="pfill" :style="{ width: progress + '%' }"></view></view>

      <view class="stage" @tap="flipped = !flipped">
        <view class="wordcard" :class="{ back: flipped }">
          <template v-if="!flipped">
            <text class="frontword">{{ isZh ? word.pinyin || '（没有拼音）' : word.text }}</text>
            <view v-if="!isZh && word.audioPath" class="play" @tap.stop="play"><view class="tri"></view></view>
            <text class="flip">点卡片翻面</text>
          </template>
          <template v-else>
            <text v-if="!isZh" class="phonetic">{{ word.phonetic || '' }}</text>
            <text class="meaning">{{ isZh ? word.text : word.meaning || '（没有释义）' }}</text>
            <text v-if="word.sentence" class="sentence">{{ word.sentence }}</text>
          </template>
        </view>
      </view>

      <view v-if="flipped" class="judge">
        <view class="btn j-again" @tap="grade('again')">不认识</view>
        <view class="btn j-hard" @tap="grade('hard')">模糊</view>
        <view class="btn j-good" @tap="grade('good')">认识</view>
      </view>
      <text v-else class="hint center">翻面后才有三个评价按钮</text>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { audioUrl } from '../../utils/dictation'
import { useFamilyStore } from '../../store/family'
import { useReviewStore } from '../../store/review'
import { goNextReview } from '../../utils/reviewFlow'

const family = useFamilyStore()
const store = useReviewStore()
const flipped = ref(false)
const busy = ref(false)

const word = computed(() => store.currentWord)
const isZh = computed(() => word.value?.subject === 'zh')
const progress = computed(() => {
  const total = store.totalWords || 0
  if (!total) return 0
  return Math.min(100, Math.round((store.doneWords / total) * 100))
})

let audio = null

onLoad(() => {
  if (!store.currentWord) store.takeWord()
  if (!store.currentWord) {
    goNextReview()
    return
  }
  play()
})

function play() {
  if (!word.value?.audioPath) return
  if (!audio) {
    audio = uni.createInnerAudioContext()
    audio.onError(() => uni.showToast({ title: '这个词暂时没有读音', icon: 'none' }))
  }
  audio.stop()
  audio.src = audioUrl(word.value.audioPath)
  audio.play()
}

async function grade(level) {
  if (busy.value || !word.value) return
  busy.value = true
  try {
    await api.gradeReview({
      childId: store.childId || family.currentChild?.id,
      type: 'word',
      refId: word.value.refId,
      grade: level,
    })
    store.doneWords += 1
    store.currentWord = null
    flipped.value = false

    if (store.words.length) {
      store.takeWord()
      play()
    } else {
      goNextReview()
    }
  } catch (err) {
    uni.showToast({ title: err.message || '没记上，请再试一次', icon: 'none' })
  } finally {
    busy.value = false
  }
}

function quit() {
  uni.showModal({
    title: '退出这轮复习？',
    content: '已经评过的卡会保留，没评的还在队列里',
    confirmText: '退出',
    cancelText: '继续',
    success: (res) => {
      if (!res.confirm) return
      if (audio) audio.destroy()
      uni.redirectTo({ url: '/pages/review/index' })
    },
  })
}
</script>

<style lang="scss" scoped>
.card-page {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding-top: 16rpx;
}
.exit {
  font-size: 27rpx;
  color: var(--c-sub);
}
.progress {
  text-align: center;
  font-size: 23rpx;
  color: var(--c-sub);
  margin-bottom: 10rpx;
}
.pbar {
  height: 8rpx;
  border-radius: 6rpx;
  background: #e7ecf6;
  overflow: hidden;
  margin: 0 6rpx 10rpx;
}
.pfill {
  height: 100%;
  border-radius: 6rpx;
  background: linear-gradient(90deg, #2b8fa8, #57bdd1);
}
.stage {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}
.wordcard {
  width: 640rpx;
  height: 760rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 32rpx;
  box-shadow: 0 24rpx 56rpx rgba(31, 42, 68, 0.12);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40rpx;
  position: relative;
}
.frontword {
  font-size: 72rpx;
  font-weight: 700;
  letter-spacing: 1rpx;
  text-align: center;
}
.play {
  margin-top: 36rpx;
  width: 104rpx;
  height: 104rpx;
  border-radius: 50%;
  background: var(--c-teal, #2b8fa8);
  display: flex;
  align-items: center;
  justify-content: center;
}
.tri {
  width: 0;
  height: 0;
  border-left: 30rpx solid #fff;
  border-top: 18rpx solid transparent;
  border-bottom: 18rpx solid transparent;
  margin-left: 8rpx;
}
.flip {
  position: absolute;
  bottom: 28rpx;
  font-size: 21rpx;
  color: var(--c-muted);
}
.phonetic {
  font-size: 26rpx;
  color: var(--c-sub);
}
.meaning {
  font-size: 52rpx;
  font-weight: 700;
  margin: 18rpx 0;
  text-align: center;
}
.sentence {
  font-size: 24rpx;
  color: var(--c-sub);
  line-height: 1.8;
  text-align: center;
}
.judge {
  display: flex;
  gap: 16rpx;
  padding-bottom: 28rpx;
}
.judge .btn {
  flex: 1;
  height: 92rpx;
  font-size: 28rpx;
  border-radius: 20rpx;
}
.j-again {
  background: #fff;
  color: var(--c-red);
  border: 1rpx solid #f3c4c6;
}
.j-hard {
  background: var(--c-orange-soft);
  color: #a75f10;
}
.j-good {
  background: var(--c-green);
  color: #fff;
}
.center {
  text-align: center;
  padding-bottom: 28rpx;
}
</style>
