import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import {
  Ban,
  HandCoins,
  HeartHandshake,
  LifeBuoy,
  Scale,
  ShieldAlert,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { HOUSE_EDGE } from '@/lib/constants'
import { cn } from '@/lib/utils'

export const metadata: Metadata = {
  title: 'Responsible Gambling',
  description:
    'Play-money demo. The real odds behind every game, the warning signs of gambling harm, the tools that help, and where to find support.',
}

/** Percentages are derived from the one constant the games actually use. */
const EDGE_PCT = (HOUSE_EDGE * 100).toFixed(2)
const RTP_PCT = ((1 - HOUSE_EDGE) * 100).toFixed(2)
const COST_PER_100 = (HOUSE_EDGE * 100).toFixed(2)

type Tone = 'brand' | 'gold' | 'danger' | 'info' | 'violet'

const TONE_TEXT: Record<Tone, string> = {
  brand: 'text-brand',
  gold: 'text-gold',
  danger: 'text-danger',
  info: 'text-info',
  violet: 'text-violet',
}

const WARNING_SIGNS: { sign: string; detail: string }[] = [
  {
    sign: 'Chasing losses',
    detail:
      'Betting again mainly to win back what you just lost, or raising the stake straight after a loss to get level.',
  },
  {
    sign: 'Betting more than you meant to',
    detail:
      'Stakes, deposits or session lengths creeping past the limit you set for yourself — and doing it repeatedly.',
  },
  {
    sign: 'Needing more for the same feeling',
    detail: 'The stakes that used to be exciting stop registering, so the stakes go up.',
  },
  {
    sign: 'Playing with money that had a job',
    detail:
      'Using money set aside for rent, bills or food; borrowing from people, selling things, or taking on credit to keep playing.',
  },
  {
    sign: 'Hiding it',
    detail:
      'Clearing history, understating the time or the amounts, or lying about it to people close to you.',
  },
  {
    sign: 'Playing to escape',
    detail:
      'Gambling mainly to get away from stress, anxiety, boredom, loneliness or low mood, rather than for entertainment.',
  },
  {
    sign: 'Restless or irritable when you stop',
    detail:
      'Feeling tense, agitated or short-tempered when you try to cut down or stop — or finding you cannot stop once you have started.',
  },
  {
    sign: 'It is costing you elsewhere',
    detail: 'Sleep, work, study, money you cannot replace, or a relationship you care about.',
  },
]

const TOOLS: { name: string; detail: string }[] = [
  {
    name: 'Deposit limits',
    detail:
      'A cap on how much you can pay in per day, week or month. A decrease takes effect immediately; an increase only after a cooling-off delay, so the limit cannot be raised in the moment you most want to raise it.',
  },
  {
    name: 'Loss limits',
    detail:
      'A cap on net losses over a period. Tighter and more honest than a deposit limit, because it also counts winnings that get re-wagered rather than withdrawn.',
  },
  {
    name: 'Session timers',
    detail:
      'A limit on how long a single session may run, which ends the session when the time is up. Sessions run long partly because nothing in a casino interface ever marks the time.',
  },
  {
    name: 'Reality checks',
    detail:
      'A periodic interruption stating plainly how long you have been playing and how much you are up or down, requiring an acknowledgement before play resumes.',
  },
  {
    name: 'Self-exclusion',
    detail:
      'A binding block on your own account for a fixed term — commonly six months to five years, and in some schemes for life — which the operator cannot lift early even if you ask it to. Several countries run a national register that covers every licensed operator at once, rather than one account at a time.',
  },
]

const OWN_LIMITS: string[] = [
  'Decide the amount before you start, and treat it as already spent — not as a float you expect to get back.',
  'Set a timer outside the app. Nothing inside one will tell you how long you have been here.',
  'Never top up mid-session to recover a loss. That decision is worth making before you are losing, not during.',
  'Keep money for gambling separate from money that has a job to do.',
  'Do not play to feel better. It is the single strongest predictor on the list above.',
]

const HELP: { org: string; where: string; detail: string }[] = [
  {
    org: 'GamCare',
    where: 'United Kingdom',
    detail:
      'A charity that runs the National Gambling Helpline — free and confidential — alongside free treatment, moderated forums and one-to-one chat.',
  },
  {
    org: 'National Council on Problem Gambling',
    where: 'United States',
    detail:
      'Operates a national problem-gambling helpline reachable by phone, text and chat, and routes callers on to services in their own state.',
  },
  {
    org: 'Gambling Therapy',
    where: 'International',
    detail:
      'Free online support in a range of languages: moderated forums, group and one-to-one chat, aimed at people who cannot easily reach a local service.',
  },
  {
    org: 'Gamblers Anonymous',
    where: 'Worldwide',
    detail:
      'A free fellowship of peer-support meetings, in person and online, in many countries. Gam-Anon is the parallel programme for family members and friends.',
  },
]

export default function ResponsiblePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <ShieldAlert className="size-6 text-brand" aria-hidden /> Responsible Gambling
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The arithmetic on this page is real even though the money is not. It covers what the odds
          here actually are, what problem gambling looks like from the inside, the controls a
          real-money site is expected to give you, and where to find help that has nothing to do
          with us.
        </p>
      </header>

      {/* 1 — the honesty clause, first thing on the page. */}
      <section
        aria-labelledby="play-money"
        className="rounded-card border border-brand/25 bg-brand/5 p-5"
      >
        <h2 id="play-money" className="flex items-center gap-2 text-base font-semibold">
          <Ban className="size-5 shrink-0 text-brand" aria-hidden /> No real money is involved
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Every balance, deposit, withdrawal and payout in this build is simulated. The chips are
          play money handed out by a faucet. No cryptocurrency is ever sent, received, held or owed,
          nothing can be cashed out, and there is no way to lose money here.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Which is exactly why the rest of this page is worth reading. The mechanics reproduced here
          — the one-second replay, the near miss, the balance climbing back after a loss — are the
          ones that make real gambling harmful, and they work the same way on people whether the
          number in the corner is money or not. If a session on a play-money demo starts to feel
          compulsive, take that seriously. It is the clearest signal you will ever get for free.
        </p>
      </section>

      {/* 2 */}
      <Section id="odds" title="Know the odds" icon={Scale} tone="gold">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat
            label="House edge"
            value={`${EDGE_PCT}%`}
            note="Identical across every game in this build."
            emphasis
          />
          <Stat
            label="Expected return"
            value={`${RTP_PCT}%`}
            note="Of everything wagered — not of what you put in."
          />
          <Stat
            label="Expected cost"
            value={`$${COST_PER_100}`}
            note="Per $100 wagered, averaged over the long run."
          />
        </div>

        <p className="text-sm leading-relaxed text-muted">
          Every game here runs a {EDGE_PCT}% house edge, so the expected return is {RTP_PCT}% of
          everything you wager. Note what that is a percentage of: not your deposit and not your
          balance, but the running total of every stake you place. Wagering accumulates far faster
          than people expect. A $1 bet placed a thousand times is $1,000 wagered and roughly $10 of
          expected loss, even if your balance never showed more than a few dollars at once. A fast
          game with a small stake is not a small amount of gambling.
        </p>

        <p className="text-sm leading-relaxed text-muted">
          Over a handful of bets, results scatter widely in both directions. That scatter is what
          makes a session feel winnable, and it is why winning streaks happen to everybody and prove
          nothing. Over thousands of bets the scatter shrinks against the total wagered and the
          return converges on {RTP_PCT}%. There is no length of play at which the edge stops
          applying — the longer you play, the more reliably it applies.
        </p>

        <div className="rounded-lg border border-line-soft bg-surface p-4">
          <h3 className="text-sm font-semibold text-ink">The gambler’s fallacy</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            The gambler’s fallacy is the belief that past results change the ones still to come:
            that red is “due” after a run of black, that a cold streak means a win must be close,
            that a hot streak will carry on. It is false everywhere, and here it is false in a way
            you can verify yourself. Each bet draws a fresh nonce, and the outcome is derived by
            HMAC-SHA256 over the server seed, your client seed and that nonce. Nonce 41 is computed
            without any reference to what nonce 40 returned. Every link in the chain is checkable,
            and every link is independent of the last.
          </p>
        </div>

        <p className="text-sm leading-relaxed text-muted">
          For the same reason, no betting system changes anything. Martingale, doubling after a
          loss, flat betting, stopping at a target, reading a pattern into the last hundred results
          — each is just a sequence of independent bets, and a sequence of {RTP_PCT}% bets has an
          expected return of {RTP_PCT}%. What a system can change is the shape of the loss:
          doubling after a loss trades many small wins for one rare, very large loss, which is why
          it feels like it works right up until it does not. It never moves the average.
        </p>
      </Section>

      {/* 3 */}
      <Section id="warning-signs" title="Warning signs" icon={TriangleAlert} tone="danger">
        <p className="text-sm leading-relaxed text-muted">
          These are the patterns clinicians look for when assessing gambling harm. This is not a
          diagnostic tool, and no single item means much on its own. Several of them, recurring over
          time, are worth taking seriously — and worth saying out loud to someone.
        </p>

        <ul className="space-y-3">
          {WARNING_SIGNS.map((item) => (
            <li key={item.sign} className="flex gap-3">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-danger/80" aria-hidden />
              <p className="text-sm leading-relaxed text-muted">
                <span className="font-semibold text-ink">{item.sign}</span> — {item.detail}
              </p>
            </li>
          ))}
        </ul>

        <p className="text-sm leading-relaxed text-muted">
          The people around a gambler are affected too. Partners, family and friends can get support
          in their own right, without waiting for the person gambling to ask for it first.
        </p>

        <div className="rounded-lg border border-danger/30 bg-danger/5 p-4">
          <p className="text-sm leading-relaxed text-ink">
            Gambling harm carries a genuinely raised risk of suicide. If you or someone else is in
            immediate danger, or you are having thoughts of suicide, contact your local emergency
            number or a suicide-prevention line in your country now — ahead of anything else on this
            page.
          </p>
        </div>
      </Section>

      {/* 4 */}
      <Section id="tools" title="Tools that help" icon={Timer} tone="info">
        <div className="rounded-lg border border-gold/30 bg-gold/5 p-4">
          <p className="text-sm leading-relaxed text-ink">
            None of the five controls below exists in this build. This demo cannot measure or
            restrain your play, and it should not be mistaken for a site that can.
          </p>
        </div>

        <ul className="divide-y divide-line-soft">
          {TOOLS.map((tool) => (
            <li key={tool.name} className="py-3 first:pt-0 last:pb-0">
              <p className="text-sm font-semibold text-ink">{tool.name}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{tool.detail}</p>
            </li>
          ))}
        </ul>

        <p className="text-sm leading-relaxed text-muted">
          In most regulated markets these are not courtesies. A licensed real-money operator is
          required to offer them, to keep them easy to find, to apply a reduction immediately and to
          delay any increase. Requirements vary by jurisdiction and several go considerably further:
          affordability and source-of-funds checks, bans on credit-card deposits, restrictions on
          marketing to players already showing signs of harm, and national self-exclusion registers
          spanning every licensed site. A demo owes you none of that — worth remembering the next
          time a site that does take your money offers none of it either.
        </p>

        <div className="rounded-lg border border-line-soft bg-surface p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <HandCoins className="size-4 shrink-0 text-info" aria-hidden /> Limits you can set
            without any of that
          </h3>
          <ul className="mt-3 space-y-2">
            {OWN_LIMITS.map((limit) => (
              <li key={limit} className="flex gap-3">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-info/80" aria-hidden />
                <p className="text-sm leading-relaxed text-muted">{limit}</p>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* 5 */}
      <Section id="help" title="Getting help" icon={HeartHandshake} tone="brand">
        <p className="text-sm leading-relaxed text-muted">
          This page deliberately prints no phone numbers and no links. Helpline numbers differ by
          country and change over time, and a number that turns out to be wrong is worse than no
          number at all. Search for these organisations by name, or for the national gambling
          helpline in your own country — most regulators fund one and publish it prominently.
        </p>

        <ul className="divide-y divide-line-soft">
          {HELP.map((entry) => (
            <li key={entry.org} className="py-3 first:pt-0 last:pb-0">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-semibold text-ink">{entry.org}</span>
                <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-faint">
                  {entry.where}
                </span>
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{entry.detail}</p>
            </li>
          ))}
        </ul>

        <div className="rounded-lg border border-line-soft bg-surface p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <LifeBuoy className="size-4 shrink-0 text-brand" aria-hidden /> Two more real options
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Your doctor is a legitimate first stop. Gambling disorder is a recognised clinical
            condition with treatments that have evidence behind them — cognitive behavioural therapy
            in particular — and in some health systems that treatment is free. Separately, debt
            advice charities exist and are worth using early: gambling debt is a debt problem as
            well as a gambling problem, and the debt half can be dealt with on its own terms.
          </p>
        </div>
      </Section>

      <p className="text-xs leading-relaxed text-faint">
        18+, or the legal age where you live. This is a portfolio build: play money only, no
        deposits, no withdrawals, no cash value. The odds described above are real arithmetic. The
        money is not.
      </p>
    </div>
  )
}

interface SectionProps {
  id: string
  title: string
  icon: LucideIcon
  tone: Tone
  children: ReactNode
}

function Section({ id, title, icon: Icon, tone, children }: SectionProps) {
  return (
    <section aria-labelledby={id} className="panel space-y-4 p-5">
      <h2 id={id} className="flex items-center gap-2 text-base font-semibold">
        <Icon className={cn('size-5 shrink-0', TONE_TEXT[tone])} aria-hidden /> {title}
      </h2>
      {children}
    </section>
  )
}

function Stat({
  label,
  value,
  note,
  emphasis,
}: {
  label: string
  value: string
  note: string
  emphasis?: boolean
}) {
  return (
    <div className="rounded-lg border border-line-soft bg-surface p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={cn('tabular mt-0.5 text-lg font-semibold', emphasis ? 'text-gold' : 'text-ink')}>
        {value}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-faint">{note}</p>
    </div>
  )
}
