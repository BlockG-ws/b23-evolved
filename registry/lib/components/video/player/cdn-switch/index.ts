import type { OptionsOfMetadata } from '@/components/define'
import { defineComponentMetadata, defineOptionsMetadata } from '@/components/define'
import { isPlayUrlRequest, rewritePlayUrlData } from './cdn'

const options = defineOptionsMetadata({
  blockPcdn: {
    defaultValue: true,
    displayName: '尽可能阻止请求 PCDN',
    hidden: true,
  },
  cdnOrder: {
    defaultValue: ['ali'] as string[],
    hidden: true,
  },
})

export type Options = OptionsOfMetadata<typeof options>

let restoreHooks: (() => void) | undefined

const installHooks = () => {
  restoreHooks?.()
  const page = unsafeWindow
  const originalFetch = page.fetch
  const fetchProxy = new Proxy(originalFetch, {
    apply(target, thisArg, args: Parameters<typeof fetch>) {
      const input = args[0]
      let requestUrl = String(input)
      if (input && typeof input === 'object' && 'url' in input) {
        requestUrl = String((input as Request).url)
      }
      const response = Reflect.apply(target, thisArg, args) as Promise<Response>
      if (!isPlayUrlRequest(requestUrl)) {
        return response
      }
      return response.then(async result => {
        try {
          if ([204, 205, 304].includes(result.status)) {
            return result
          }
          const data = await result.clone().json()
          const rewritten = rewritePlayUrlData(data)
          const headers = new Headers(result.headers)
          headers.delete('content-length')
          headers.delete('content-encoding')
          return new page.Response(JSON.stringify(rewritten), {
            status: result.status,
            statusText: result.statusText,
            headers,
          })
        } catch {
          return result
        }
      })
    },
  })
  page.fetch = fetchProxy

  const xhrPrototype = page.XMLHttpRequest.prototype
  const originalOpen = xhrPrototype.open
  const originalSend = xhrPrototype.send
  const hookedOpen = new Proxy(originalOpen, {
    apply(target, thisArg: XMLHttpRequest, args: Parameters<XMLHttpRequest['open']>) {
      ;(thisArg as XMLHttpRequest & { cdnSwitchUrl?: string }).cdnSwitchUrl = String(args[1])
      return Reflect.apply(target, thisArg, args)
    },
  })
  const hookedSend = new Proxy(originalSend, {
    apply(target, thisArg: XMLHttpRequest, args: Parameters<XMLHttpRequest['send']>) {
      const xhr = thisArg as XMLHttpRequest & { cdnSwitchUrl?: string; cdnSwitchData?: unknown }
      if (xhr.cdnSwitchUrl && isPlayUrlRequest(xhr.cdnSwitchUrl)) {
        xhr.addEventListener(
          'readystatechange',
          () => {
            if (xhr.readyState !== XMLHttpRequest.DONE || xhr.cdnSwitchData !== undefined) {
              return
            }
            try {
              if (xhr.responseType === 'json') {
                xhr.cdnSwitchData = rewritePlayUrlData(xhr.response)
                Object.defineProperty(xhr, 'response', { get: () => xhr.cdnSwitchData })
              } else if (xhr.responseType === '' || xhr.responseType === 'text') {
                xhr.cdnSwitchData = JSON.stringify(rewritePlayUrlData(JSON.parse(xhr.responseText)))
                Object.defineProperty(xhr, 'responseText', { get: () => xhr.cdnSwitchData })
                Object.defineProperty(xhr, 'response', { get: () => xhr.cdnSwitchData })
              }
            } catch {
              // 非 JSON 响应保持浏览器原始行为。
            }
          },
          { capture: true },
        )
      }
      return Reflect.apply(target, thisArg, args)
    },
  })
  xhrPrototype.open = hookedOpen
  xhrPrototype.send = hookedSend

  restoreHooks = () => {
    if (page.fetch === fetchProxy) {
      page.fetch = originalFetch
    }
    if (xhrPrototype.open === hookedOpen) {
      xhrPrototype.open = originalOpen
    }
    if (xhrPrototype.send === hookedSend) {
      xhrPrototype.send = originalSend
    }
  }
}

const unload = () => {
  restoreHooks?.()
  restoreHooks = undefined
}

export const component = defineComponentMetadata({
  name: 'cdnSwitch',
  displayName: '播放器 CDN 切换',
  tags: [componentsTags.video],
  author: {
    name: 'GrassBlock1',
    link: 'https://github.com/GrassBlock1',
  },
  options,
  extraOptions: () => import('./ExtraOptions.vue').then(module => module.default),
  entry: installHooks,
  reload: installHooks,
  unload,
})
