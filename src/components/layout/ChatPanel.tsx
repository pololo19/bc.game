'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Info, LoaderCircle, Reply, Send, Smile, X, XCircle } from 'lucide-react'
import { avatarFor } from '@/lib/avatar'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

interface Message {
  id: string
  userId?: string
  username: string
  avatar: string | null
  level?: number
  body: string
  at: number
}

const RULES = [
  "Don't spam, harass or be offensive to other users. Also, avoid using CAPS! No one likes to be screamed at!",
  "Don't beg or ask for loans, rains, tips and doubling coins.",
  'No suspicious behavior that can be seen as potential scams.',
  "Don't engage in any forms of advertising/ trading/ selling/ buying or offering services.",
  "Don't use URL shortener. Always submit the original link.",
  'Use the designated language chatrooms accordingly.',
]

const MESSAGE_LIMIT = 240
const EmojiPicker = dynamic(() => import('emoji-picker-react'), {
  ssr: false,
  loading: () => <p role="status" className="rounded-xl bg-[#1D293B] p-3 text-sm text-white">Loading emoji…</p>,
})

function levelColor(level: number) {
  if (level > 106) return '#00C2FF'
  if (level > 69) return '#B26EFA'
  if (level > 21) return '#F7F370'
  if (level > 7) return '#BDBDBD'
  if (level > 1) return '#D98D7B'
  if (level > 0) return '#57C439'
  return '#F42F73'
}

function formatTime(at: number) {
  const date = new Date(at)
  let hours = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const suffix = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12 || 12
  return `${hours}:${minutes} ${suffix}`
}

