import { afterEach, describe, expect, it, vi } from 'vitest'

// The banner text is produced only by this loader. Playback renders it when the
// promise rejects, and it does not ask for the script again after that.

type FakeScript = {
  src: string
  async: boolean
  onerror: (() => void) | null
  parentNode: { insertBefore: (node: FakeScript, before: FakeScript) => void } | null
}

type BrowserGlobal = typeof globalThis & {
  YT?: { Player?: unknown }
  onYouTubeIframeAPIReady?: () => void
}

function browser(): BrowserGlobal {
  return globalThis as BrowserGlobal
}

function installDom() {
  const scripts: FakeScript[] = []
  let behavior: 'error' | 'ready' | 'throw' = 'ready'
  const head = {
    appendChild(script: FakeScript) {
      script.parentNode = head
      scripts.push(script)
      queueMicrotask(() => {
        if (behavior === 'error') {
          script.onerror?.()
          return
        }
        if (behavior === 'throw') {
          // The real iframe_api script can throw while inserting its widget script.
          // A runtime throw does not fire the script's error event.
          try {
            throw new Error('youtube loader crashed')
          } catch {
            // Swallow it the way a browser reports a script exception: not via onerror.
          }
          return
        }
        browser().onYouTubeIframeAPIReady?.()
      })
    },
    insertBefore(node: FakeScript, before: FakeScript) {
      scripts.splice(Math.max(0, scripts.indexOf(before)), 0, node)
    },
  }
  vi.stubGlobal('document', {
    head,
    createElement: () => ({ src: '', async: false, onerror: null, parentNode: null }),
    getElementsByTagName: () => scripts,
  })
  vi.stubGlobal('window', globalThis)
  delete browser().YT
  delete browser().onYouTubeIframeAPIReady
  return {
    scripts,
    setBehavior(next: 'error' | 'ready' | 'throw') {
      behavior = next
    },
  }
}

async function loadApi() {
  vi.resetModules()
  const mod = await import('../../web/src/youtube-player.ts')
  return mod.loadYouTubeIframeApi
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('YouTube player load', () => {
  it('rejects with the banner reason when the iframe API script fires error', async () => {
    const dom = installDom()
    dom.setBehavior('error')
    const loadYouTubeIframeApi = await loadApi()

    const pending = loadYouTubeIframeApi()
    await expect(pending).rejects.toThrow('The player could not load.')
    expect(dom.scripts).toHaveLength(1)
    expect(dom.scripts[0]?.src).toBe('https://www.youtube.com/iframe_api')
  })

  it('does not use that reason when the API script runs and then throws', async () => {
    installDom().setBehavior('throw')
    const loadYouTubeIframeApi = await loadApi()
    let settled = false
    const pending = loadYouTubeIframeApi().then(
      () => {
        settled = true
      },
      () => {
        settled = true
      },
    )
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(settled).toBe(false)
    void pending
  })

  it('can load on a later call after the script request failed', async () => {
    const dom = installDom()
    dom.setBehavior('error')
    const loadYouTubeIframeApi = await loadApi()
    await expect(loadYouTubeIframeApi()).rejects.toThrow('The player could not load.')

    dom.setBehavior('ready')
    await expect(loadYouTubeIframeApi()).resolves.toBeUndefined()
    expect(dom.scripts).toHaveLength(2)
  })

  it('resolves once the API reports it is ready', async () => {
    installDom().setBehavior('ready')
    const loadYouTubeIframeApi = await loadApi()
    await expect(loadYouTubeIframeApi()).resolves.toBeUndefined()
    await expect(loadYouTubeIframeApi()).resolves.toBeUndefined()
  })
})
