<template>
   <el-alert
      v-if="projectCode"
      type="info"
      show-icon
      :closable="false"
      class="notify-landing-banner"
   >
      <template #title>
         <span>来自通知定位：工程编号 <strong>{{ projectCode }}</strong>（当前仅显示该项目）</span>
         <el-button type="primary" link size="small" class="notify-landing-clear" @click="$emit('clear')">查看全部项目</el-button>
      </template>
   </el-alert>
</template>

<script setup>
defineProps({
   projectCode: { type: String, default: '' }
})
defineEmits(['clear'])
</script>

<style scoped>
.notify-landing-banner {
   margin-bottom: 8px;
}
.notify-landing-clear {
   margin-left: 10px;
   vertical-align: baseline;
}
</style>