function formatDay(at: number) {
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function dayKey(at: number) {
  const date = new Date(at)
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

function MessageText({ body, mine }: { body: string; mine: boolean }) {
  const parts = body.split(/(@[A-Za-z0-9_]+)/g)
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith('@') ? (
          <span key={index} className={mine ? 'font-medium text-white' : 'font-medium text-[#44DDFF]'}>
            {part}
          </span>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  )
}

export function ChatPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, openAuth } = useSession()
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [ready, setReady] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const emojiButtonRef = useRef<HTMLButtonElement>(null)
  const composerRef = useRef<HTMLDivElement>(null)
  const pinnedToBottom = useRef(true)

  useEffect(() => {
    if (!open) return
    setReady(false)
    const source = new EventSource('/api/chat?room=en')

    source.addEventListener('init', (e) => {
      setMessages(JSON.parse((e as MessageEvent).data))
      setReady(true)
    })
    source.addEventListener('message', (e) => {
      const msg = JSON.parse((e as MessageEvent).data) as Message
      setMessages((prev) => [...prev.slice(-199), msg])
    })

    return () => source.close()
  }, [open])

  useEffect(() => {
    if (!open) setEmojiOpen(false)
  }, [open])

  useEffect(() => {
    if (!emojiOpen) return
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !composerRef.current?.contains(event.target)) {
        setEmojiOpen(false)
      }
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [emojiOpen])

  useEffect(() => {
    if (pinnedToBottom.current && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages, emojiOpen])

  async function send(e?: React.FormEvent) {
    e?.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    if (!user) return openAuth('login')

    setEmojiOpen(false)
    setSending(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body, room: 'en' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setDraft('')
    } catch (err) {
      toast.error((err as Error).message || 'Could not send message')
    } finally {
      setSending(false)
    }
  }

  function insertEmoji(emoji: string) {
    const input = inputRef.current
    if (!input) return
    const start = input.selectionStart
    const end = input.selectionEnd
    const next = draft.slice(0, start) + emoji + draft.slice(end)
    if (next.length > MESSAGE_LIMIT) {
      toast.error('Message is too long')
      return
    }
    setDraft(next)
    setEmojiOpen(false)
    input.focus()
    requestAnimationFrame(() => input.setSelectionRange(start + emoji.length, start + emoji.length))
  }

  function replyTo(username: string) {
    if (!user) return openAuth('login')
    setDraft((current) => {
      const mention = `@${username} `
      return current.startsWith(mention) ? current : `${mention}${current}`
    })
    inputRef.current?.focus()
  }

  if (!open) return null

  return (
    <aside className="fixed top-[var(--promo-bar,0px)] right-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 flex w-full flex-col border-l border-[#0C2442] bg-[#0E172A] shadow-[-9px_0_17px_rgba(0,0,0,0.25)] sm:w-[330px] lg:sticky lg:top-0 lg:z-0 lg:h-full">
      <div className="flex h-header shrink-0 items-center justify-between border-b border-[#0C2442] px-5">
        <h2 className="text-[18px] font-semibold text-white">Chat</h2>
        <div className="flex gap-[13px]">
          <button
            type="button"
            aria-label="Chat rules"
            onClick={() => setRulesOpen(true)}
            className="grid size-7 place-items-center rounded-[14px] text-[#9ca3af] hover:text-white"
          >
            <Info className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Close chat"
            onClick={onClose}
            className="grid size-7 place-items-center rounded-[14px] text-[#9ca3af] hover:text-white"
          >
            <XCircle className="size-5" />
          </button>
        </div>
      </div>

      <div
        ref={listRef}
        onScroll={(event) => {
          const el = event.currentTarget
          pinnedToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
        }}
        className="relative flex-1 overflow-y-auto pb-5"
      >
        {!ready && (
          <div className="absolute inset-0 grid place-items-center bg-[#0E172A]/50">
            <span className="flex gap-1" aria-label="Loading chat">
              <span className="size-2 animate-bounce rounded-full bg-[#00AAE6] [animation-delay:-0.2s]" />
              <span className="size-2 animate-bounce rounded-full bg-[#00AAE6] [animation-delay:-0.1s]" />
              <span className="size-2 animate-bounce rounded-full bg-[#00AAE6]" />
            </span>
          </div>
        )}
        {ready && messages.length === 0 && (
          <p className="mt-8 text-center text-xs text-[#98A7B5]">No messages yet. Say hello.</p>
        )}
        <div className="flex flex-col gap-0.5 py-2">
          {messages.map((message, index) => {
            const mine = Boolean(user && (message.userId ? message.userId === user.id : message.username === user.username))
            const level = message.level ?? 0
            const showDay = index === 0 || dayKey(message.at) !== dayKey(messages[index - 1].at)
            return (
              <div key={message.id}>
                {showDay && (
                  <div className="my-1 flex justify-center">
                    <span className="rounded-xl border border-[#38BDF8] px-5 py-0.5 text-[11px] text-gray-200 sm:text-xs">
                      {formatDay(message.at)}
                    </span>
                  </div>
                )}
                <div className={cn('group flex w-full gap-2 px-2.5 py-1.5', mine && 'flex-row-reverse')}>
                  <div className="relative h-fit w-[45px] shrink-0">
                    <img
                      src={avatarFor(message.username, message.avatar)}
                      alt=""
                      className="size-[45px] rounded-full object-cover"
                    />
                    <span
                      className="absolute -bottom-[3px] left-1/2 -translate-x-1/2 rounded px-1.5 text-[11px] font-extrabold leading-4 text-[#222]"
                      style={{ backgroundColor: levelColor(level) }}
                    >
                      V{level}
                    </span>
                  </div>
                  <div className={cn('min-w-0', mine ? 'text-right' : 'text-left')}>
                    <div className={cn('flex items-center gap-2 pl-1 text-xs', mine && 'justify-end')}>
                      {!mine && <span className="font-semibold text-[#6b7280]">{message.username}</span>}
                      <span className="text-[11px] font-normal text-[#999]">{formatTime(message.at)}</span>
                      {!mine && (
                        <button
                          type="button"
                          aria-label={`Reply to ${message.username}`}
                          onClick={() => replyTo(message.username)}
                          className="hidden text-white group-hover:block"
                        >
                          <Reply className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <div
                      className={cn(
                        'mt-0.5 inline-block max-w-[220px] rounded-lg px-2 py-1.5 text-left text-[13px] break-words',
                        mine ? 'bg-[#8873DD] text-[#DDD]' : 'bg-[#283548] text-[#CCC]',
                      )}
                    >
                      <MessageText body={message.body} mine={mine} />
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div
        ref={composerRef}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setEmojiOpen(false)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !emojiOpen) return
          event.preventDefault()
          setEmojiOpen(false)
          emojiButtonRef.current?.focus()
        }}
        className="shrink-0 border-t border-[#0C2442] bg-[#0E172A]"
      >
        <form onSubmit={send} className="flex items-center gap-2 px-2 py-2.5">
          <div className="flex min-w-0 flex-1 items-center rounded-xl bg-[#283548] focus-within:ring-1 focus-within:ring-cyan-400/60">
            <textarea
              aria-label="Message"
              ref={inputRef}
              value={draft}
              rows={1}
              maxLength={MESSAGE_LIMIT}
              readOnly={sending}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  void send()
                }
              }}
              placeholder={user ? 'Enter message here' : 'Sign in to chat'}
              className="block h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-3 text-[13px] leading-5 text-white outline-none placeholder:text-[#98A7B5]"
            />
            <button
              ref={emojiButtonRef}
              type="button"
              aria-label="Choose emoji"
              aria-expanded={emojiOpen}
              aria-controls={emojiOpen ? 'chat-emoji-picker' : undefined}
              disabled={sending}
              onClick={() => setEmojiOpen((current) => !current)}
              className={cn(
                'mr-1 grid size-9 shrink-0 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50',
                emojiOpen ? 'bg-[#0C344C] text-[#00BAE6]' : 'text-[#B7C5D4] hover:bg-white/10 hover:text-white',
              )}
            >
              <Smile className="size-5" />
            </button>
          </div>
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label={sending ? 'Sending message' : 'Send message'}
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-cyan-400 text-[#0E172A] enabled:hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:cursor-default disabled:bg-[#283548] disabled:text-[#98A7B5]"
          >
            {sending ? <LoaderCircle className="size-5 animate-spin" /> : <Send className="size-5" />}
          </button>
        </form>
        {emojiOpen && (
          <div id="chat-emoji-picker" className="mx-2 mb-2">
            <EmojiPicker
              theme="dark"
              emojiStyle="native"
              searchDisabled
              suggestedEmojisMode="recent"
              previewConfig={{ showPreview: false }}
              width="100%"
              height="min(240px, 40dvh)"
              onEmojiClick={({ emoji }) => insertEmoji(emoji)}
            />
          </div>
        )}
      </div>

      {rulesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close chat rules" className="absolute inset-0 bg-black/60" onClick={() => setRulesOpen(false)} />
          <div className="relative z-10 w-full max-w-md rounded-xl bg-[#1D293B] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">Chat Rules</h3>
              <button type="button" aria-label="Close" onClick={() => setRulesOpen(false)} className="text-[#98A7B5] hover:text-white">
                <X className="size-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[#98A7B5]">
              {RULES.map((rule, index) => (
                <p key={rule}>{index + 1}. {rule}</p>
              ))}
              <p className="pt-4">List of our full rules can be found on our forum.</p>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
