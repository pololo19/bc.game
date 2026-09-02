import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatMultiplier(value: number): string {
  if (value >= 1000) return `${Math.round(value).toLocaleString()}x`
  return `${value.toFixed(2)}x`
}

export function timeAgo(date: Date | string | number): string {
  const then = new Date(date).getTime()
  const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000))
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export function shortId(id: string): string {
  return id.slice(-8).toUpperCase()
}
