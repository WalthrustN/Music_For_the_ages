import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { api } from '../api'
import { speakText, speechInputAvailable, speechOutputAvailable, stopSpeaking, useSpeech } from '../hooks/useSpeech'
import type { ChatTurn, SearchHit, UiAction } from '../types'

export type AssistantHandle = {
  toggleMic: () => void
}

const MODE_KEY = 'music-for-the-ages-agent-mode'

type SendMode = 'talk' | 'send'

function readSendMode(): SendMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'send' ? 'send' : 'talk'
  } catch {
    return 'talk'
  }
}

export function Assistant({
  handleRef,
  onAction,
  onPick,
}: {
  handleRef: RefObject<AssistantHandle | null>
  onAction: (action: UiAction) => void
  onPick: (hit: SearchHit) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [mode, setMode] = useState<SendMode>(readSendMode)
  const [messages, setMessages] = useState<ChatTurn[]>([])
  const modeRef = useRef(mode)
  modeRef.current = mode
  const voiceEpoch = useRef(0)
  const requestEpoch = useRef(0)
  const canListen = speechInputAvailable()
  const canSpeak = speechOutputAvailable()

  useEffect(() => {
    try {
      localStorage.setItem(MODE_KEY, mode)
    } catch {
      // Private browsing can refuse storage. The switch still works for this visit.
    }
  }, [mode])

  useEffect(() => () => stopSpeaking(), [])

  const send = useMutation({
    mutationFn: (text: string) => api.assistant(text, messages),
    onSuccess: (result) => {
      setMessages((current) => [
        ...current,
        {
          role: 'assistant' as const,
          content: result.answer,
          results: result.action?.type === 'showResults' ? result.action.results : undefined,
        },
      ].slice(-40))
      if (result.action) onAction(result.action)
      if (modeRef.current === 'talk' && voiceEpoch.current === requestEpoch.current) speakText(result.answer)
    },
  })

  function submit(text: string) {
    const trimmed = text.trim()
    if (!trimmed || send.isPending) return
    requestEpoch.current = voiceEpoch.current
    stopSpeaking()
    setDraft('')
    setOpen(true)
    setMessages((current) => [...current, { role: 'user' as const, content: trimmed }].slice(-40))
    send.mutate(trimmed)
  }

  const speech = useSpeech((text) => {
    setOpen(true)
    if (modeRef.current === 'send') {
      setDraft((current) => (current.trim() ? `${current.trim()} ${text}` : text))
      return
    }
    submit(text)
  })

  function chooseMode(next: SendMode) {
    setMode(next)
    if (next === 'send') stopSpeaking()
  }

  function toggleMic() {
    setOpen(true)
    if (speech.status === 'idle') voiceEpoch.current += 1
    speech.toggle()
  }

  handleRef.current = { toggleMic }

  const listening = speech.status === 'listening'
  const field = speech.interim || draft
  const buttonLabel = speech.status === 'requesting'
    ? 'Allow microphone'
    : speech.status === 'transcribing'
      ? 'Transcribing'
      : listening
        ? 'Listening'
        : 'Listen'
  const speechNote = !canListen
    ? 'This browser cannot listen. Type a message instead.'
    : mode === 'talk' && !canSpeak
      ? 'This browser cannot speak replies. You will still see them as text.'
      : null

  return (
    <div className="fixed right-3 bottom-3 z-30 flex w-[min(100%-1.5rem,24rem)] flex-col items-end gap-2 sm:right-5 sm:bottom-5">
      {open ? (
        <section className="panel-blur flex max-h-[min(32rem,70vh)] w-full flex-col rounded-3xl border border-white/15 bg-neutral-950/90 shadow-2xl">
          <header className="flex items-center justify-between px-4 py-3">
            <h2 className="font-serif text-xl">Archivist</h2>
            <button type="button" className="text-sm text-stone-300" onClick={() => setOpen(false)} aria-label="Collapse chat">
              Hide
            </button>
          </header>
          <div className="scroll-thin flex min-h-48 flex-1 flex-col gap-3 overflow-y-auto px-4" aria-live="polite">
            {messages.length === 0 ? (
              <p className="text-sm text-stone-300">
                Ask for a song, a playlist, or how many songs are in the archive. Talk back sends each phrase and speaks the reply. Press Send fills the box so you can edit it first.
              </p>
            ) : null}
            {messages.map((message, index) => (
              <div key={`${message.role}-${index}`} className={message.role === 'user' ? 'self-end text-right' : 'self-start'}>
                <p className={`inline-block rounded-2xl px-3 py-2 text-sm ${message.role === 'user' ? 'bg-amber-100 text-neutral-950' : 'bg-white/10 text-ivory'}`}>
                  {message.content}
                </p>
                {message.results ? (
                  <ul className="mt-2 space-y-1">
                    {message.results.map((hit) => (
                      <li key={`${hit.songId}-${hit.year}-${hit.genreSlug}-${hit.rank}`}>
                        <button
                          type="button"
                          className="w-full rounded-xl px-2 py-1 text-left text-sm hover:bg-white/10"
                          onClick={() => onPick(hit)}
                        >
                          #{hit.rank} {hit.title} · {hit.genreName} {hit.year}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
            {listening ? <p className="text-sm text-amber-100">Listening…</p> : null}
            {speech.status === 'transcribing' ? <p className="text-sm text-stone-400">Transcribing…</p> : null}
            {send.isPending ? <p className="text-sm text-stone-400">Looking through the archive…</p> : null}
            {send.isError ? <p className="text-sm text-rose-200" role="alert">{(send.error as Error).message}</p> : null}
          </div>
          <div className="flex flex-col gap-2 p-3">
            <div className="flex rounded-full border border-white/15 p-0.5 text-xs" role="group" aria-label="Send mode">
              <button
                type="button"
                aria-pressed={mode === 'talk'}
                onClick={() => chooseMode('talk')}
                className={`flex-1 rounded-full px-3 py-1.5 ${mode === 'talk' ? 'bg-amber-100 text-neutral-950' : 'text-stone-300 hover:bg-white/10'}`}
              >
                Talk back
              </button>
              <button
                type="button"
                aria-pressed={mode === 'send'}
                onClick={() => chooseMode('send')}
                className={`flex-1 rounded-full px-3 py-1.5 ${mode === 'send' ? 'bg-amber-100 text-neutral-950' : 'text-stone-300 hover:bg-white/10'}`}
              >
                Press Send
              </button>
            </div>
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                submit(field)
              }}
            >
              <label htmlFor="assistant-input" className="sr-only">Message the archivist</label>
              <input
                id="assistant-input"
                value={field}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={
                  speech.status === 'requesting' ? 'Allow the microphone…'
                    : listening ? 'Listening…'
                      : speech.status === 'transcribing' ? 'Transcribing…'
                        : mode === 'send' ? 'Speak to fill this, then Send'
                          : 'Name a song, or type'
                }
                className="min-w-0 flex-1 rounded-full border border-white/20 bg-black/40 px-3 py-2 text-sm"
              />
              <button type="submit" className="rounded-full bg-amber-100 px-3 py-2 text-sm text-neutral-950" disabled={send.isPending}>
                Send
              </button>
            </form>
          </div>
          {speechNote ? <p className="px-4 pb-3 text-sm text-stone-400">{speechNote}</p> : null}
          {speech.error ? <p className="px-4 pb-3 text-sm text-rose-200" role="alert">{speech.error}</p> : null}
        </section>
      ) : null}
      <button
        type="button"
        aria-pressed={listening}
        aria-busy={speech.status === 'transcribing'}
        aria-label={listening ? 'Stop listening' : buttonLabel}
        onClick={toggleMic}
        className={`flex h-14 items-center justify-center gap-2 rounded-full bg-amber-100 px-5 text-sm font-medium text-neutral-950 shadow-lg ${listening ? 'motion-safe:animate-pulse ring-4 ring-amber-200/70' : ''}`}
      >
        <span aria-hidden="true" className="text-base leading-none">{listening ? '●' : '○'}</span>
        {buttonLabel}
      </button>
    </div>
  )
}
