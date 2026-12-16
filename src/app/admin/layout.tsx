import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'
import { currentUser, isAdminUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser()

  if (!isAdminUser(user)) {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
          <ShieldAlert className="size-7" aria-hidden />
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-white">Access Denied</h1>
        <p className="mt-2 text-sm text-[#98A7B5]">
          Only the administrator account can access this page.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-gradient-to-r from-[#0DFDE4] to-[#00BAE6] px-5 text-sm font-extrabold text-[#061529] transition-opacity hover:opacity-90"
        >
          Back to Home
        </Link>
      </div>
    )
  }

  return <>{children}</>
}
