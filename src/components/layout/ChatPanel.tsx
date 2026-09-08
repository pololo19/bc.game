'use client'

import { useEffect, useRef, useState } from 'react'
import { Send, X } from 'lucide-react'
import { Avatar } from '@/components/art/Icons'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'

interface Message {
  id: string
  username: string
  avatar: string | null
  body: string
  at: number
}

interface Props {
  open: boolean
  onClose: () => void
}

export function ChatPanel({ open, onClose }: Props) {
  const { user, openAuth } = useSession()
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const pinnedToBottom = useRef(true)

  useEffect(() => {
    // Only hold a stream open while the panel is actually visible.
    if (!open) return
    const source = new EventSource('/api/chat?room=en')

    source.addEventListener('init', (e) => {
      setMessages(JSON.parse((e as MessageEvent).data))
    })
    source.addEventListener('message', (e) => {
      const msg = JSON.parse((e as MessageEvent).data) as Message
      setMessages((prev) => [...prev.slice(-199), msg])
    })

    return () => source.close()
  }, [open])

  useEffect(() => {
    // Don't yank the view down if the user has scrolled up to read history.
    if (pinnedToBottom.current && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const body = draft.trim()
    if (!body) return
    if (!user) return openAuth('login')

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

  if (!open) return null

  return (
    <aside className="fixed top-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] right-0 z-40 flex w-full max-w-sm flex-col border-l border-line-soft bg-surface lg:sticky lg:top-0 lg:z-0 lg:h-dvh lg:w-80">
      <div className="flex h-header shrink-0 items-center justify-between border-b border-line-soft px-4">
        <h2 className="text-sm font-semibold">
          Chat <span className="ml-1 text-xs font-normal text-faint">English</span>
        </h2>
        <button
          onClick={onClose}
          aria-label="Close chat"
          className="rounded-md p-1.5 text-faint hover:bg-elevated hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>

      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget
          pinnedToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
        }}
        className="flex-1 space-y-2 overflow-y-auto p-3"
      >
        {messages.length === 0 && (
          <p className="mt-8 text-center text-xs text-faint">No messages yet. Say hello.</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className="animate-rise flex items-start gap-2 text-sm">
            {/*
             * Identicon derived from the username by a pure hash — same markup
             * on the server and after hydration.
             */}
            <Avatar name={m.username} size={20} className="mt-0.5" />
            <p className="min-w-0 flex-1 break-words">
              <span className="mr-1.5 text-xs font-semibold text-brand">{m.username}</span>
              <span className="text-muted">{m.body}</span>
            </p>
          </div>
        ))}
      </div>

      <form onSubmit={send} className="shrink-0 border-t border-line-soft p-3">
        <div className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 focus-within:border-brand/60">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={user ? 'Send a message…' : 'Sign in to chat'}
            maxLength={240}
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-faint"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label="Send"
            className={cn(
              'rounded-md p-1.5 transition-colors',
              draft.trim() ? 'text-brand hover:bg-elevated' : 'text-faint',
            )}
          >
            <Send className="size-4" />
          </button>
        </div>
      </form>
    </aside>
  )
}
