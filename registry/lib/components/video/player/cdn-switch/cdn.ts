import { getComponentSettings } from '@/core/settings'

export const cdnServices = [
  { id: 'ali', label: 'ali（阿里云）', host: 'upos-sz-mirrorali.bilivideo.com' },
  { id: 'alib', label: 'alib（阿里云）', host: 'upos-sz-mirroralib.bilivideo.com' },
  { id: 'alio1', label: 'alio1（阿里云）', host: 'upos-sz-mirroralio1.bilivideo.com' },
  { id: 'cos', label: 'cos（腾讯云）', host: 'upos-sz-mirrorcos.bilivideo.com' },
  { id: 'cosb', label: 'cosb（腾讯云，VOD 加速）', host: 'upos-sz-mirrorcosb.bilivideo.com' },
  { id: 'coso1', label: 'coso1（腾讯云）', host: 'upos-sz-mirrorcoso1.bilivideo.com' },
  { id: 'hw', label: 'hw（华为云）', host: 'upos-sz-mirrorhw.bilivideo.com' },
  { id: 'hwb', label: 'hwb（华为云）', host: 'upos-sz-mirrorhwb.bilivideo.com' },
  { id: 'hwo1', label: 'hwo1（华为云）', host: 'upos-sz-mirrorhwo1.bilivideo.com' },
  { id: 'hw08c', label: '08c（华为云）', host: 'upos-sz-mirror08c.bilivideo.com' },
  { id: 'hw08h', label: '08h（华为云）', host: 'upos-sz-mirror08h.bilivideo.com' },
  { id: 'hw08ct', label: '08ct（华为云）', host: 'upos-sz-mirror08ct.bilivideo.com' },
  { id: 'tfHw', label: 'tf_hw（华为云）', host: 'upos-tf-all-hw.bilivideo.com' },
  { id: 'tfTx', label: 'tf_tx（腾讯云）', host: 'upos-tf-all-tx.bilivideo.com' },
  { id: 'akamai', label: 'akamai（海外）', host: 'upos-hz-mirrorakam.akamaized.net' },
  { id: 'aliov', label: 'aliov（阿里云海外）', host: 'upos-sz-mirroraliov.bilivideo.com' },
  { id: 'cosov', label: 'cosov（腾讯云海外）', host: 'upos-sz-mirrorcosov.bilivideo.com' },
  { id: 'hwov', label: 'hwov（华为云海外）', host: 'upos-sz-mirrorhwov.bilivideo.com' },
  { id: 'hkBcache', label: 'hk_bcache（哔哩哔哩香港）', host: 'cn-hk-eq-bcache-01.bilivideo.com' },
] as const

export type CdnServiceId = (typeof cdnServices)[number]['id']

export const getCdnSettings = () =>
  getComponentSettings<{ cdnOrder: CdnServiceId[]; blockPcdn: boolean }>('cdnSwitch').options

export const getEnabledCdnOrder = (): CdnServiceId[] => {
  const configured = getCdnSettings().cdnOrder
  if (!Array.isArray(configured)) {
    return []
  }
  return configured.filter((id): id is CdnServiceId => cdnServices.some(cdn => cdn.id === id))
}

export const getCdnRank = (url: string): number => {
  let hostname: string
  try {
    hostname = new URL(url).hostname
  } catch {
    return Number.MAX_SAFE_INTEGER
  }
  const service = cdnServices.find(cdn => cdn.host === hostname)
  if (!service) {
    return Number.MAX_SAFE_INTEGER
  }
  const rank = getEnabledCdnOrder().indexOf(service.id)
  return rank < 0 ? Number.MAX_SAFE_INTEGER : rank
}

