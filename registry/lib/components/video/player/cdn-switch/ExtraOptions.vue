<template>
  <div class="cdn-switch-options">
    <CheckBox v-model="blockPcdn">尽可能阻止请求 PCDN（mcdn、yirujs 等）</CheckBox>
    <p class="cdn-switch-options-tip">
      仅重排播放接口返回的地址；播放器失败时使用后续地址。不同 CDN 不一定都返回，Akamai
      签名地址不会被改写。设置只影响后续的播放地址请求；当前已加载的视频需刷新页面或重新选择清晰度。
    </p>
    <div class="cdn-switch-options-list">
      <div v-for="service in orderedServices" :key="service.id" class="cdn-switch-options-row">
        <CheckBox :checked="isEnabled(service.id)" @change="toggleService(service.id, $event)">
          {{ service.label }}
        </CheckBox>
        <div class="cdn-switch-options-order">
          <button
            type="button"
            :disabled="!isEnabled(service.id) || enabledOrderIndex(service.id) === 0"
            aria-label="提高优先级"
            @click="moveService(service.id, -1)"
          >
            ↑
          </button>
          <button
            type="button"
            :disabled="
              !isEnabled(service.id) || enabledOrderIndex(service.id) === enabledOrder.length - 1
            "
            aria-label="降低优先级"
            @click="moveService(service.id, 1)"
          >
            ↓
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { getComponentSettings } from '@/core/settings'
import { CheckBox } from '@/ui'
import { type CdnServiceId, cdnServices, getEnabledCdnOrder } from './cdn'
import type { Options } from './index'

const settings = getComponentSettings<Options>('cdnSwitch').options

export default Vue.extend({
  components: { CheckBox },
  data() {
    return {
      enabledOrder: getEnabledCdnOrder(),
      blockPcdn: settings.blockPcdn,
    }
  },
  computed: {
    orderedServices() {
      return [...cdnServices].sort((a, b) => {
        const aIndex = this.enabledOrder.indexOf(a.id)
        const bIndex = this.enabledOrder.indexOf(b.id)
        if (aIndex === -1 && bIndex === -1) {
          return cdnServices.indexOf(a) - cdnServices.indexOf(b)
        }
        if (aIndex === -1) {
          return 1
        }
        if (bIndex === -1) {
          return -1
        }
        return aIndex - bIndex
      })
    },
  },
  watch: {
    blockPcdn(value: boolean) {
      settings.blockPcdn = value
    },
  },
  methods: {
    isEnabled(id: CdnServiceId) {
      return this.enabledOrder.includes(id)
    },
    enabledOrderIndex(id: CdnServiceId) {
      return this.enabledOrder.indexOf(id)
    },
    saveOrder() {
      settings.cdnOrder = [...this.enabledOrder]
    },
    toggleService(id: CdnServiceId, enabled: boolean) {
      this.enabledOrder = enabled
        ? [...this.enabledOrder, id]
        : this.enabledOrder.filter(item => item !== id)
      this.saveOrder()
    },
    moveService(id: CdnServiceId, direction: number) {
      const index = this.enabledOrderIndex(id)
      const nextIndex = index + direction
      if (index < 0 || nextIndex < 0 || nextIndex >= this.enabledOrder.length) {
        return
      }
      const nextOrder = [...this.enabledOrder]
      ;[nextOrder[index], nextOrder[nextIndex]] = [nextOrder[nextIndex], nextOrder[index]]
      this.enabledOrder = nextOrder
      this.saveOrder()
    },
  },
})
</script>

<style lang="scss">
.cdn-switch-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 4px 0;
  &-tip {
    margin: 0;
    font-size: 12px;
    line-height: 1.5;
    opacity: 0.8;
  }
  &-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  &-row {
    display: flex;
    align-items: center;
    gap: 8px;
    .be-check-box {
      flex: 1;
      min-width: 0;
      justify-content: flex-start;
    }
  }
  &-order {
    display: flex;
    gap: 4px;
    button {
      width: 28px;
      height: 28px;
      border: 1px solid var(--be-color-border, #ccc);
      border-radius: 4px;
      color: var(--be-color-text, inherit);
      background: var(--be-color-background, transparent);
      cursor: pointer;
      &:disabled {
        opacity: 0.4;
        cursor: default;
      }
    }
  }
}
</style>
