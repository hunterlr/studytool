<template>
  <view class="page passcode">
    <AppBar :title="pageTitle" />

    <view v-if="!allowed" class="body center-wrap">
      <text class="title">这里只有家长能操作</text>
      <text class="hint center tip">请从「我的」切回家长身份</text>
    </view>

    <!-- 已设口令：先给入口，再走修改/关闭 -->
    <view v-else-if="session.hasPasscode && mode !== 'verify' && step === 'menu'" class="body">
      <view class="cell-group menu">
        <view class="cell" @tap="startChange">
          <text>修改口令</text>
          <view class="v"><text class="arrow">›</text></view>
        </view>
        <view class="cell" @tap="closeVisible = true">
          <text>关闭口令</text>
          <view class="v">已开启<text class="arrow">›</text></view>
        </view>
      </view>
      <text class="hint center">口令只存在本机，不上传。</text>
    </view>

    <!-- 输入口令 -->
    <view v-else class="body center-wrap">
      <text class="title">{{ titleText }}</text>
      <PasscodeInput v-model="code" @complete="onComplete" />
      <text v-if="error" class="pinerr">{{ error }}</text>
      <text class="hint center tip">{{ tipText }}</text>
    </view>

    <Dialog
      :visible="closeVisible"
      title="关闭家长口令？"
      text="关闭后，从孩子身份切回家长不再需要输入"
      confirm-text="关闭"
      danger
      @cancel="closeVisible = false"
      @confirm="startClose"
    />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import Dialog from '../../components/Dialog.vue'
import PasscodeInput from '../../components/PasscodeInput.vue'
import { useSessionStore } from '../../store/session'
import { assertParent, useParentGuard } from '../../utils/guard'

const session = useSessionStore()

const mode = ref('set')
// menu：已设口令的入口页；new/confirm：设置；old：验旧口令；verify：切身份校验；close：关闭前验旧口令
const step = ref('new')
const code = ref('')
const pending = ref('')
const error = ref('')
const closeVisible = ref(false)

const { allowed, check } = useParentGuard()

const pageTitle = computed(() => (mode.value === 'verify' ? '输入家长口令' : '家长口令'))

const titleText = computed(() => {
  if (mode.value === 'verify') return '切换到家长身份需要口令'
  if (step.value === 'old') return mode.value === 'close' ? '输入当前口令' : '先输入当前口令'
  if (step.value === 'confirm') return '再输一次'
  return '设置 4 位数字，从孩子身份切回家长时要输入'
})

const tipText = computed(() => {
  if (mode.value === 'verify') return '想不起来就返回孩子的页面；删掉小程序重新打开，也会回到家长身份。'
  return '口令只存在本机。忘了可以删掉小程序重新打开，回到家长身份，服务器上的数据不受影响。'
})

onLoad((query) => {
  mode.value = query.mode || 'set'
  // 孩子身份只能走「验证」，不能自己设/改/关口令
  if (mode.value !== 'verify' && !check()) return
  if (mode.value === 'verify') step.value = 'old'
  else if (session.hasPasscode) step.value = 'menu'
  else {
    step.value = 'new'
    mode.value = 'set'
  }
})

function startChange() {
  mode.value = 'change'
  step.value = 'old'
  code.value = ''
  error.value = ''
}

function startClose() {
  closeVisible.value = false
  mode.value = 'close'
  step.value = 'old'
  code.value = ''
  error.value = ''
}

function onComplete(value) {
  error.value = ''
  if (mode.value !== 'verify' && (!allowed.value || !assertParent())) return

  if (mode.value === 'verify') {
    if (session.checkPasscode(value)) {
      session.setRole('parent')
      uni.showToast({ title: '已切回家长', icon: 'none' })
      setTimeout(() => uni.navigateBack(), 400)
    } else {
      error.value = '口令不对，再试一次。'
      code.value = ''
    }
    return
  }

  if (step.value === 'old') {
    if (session.checkPasscode(value)) {
      if (mode.value === 'close') {
        session.setPasscode('')
        uni.showToast({ title: '已关闭', icon: 'none' })
        setTimeout(() => uni.navigateBack(), 400)
      } else {
        step.value = 'new'
        code.value = ''
      }
    } else {
      error.value = '口令不对，再试一次。'
      code.value = ''
    }
    return
  }

  if (step.value === 'new') {
    pending.value = value
    step.value = 'confirm'
    code.value = ''
    return
  }

  if (step.value === 'confirm') {
    if (value !== pending.value) {
      error.value = '两次输入不一样。'
      step.value = 'new'
      pending.value = ''
      code.value = ''
      return
    }
    session.setPasscode(value)
    uni.showToast({ title: '已保存', icon: 'none' })
    setTimeout(() => uni.navigateBack(), 400)
  }
}
</script>

<style lang="scss" scoped>
.passcode {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  padding-top: 0;
}
.body {
  flex: 1;
}
.menu {
  margin-top: 24rpx;
}
.center-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding-top: 0;
  padding-bottom: 120rpx;
}
.title {
  font-size: 29rpx;
  color: var(--c-sub);
  text-align: center;
  padding: 0 40rpx;
}
.pinerr {
  font-size: 25rpx;
  color: var(--c-red);
  margin-top: 8rpx;
}
.tip {
  margin-top: 40rpx;
  padding: 0 48rpx;
  text-align: center;
}
.center {
  display: block;
  text-align: center;
}
.footbar {
  padding: 20rpx var(--pad) 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
</style>
