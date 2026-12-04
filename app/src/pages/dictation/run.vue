<template>
  <view class="page run">
    <AppBar title="听写" :back="false">
      <template #right>
        <text class="exit" @tap="exit">退出</text>
      </template>
    </AppBar>

    <view v-if="word" class="body">
      <view class="run-top">
        <view class="pbar"><view class="pfill" :style="{ width: progress + '%' }"></view></view>
        <text class="pg">{{ index + 1 }} / {{ words.length }}</text>
      </view>
      <text class="rg">{{ rangeLabel }}</text>

      <!-- 听音：大播放键；没有音频时降级显示 -->
      <template v-if="mode === 'listen'">
        <view v-if="word.audioPath" class="play" @tap="play"><view class="tri"></view></view>
        <view v-else class="fallback">
          <text class="fw">{{ subject === 'en' ? word.meaning || '（没有释义）' : word.pinyin || '（没有拼音）' }}</text>
          <text class="tip">这个词暂时没有读音</text>
        </view>
        <text v-if="word.audioPath" class="playword">点一下再听一遍</text>
      </template>

      <view v-else-if="mode === 'meaning'" class="prompt">
        <text class="pw">{{ word.meaning || '（没有释义）' }}</text>
        <text class="tip">看中文写英文</text>
      </view>

      <view v-else class="prompt">
        <text class="pw">{{ word.pinyin || '（没有拼音）' }}</text>
        <text class="tip">看拼音写词语</text>
      </view>

      <!-- 反馈 -->
      <view v-if="feedback" class="fb">
        <view v-if="feedback.result === 'correct'" class="good">✓ 对了</view>
        <template v-else>
          <view class="bad">✕ {{ feedback.result === 'skipped' ? '跳过了' : '差一点' }}</view>
          <text v-if="typed" class="my">{{ typed }}</text>
          <view class="right">
            <text
              v-for="(ch, i) in correctChars"
              :key="i"
              :class="{ badchar: feedback.wrongPositions.includes(i) }"
            >{{ ch }}</text>
          </view>
          <text v-if="hintedShown" class="tip">用了提示，这个词会进错词本</text>
        </template>
      </view>

      <!-- 输入 -->
      <view v-if="!feedback" class="input-wrap">
        <input
          v-model="typed"
          class="input"
          :placeholder="subject === 'en' ? '在这里写英文' : '在这里写汉字'"
          :focus="true"
          confirm-type="done"
          @confirm="confirm"
        />
      </view>

      <view class="acts" v-if="!feedback">
        <view v-if="word.hint" class="btn btn-plain small" @tap="useHint">提示</view>
        <view class="btn btn-plain small" @tap="skip">跳过</view>
      </view>
      <view v-else-if="hintText" class="hintline">{{ hintText }}</view>

      <view class="runfoot">
        <view v-if="feedback" class="btn btn-primary" @tap="next">
          {{ index + 1 === words.length ? '看结果' : '下一词' }}
        </view>
        <view v-else class="btn btn-primary" @tap="confirm">确定</view>
      </view>
    </view>

    <view v-else class="empty">
      <text>这次听写没有词，回去重新选范围。</text>
      <view class="btn btn-primary back" @tap="backHome">回听写</view>
    </view>
  </view>
</template>

<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { audioUrl, judgeWord, modeName } from '../../utils/dictation'
import { useDictationStore } from '../../store/dictation'

const store = useDictationStore()

const index = ref(0)
const typed = ref('')
const hintedShown = ref(false)
const hintText = ref('')
const feedback = ref(null)
const answers = ref([])
const busy = ref(false)

const words = computed(() => store.words)
const word = computed(() => words.value[index.value] || null)
const mode = computed(() => store.config?.mode || 'listen')
const subject = computed(() => store.config?.subject || 'en')
const rangeLabel = computed(() => {
  const c = store.config
  if (!c) return ''
  const subjectText = c.subject === 'en' ? '英语' : '语文'
  return `${subjectText} · ${c.lessonIds.length} 课 · ${modeName(c.subject, c.mode)}`
})
const correctChars = computed(() => (word.value ? [...String(word.value.text)] : []))
const progress = computed(() =>
  words.value.length ? Math.round(((index.value + 1) / words.value.length) * 100) : 0,
)

let audio = null
let nextTimer = null
let advancing = false

onLoad(() => {
  if (!store.hasRun) return
  // 微信小程序不认 onBackPress，用这个拦住手势/系统返回
  uni.enableAlertBeforeUnload?.({ message: '退出后这次不保存，确定退出？' })
  play()
})

onUnmounted(() => {
  clearNextTimer()
  uni.disableAlertBeforeUnload?.()
  if (audio) {
    audio.destroy()
    audio = null
  }
})

function clearNextTimer() {
  if (nextTimer) {
    clearTimeout(nextTimer)
    nextTimer = null
  }
}

function play() {
  const current = word.value
  if (!current || !current.audioPath) return
  if (!audio) {
    audio = uni.createInnerAudioContext()
    audio.onError(() => {
      uni.showToast({ title: '这个词暂时没有读音', icon: 'none' })
    })
  }
  audio.stop()
  audio.src = audioUrl(current.audioPath)
  audio.play()
}

function useHint() {
  if (!word.value?.hint) return
  hintedShown.value = true
  hintText.value = word.value.hint
}

function record(input, extra = {}) {
  answers.value = [
    ...answers.value,
    { wordId: word.value.id, input, hinted: hintedShown.value, skipped: false, ...extra },
  ]
}

