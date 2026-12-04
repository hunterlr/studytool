<template>
  <view class="page wrong-page">
    <AppBar title="错词复听" :back="false">
      <template #right>
        <text class="exit" @tap="quit">退出</text>
      </template>
    </AppBar>

    <view v-if="word" class="body">
      <text class="progress">错词 · 还剩 {{ store.wrongs.length + 1 }} 个</text>

      <view class="stage">
        <view class="play" @tap="play"><view class="tri"></view></view>
        <text v-if="!word.audioPath" class="fallback">{{ word.meaning || '（没有释义）' }}</text>
        <text class="tip">{{ word.audioPath ? '点一下再听一遍' : '这个词暂时没有读音' }}</text>
      </view>

      <view v-if="feedback" class="feedback" :class="feedback">
        {{ feedback === 'good' ? '✓ 对了' : '✕ 再听一遍' }}
        <text v-if="feedback === 'again'" class="right">{{ word.text }}</text>
      </view>

      <input
        v-model="input"
        class="input"
        placeholder="在这里写英文"
        :focus="true"
        confirm-type="done"
        @confirm="submit"
      />
    </view>

    <view v-if="word" class="footbar">
      <view class="btn btn-teal" @tap="submit">确定</view>
    </view>
  </view>
</template>

<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { audioUrl, judgeWord } from '../../utils/dictation'
import { useReviewStore } from '../../store/review'
import { goNextReview } from '../../utils/reviewFlow'

const store = useReviewStore()
const input = ref('')
const feedback = ref('')
const busy = ref(false)

const word = computed(() => store.currentWrong)

let audio = null
let advanceTimer = null

onLoad(() => {
  if (!store.currentWrong) store.takeWrong()
  if (!store.currentWrong) {
    goNextReview()
    return
  }
  play()
})

onUnmounted(() => {
  if (advanceTimer) clearTimeout(advanceTimer)
  if (audio) {
    audio.destroy()
    audio = null
  }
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

async function submit() {
  if (busy.value || !word.value) return
  if (!input.value.trim()) {
    uni.showToast({ title: '先写一下', icon: 'none' })
    return
  }

  const judged = judgeWord(
    { subject: 'en', text: word.value.text, answers: word.value.answers },
    input.value,
  )
  const correct = judged.result === 'correct'
  busy.value = true
  try {
    await api.gradeReview({
      childId: store.childId,
      type: 'wrong',
      refId: word.value.refId,
      grade: correct ? 'good' : 'again',
    })
    feedback.value = correct ? 'good' : 'again'

    // 换词放在定时器里，busy 必须保持到定时器结束，否则再点一次会重复判分
    advanceTimer = setTimeout(() => {
      advanceTimer = null
      store.currentWrong = null
      input.value = ''
      feedback.value = ''
      busy.value = false
      if (store.wrongs.length) {
        store.takeWrong()
        play()
      } else {
        goNextReview()
      }
    }, correct ? 600 : 1500)
  } catch (err) {
    busy.value = false
    uni.showToast({ title: err.message || '没记上，请再试一次', icon: 'none' })
  }
}

function quit() {
  uni.showModal({
    title: '退出错词复听？',
    content: '这一轮还没复听完，退出后剩下的下次再来',
    confirmText: '退出',
    cancelText: '继续',
    success: (res) => {
      if (res.confirm) uni.redirectTo({ url: '/pages/review/index' })
    },
  })
}
</script>

<style lang="scss" scoped>
.wrong-page {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.exit {
  font-size: 27rpx;
  color: var(--c-sub);
}
.progress {
  text-align: center;
  font-size: 23rpx;
  color: var(--c-sub);
  margin: 16rpx 0 0;
}
.stage {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.play {
  width: 260rpx;
  height: 260rpx;
  border-radius: 50%;
  background: linear-gradient(150deg, #2b8fa8, #57bdd1);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 24rpx 52rpx rgba(43, 143, 168, 0.26);
}
.tri {
  width: 0;
  height: 0;
  border-left: 54rpx solid #fff;
  border-top: 34rpx solid transparent;
  border-bottom: 34rpx solid transparent;
  margin-left: 14rpx;
}
.fallback {
  margin-top: 24rpx;
  font-size: 40rpx;
  font-weight: 700;
}
.tip {
  font-size: 22rpx;
  color: var(--c-muted);
  margin-top: 18rpx;
}
.feedback {
  text-align: center;
  font-size: 28rpx;
  font-weight: 700;
  margin-bottom: 12rpx;
}
.feedback.good {
  color: var(--c-green);
}
.feedback.again {
  color: var(--c-red);
}
.feedback .right {
  display: block;
  font-size: 24rpx;
  color: var(--c-ink);
  margin-top: 4rpx;
}
.input {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 20rpx;
  padding: 26rpx;
  font-size: 34rpx;
  height: 104rpx;
  margin-bottom: 20rpx;
}
.footbar {
  padding: 20rpx var(--pad) 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.btn-teal {
  background: var(--c-teal, #2b8fa8);
  color: #fff;
}
</style>