export const isPcdnUrl = (url: string): boolean => {
  try {
    const parsedUrl = new URL(url)
    return (
      /(?:^|\.)(?:mcdn|yirujs|pcdn)(?:\.|$)/i.test(parsedUrl.hostname) ||
      parsedUrl.searchParams.get('os') === 'mcdn'
    )
  } catch {
    return false
  }
}
const canReplaceHost = (url: string): boolean => {
  try {
    const parsedUrl = new URL(url)
    if (
      !parsedUrl.pathname.includes('/upgcxcode/') ||
      parsedUrl.hostname.endsWith('.akamaized.net')
    ) {
      return false
    }
    return (
      isPcdnUrl(url) ||
      /^(?:upos-\w+-(?!302)\w+|(?:upos|proxy)-tf-[^/]+)\.(?:bilivideo\.(?:com|net)|akamaized\.net)$/i.test(
        parsedUrl.hostname,
      )
    )
  } catch {
    return false
  }
}

function rankCandidates(urls: string[]): string[] {
  return urls
    .map((url, index) => ({ url, index, rank: getCdnRank(url) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ url }) => url)
}

const getOrderedCandidates = (candidates: string[], blockPcdn: boolean): string[] => {
  const enabledOrder = getEnabledCdnOrder()
  const template = candidates.find(canReplaceHost)
  const generated: string[] = []
  if (template) {
    enabledOrder.forEach(id => {
      if (id === 'akamai') {
        return
      }
      const service = cdnServices.find(cdn => cdn.id === id)
      if (!service) {
        return
      }
      const url = new URL(template)
      url.hostname = service.host
      generated.push(url.href)
    })
  }
  const pcdnProxyFallbacks = blockPcdn
    ? candidates
        .filter(url => {
          try {
            const parsedUrl = new URL(url)
            return (
              isPcdnUrl(url) &&
              /\.mcdn\.bilivideo\.(?:com|cn|net)$/i.test(parsedUrl.hostname) &&
              /^\/v\d+\/resource/.test(parsedUrl.pathname)
            )
          } catch {
            return false
          }
        })
        .map(url => {
          const proxyUrl = new URL('https://proxy-tf-all-ws.bilivideo.com')
          proxyUrl.searchParams.set('url', url)
          return proxyUrl.href
        })
    : []
  const filtered = blockPcdn ? candidates.filter(url => !isPcdnUrl(url)) : candidates
  const ordered = rankCandidates([...generated, ...pcdnProxyFallbacks, ...filtered])
  return [...new Set(ordered)]
}

const rewriteCandidateFields = (value: Record<string, unknown>) => {
  let primaryKey: 'baseUrl' | 'base_url' | 'url' | undefined
  if (typeof value.baseUrl === 'string') {
    primaryKey = 'baseUrl'
  } else if (typeof value.base_url === 'string') {
    primaryKey = 'base_url'
  } else if (typeof value.url === 'string') {
    primaryKey = 'url'
  }
  if (!primaryKey) {
    return
  }
  let backupKey: 'backupUrl' | 'backup_url' | undefined
  if (Array.isArray(value.backupUrl)) {
    backupKey = 'backupUrl'
  } else if (Array.isArray(value.backup_url)) {
    backupKey = 'backup_url'
  }
  const primary = value[primaryKey] as string
  const backups = backupKey
    ? (value[backupKey] as unknown[]).filter((item): item is string => typeof item === 'string')
    : []
  const candidates = getOrderedCandidates(
    [primary, ...backups].filter(Boolean),
    getCdnSettings().blockPcdn,
  )
  value[primaryKey] = candidates[0] ?? ''
  if (backupKey || candidates.length > 1) {
    const fallbackKey = backupKey ?? (primaryKey === 'baseUrl' ? 'backupUrl' : 'backup_url')
    value[fallbackKey] = candidates.slice(1)
  }
}

export const rewritePlayUrlData = (data: unknown): unknown => {
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit)
    } else if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>
      rewriteCandidateFields(record)
      Object.values(record).forEach(visit)
    }
  }
  visit(data)
  return data
}

export const isPlayUrlRequest = (url: string): boolean => {
  try {
    return /(?:^|\/)playurl(?:\/|$)/i.test(new URL(url, location.href).pathname)
  } catch {
    return false
  }
}
