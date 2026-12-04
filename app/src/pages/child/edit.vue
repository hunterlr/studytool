<template>
  <view class="page edit">
    <AppBar :title="isEdit ? '孩子档案' : '添加孩子'" />
    <view v-if="!allowed" class="guardbox">
      <text>这里只有家长能看</text>
      <text class="hint center">请从「我的」切回家长身份</text>
    </view>

    <view v-else class="body">
      <view v-if="loadError" class="guardbox">
        <text>档案没加载出来，先别保存</text>
        <view class="btn btn-plain retry" @tap="reload">重新加载</view>
      </view>

      <text class="label">昵称</text>
      <view class="field" :class="{ err: error }">
        <input
          v-model="nickname"
          placeholder="孩子的昵称"
          :maxlength="20"
          @input="error = ''"
        />
      </view>
      <text v-if="error" class="errtext">{{ error }}</text>

      <text class="label">年级</text>
      <picker mode="selector" :range="gradeLabels" :value="gradeIndex" @change="onGrade">
        <view class="cell-group">
          <view class="cell">
            <text>年级</text>
            <view class="v">{{ gradeLabel(grade) }}<text class="arrow">›</text></view>
          </view>
        </view>
      </picker>

      <text class="label">当前学期</text>
      <view class="seg">
        <view :class="{ on: term === '上' }" @tap="term = '上'">上</view>
        <view :class="{ on: term === '下' }" @tap="term = '下'">下</view>
      </view>

      <text class="hint first-tip" v-if="isFirst">家里有几个孩子就加几个</text>

      <view v-if="isEdit" class="danger-zone">
        <view class="cell danger" @tap="confirmVisible = true">
          <text>删除这个孩子</text>
        </view>
      </view>
    </view>

    <view v-if="allowed" class="footbar">
      <view class="btn btn-primary" :class="{ off: !canSave }" @tap="save">
        {{ saving ? '正在保存…' : '保存' }}
      </view>
    </view>

    <Dialog
      :visible="confirmVisible"
      :title="`删除${editChild ? editChild.nickname : '这个孩子'}？`"
      :text="deleteText"
      confirm-text="删除"
      danger
      @cancel="confirmVisible = false"
      @confirm="removeChild"
    />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import Dialog from '../../components/Dialog.vue'
import { GRADE_NAMES, gradeLabel } from '../../config/subjects'
import { useFamilyStore } from '../../store/family'
import { assertParent, useParentGuard } from '../../utils/guard'

const family = useFamilyStore()
const gradeLabels = GRADE_NAMES.map((n) => `${n}年级`)

const childId = ref('')
const mode = ref('add')
const nickname = ref('')
const grade = ref(1)
const term = ref('上')
const error = ref('')
const saving = ref(false)
const confirmVisible = ref(false)
const loadError = ref(false)

const { allowed, check } = useParentGuard()

const isEdit = computed(() => Boolean(childId.value))
const isFirst = computed(() => mode.value === 'first')
const gradeIndex = computed(() => grade.value - 1)
const editChild = computed(() => family.children.find((c) => c.id === childId.value) || null)
const canSave = computed(() => allowed.value && (!isEdit.value || Boolean(editChild.value)) && !loadError.value)

const deleteText = computed(() => {
  const name = editChild.value?.nickname || '这个孩子'
  return `删除${name}？该孩子的听写、错题、打卡记录会一起删除`
})

onLoad(async (query) => {
  if (!check()) return
  childId.value = query.id || ''
  mode.value = query.mode || (query.id ? 'edit' : 'add')
  await reload()
})

async function reload() {
  loadError.value = false
  try {
    await family.load(true)
  } catch (err) {
    loadError.value = true
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
    return
  }

  const child = family.children.find((c) => c.id === childId.value)
  if (child) {
    nickname.value = child.nickname
    grade.value = child.grade
    term.value = child.term
  } else if (isEdit.value) {
    // 编辑态没拿到原档案，绝不能用空表单覆盖
    loadError.value = true
  }
}

function onGrade(e) {
  grade.value = Number(e.detail.value) + 1
}

async function save() {
  if (saving.value) return
  if (!assertParent() || !allowed.value) return
  if (isEdit.value && (!editChild.value || loadError.value)) {
    uni.showToast({ title: '档案没加载出来，先点重新加载', icon: 'none' })
    return
  }
  if (!nickname.value.trim()) {
    error.value = '先给孩子取个名字。'
    return
  }

  saving.value = true
  try {
    const child = await family.saveChild({
      id: childId.value || null,
      nickname: nickname.value.trim(),
      grade: grade.value,
      term: term.value,
      // 编辑时原档案没读到就不要带 textbooks，服务端会保持原值
      ...(isEdit.value ? { textbooks: editChild.value.textbooks || {} } : {}),
    })

    if (isFirst.value) {
      uni.redirectTo({ url: `/pages/settings/textbooks?childId=${child.id}&mode=first` })
    } else {
      uni.showToast({ title: '已保存', icon: 'none' })
      setTimeout(() => uni.navigateBack(), 500)
    }
  } catch (err) {
    uni.showToast({ title: err.message || '保存失败，请再试一次', icon: 'none' })
  } finally {
    saving.value = false
  }
}

async function removeChild() {
  confirmVisible.value = false
  if (!assertParent()) return
  try {
    await family.removeChild(childId.value)
    uni.showToast({ title: '已删除', icon: 'none' })
    setTimeout(() => uni.navigateBack(), 500)
  } catch (err) {
    uni.showToast({ title: err.message || '删除失败，请再试一次', icon: 'none' })
  }
}
</script>

<style lang="scss" scoped>
.edit {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  padding-top: 0;
}
.body {
  flex: 1;
  padding-top: 28rpx;
}
.label {
  display: block;
  font-size: 23rpx;
  color: var(--c-sub);
  margin: 0 0 12rpx 8rpx;
}
.field {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 24rpx;
  padding: 24rpx 28rpx;
  margin-bottom: var(--gap);
}
.field.err {
  border-color: #f2b6b8;
  background: #fffafa;
}
.field input {
  font-size: 30rpx;
  color: var(--c-ink);
}
.errtext {
  display: block;
  font-size: 24rpx;
  color: var(--c-red);
  margin: -16rpx 0 20rpx 8rpx;
}
.seg {
  display: flex;
  background: #f0f3f9;
  border-radius: 18rpx;
  padding: 6rpx;
  gap: 6rpx;
}
.seg view {
  flex: 1;
  text-align: center;
  padding: 14rpx 0;
  font-size: 27rpx;
  color: var(--c-sub);
  border-radius: 14rpx;
}
.seg view.on {
  background: #fff;
  color: var(--c-blue);
  font-weight: 700;
}
.first-tip {
  display: block;
  text-align: center;
  margin-top: 28rpx;
}
.danger-zone {
  margin-top: 40rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: var(--radius-card);
  padding: 0 28rpx;
}
.cell.danger {
  color: var(--c-red);
  justify-content: center;
  border-bottom: 0;
}
.footbar {
  padding: 20rpx var(--pad) 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.guardbox {
  margin: 24rpx 0;
  padding: 40rpx 28rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: var(--radius-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12rpx;
  font-size: 26rpx;
  color: var(--c-sub);
}
.guardbox .retry {
  width: 240rpx;
  height: 72rpx;
  margin-top: 8rpx;
}
.btn.off {
  opacity: 0.5;
}
</style>