function confirm() {
  if (!word.value) return
  if (!typed.value.trim()) {
    uni.showToast({ title: '先写一下，或者点跳过', icon: 'none' })
    return
  }
  const judged = judgeWord(word.value, typed.value, { hinted: hintedShown.value })
  feedback.value = judged
  record(typed.value)

  if (judged.result === 'correct') {
    // 句柄留着，手点「下一词」时先清掉，避免 index 一次加 2
    clearNextTimer()
    nextTimer = setTimeout(() => {
      nextTimer = null
      next()
    }, 600)
  }
}

function skip() {
  if (!word.value) return
  feedback.value = { result: 'skipped', wrongPositions: [] }
  record('', { skipped: true })
}

async function next() {
  clearNextTimer()
  if (advancing) return
  advancing = true

  try {
    index.value += 1
    typed.value = ''
    hintedShown.value = false
    hintText.value = ''
    feedback.value = null

    if (index.value >= words.value.length) {
      await submit()
      return
    }
    play()
  } finally {
    advancing = false
  }
}

async function submit() {
  if (busy.value) return
  busy.value = true
  try {
    await store.submit(answers.value)
    uni.disableAlertBeforeUnload?.()
    uni.redirectTo({ url: '/pages/dictation/result' })
  } catch (err) {
    uni.showToast({ title: err.message || '提交失败，请再试一次', icon: 'none' })
    // 停在最后一词，允许再点一次
    index.value = words.value.length - 1
  } finally {
    busy.value = false
  }
}

function exit() {
  clearNextTimer()
  uni.showModal({
    title: '退出这次听写？',
    content: '退出后这次不保存',
    confirmText: '退出',
    cancelText: '继续',
    success: (res) => {
      if (res.confirm) {
        uni.disableAlertBeforeUnload?.()
        uni.navigateBack()
      }
    },
  })
}

function backHome() {
  uni.switchTab({ url: '/pages/dictation/index' })
}
</script>

<style lang="scss" scoped>
.run {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding-top: 20rpx;
}
.exit {
  font-size: 27rpx;
  color: var(--c-sub);
}
.run-top {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-bottom: 4rpx;
}
.pbar {
  flex: 1;
  height: 10rpx;
  border-radius: 6rpx;
  background: #e7ecf6;
  overflow: hidden;
}
.pfill {
  height: 100%;
  border-radius: 6rpx;
  background: linear-gradient(90deg, #18a978, #3fc79a);
  transition: width 0.2s;
}
.pg {
  font-size: 23rpx;
  color: var(--c-sub);
  flex: none;
}
.rg {
  display: block;
  text-align: center;
  font-size: 22rpx;
  color: var(--c-muted);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  margin-bottom: 8rpx;
}
.play {
  width: 300rpx;
  height: 300rpx;
  border-radius: 50%;
  margin: 56rpx auto 16rpx;
  background: linear-gradient(150deg, #18a978, #3fc79a);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 28rpx 60rpx rgba(24, 169, 120, 0.28);
}
.tri {
  width: 0;
  height: 0;
  border-left: 62rpx solid #fff;
  border-top: 40rpx solid transparent;
  border-bottom: 40rpx solid transparent;
  margin-left: 18rpx;
}
.playword {
  display: block;
  text-align: center;
  font-size: 23rpx;
  color: var(--c-muted);
  margin-bottom: 40rpx;
}
.fallback {
  margin: 70rpx 0 50rpx;
  text-align: center;
}
.fw {
  display: block;
  font-size: 46rpx;
  font-weight: 700;
}
.prompt {
  margin: 70rpx 0 50rpx;
  text-align: center;
}
.pw {
  display: block;
  font-size: 50rpx;
  font-weight: 700;
  letter-spacing: 2rpx;
}
.tip {
  display: block;
  font-size: 23rpx;
  color: var(--c-muted);
  margin-top: 12rpx;
}
.input-wrap {
  margin-top: auto;
}
.input {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  padding: 26rpx;
  font-size: 36rpx;
  height: 108rpx;
  display: flex;
  align-items: center;
}
.acts {
  display: flex;
  gap: 20rpx;
  margin-top: 20rpx;
}
.small {
  flex: 1;
  height: 76rpx;
  font-size: 27rpx;
  border-radius: 16rpx;
}
.hintline {
  margin-top: 18rpx;
  font-size: 26rpx;
  color: var(--c-sub);
  letter-spacing: 2rpx;
}
.fb {
  margin: 30rpx 0 0;
}
.bad {
  font-size: 27rpx;
  color: var(--c-red);
  font-weight: 700;
  margin-bottom: 16rpx;
}
.good {
  font-size: 32rpx;
  color: var(--c-green);
  font-weight: 700;
}
.my {
  display: block;
  font-size: 30rpx;
  color: var(--c-muted);
  text-decoration: line-through;
  margin-bottom: 10rpx;
}
.right {
  font-size: 52rpx;
  font-weight: 700;
  letter-spacing: 2rpx;
}
.badchar {
  color: var(--c-red);
  text-decoration: underline;
}
.runfoot {
  margin-top: auto;
  padding: 24rpx 0 32rpx;
}
.runfoot .btn {
  height: 96rpx;
  font-size: 34rpx;
}
.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--c-sub);
  font-size: 27rpx;
}
.back {
  margin-top: 30rpx;
  width: 300rpx;
}
</style>
