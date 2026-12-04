<template>
  <view class="page share">
    <AppBar title="分享" />
    <view class="body">
      <view class="stage">
        <canvas
          canvas-id="card"
          id="card"
          class="canvas"
          :style="{ width: canvasW + 'px', height: canvasH + 'px' }"
        ></canvas>
      </view>
      <text class="hint">卡片只带数字；保存到相册是 2 倍图。</text>
    </view>
    <view class="footbar">
      <view class="btn btn-orange" @tap="save">{{ saving ? '正在保存…' : '保存到相册' }}</view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { useFamilyStore } from '../../store/family'

const family = useFamilyStore()
const childId = ref('')
const withNickname = ref(false)
const saving = ref(false)
const nickname = ref('')

const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
// 页面左右各 32rpx、深色底再各 32rpx，按屏宽扣掉 64px，最大 343
const canvasW = Math.min(Math.max((info.windowWidth || 375) - 64, 260), 343)
const canvasH = Math.round((canvasW * 500) / 375)

onLoad(async (query) => {
  withNickname.value = query.nickname === '1'

  try {
    await family.load()
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  }

  childId.value = query.childId || family.currentChild?.id || ''
  nickname.value = family.children.find((c) => c.id === childId.value)?.nickname || ''

  try {
    const stats = await api.getCardStats(childId.value)
    setTimeout(() => draw(stats), 120)
  } catch (err) {
    uni.showToast({ title: err.message || '数据没拉到', icon: 'none' })
  }
})

function fitText(ctx, text, maxWidth) {
  let out = String(text || '')
  if (ctx.measureText(out).width <= maxWidth) return out
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1)
  }
  return `${out}…`
}

function draw(stats) {
  const ctx = uni.createCanvasContext('card')
  const W = canvasW
  const H = canvasH

  ctx.setFillStyle('#fff8f0')
  ctx.fillRect(0, 0, W, H)

  ctx.setFillStyle('#b07a3c')
  ctx.setFontSize(12)
  ctx.fillText('学习记录', 24, 44)
  if (withNickname.value && nickname.value) {
    ctx.setTextAlign('right')
    ctx.fillText(fitText(ctx, nickname.value, W - 120), W - 24, 44)
    ctx.setTextAlign('left')
  }

  ctx.setFillStyle('#c26a16')
  ctx.setFontSize(72)
  ctx.fillText(String(stats.streak), 24, 140)

  ctx.setFontSize(16)
  ctx.setFillStyle('#a86a2c')
  ctx.fillText('天连续打卡', 24 + String(stats.streak).length * 26 + 8, 138)

  const weekStats = [
    { label: '听写', value: stats.week.dictations },
    { label: '重做错题', value: stats.week.redo },
    { label: '背诵', value: stats.week.reviews },
  ]
  const colW = (W - 48) / 3
  weekStats.forEach((item, i) => {
    const x = 24 + colW * i
    ctx.setFillStyle('#c26a16')
    ctx.setFontSize(38)
    ctx.fillText(String(item.value), x, 244)
    ctx.setFillStyle('#8a6a4a')
    ctx.setFontSize(11)
    ctx.fillText(item.label, x, 266)
  })

  ctx.setStrokeStyle('#f0d3b2')
  ctx.beginPath()
  ctx.moveTo(24, H - 56)
  ctx.lineTo(W - 24, H - 56)
  ctx.stroke()

  ctx.setFontSize(11)
  ctx.setFillStyle('#8a6a4a')
  ctx.fillText('我用学习小工具记录每天的练习', 24, H - 32)

  ctx.draw()
}

function save() {
  if (saving.value) return
  saving.value = true
  uni.canvasToTempFilePath({
    canvasId: 'card',
    destWidth: 750,
    destHeight: 1000,
    success: (res) => {
      uni.saveImageToPhotosAlbum({
        filePath: res.tempFilePath,
        success: () => {
          uni.showToast({ title: '已保存到相册', icon: 'none' })
        },
        fail: (err) => {
          const denied = String(err.errMsg || '').includes('auth')
          uni.showToast({ title: denied ? '没有相册权限，去设置里打开' : '没保存成功', icon: 'none' })
        },
        complete: () => {
          saving.value = false
        },
      })
    },
    fail: () => {
      saving.value = false
      uni.showToast({ title: '卡片没生成，请再试一次', icon: 'none' })
    },
  })
}
</script>

<style lang="scss" scoped>
.share {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  padding-top: 24rpx;
}
.stage {
  background: #2b3140;
  border-radius: 24rpx;
  padding: 32rpx;
  display: flex;
  justify-content: center;
}
.canvas {
  background: #fff8f0;
  border-radius: 16rpx;
}
.hint {
  display: block;
  text-align: center;
  margin-top: 24rpx;
}
.footbar {
  padding: 20rpx var(--pad) 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.btn-orange {
  background: var(--c-orange);
  color: #fff;
}
</style>