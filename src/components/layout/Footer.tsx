import Link from 'next/link'

const NETWORKS = [
  { icon: '/img/icon/eth-icon.png', network: 'Ethereum', token: 'ETH' },
  { icon: '/img/icon/binance-icon.png', network: 'BSC', token: 'BNB' },
  { icon: '/img/icon/polygon-icon.png', network: 'Polygon', token: 'POL' },
  { icon: '/img/icon/LTC.png', badge: '/img/fiats/BNB.png', network: 'BSC', token: 'LTC' },
  { icon: '/img/icon/WBTC.png', badge: '/img/fiats/BNB.png', network: 'BSC', token: 'WBTC' },
  { icon: '/img/icon/USDT-logo.svg', badge: '/img/fiats/black_eth.png', network: 'Ethereum', token: 'USDT' },
  { icon: '/img/icon/USDC.png', badge: '/img/fiats/BNB.png', network: 'BSC', token: 'USDC' },
  { icon: '/img/icon/DOGE.png', badge: '/img/fiats/BNB.png', network: 'BSC', token: 'DOGE' },
  { icon: '/img/icon/SHIB.png', badge: '/img/fiats/BNB.png', network: 'BSC', token: 'SHIB' },
  { icon: '/img/icon/XRP.png', badge: '/img/fiats/BNB.png', network: 'BSC', token: 'XRP' },
  { icon: '/img/icon/DAI.png', badge: '/img/fiats/BNB.png', network: 'BSC', token: 'DAI' },
  { icon: '/img/icon/SLC.png', badge: '/img/fiats/BNB.png', network: 'BSC', token: 'SLC' },
]

const link = 'text-sm text-[#98A7B5] hover:text-white'

export function Footer() {
  return (
    <footer className="px-4 pb-24 pt-10 sm:pb-10">
      <div className="mx-auto max-w-[1430px]">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-3 xl:grid-cols-5">
          <Column title="Casino" bar="#0DFDE4">
            <Link className={link} href="/casino">Casino Home</Link>
            <Link className={link} href="/casino">Slots</Link>
            <Link className={link} href="/sports">Racing</Link>
            <Link className={link} href="/casino">Live Casino</Link>
            <Link className={link} href="/casino">New Releases</Link>
            <Link className={link} href="/">Recommended</Link>
            <Link className={link} href="/casino">Table Game</Link>
            <Link className={link} href="/game/crash">Crash</Link>
          </Column>
          <Column title="Promo" bar="#F39717">
            <Link className={link} href="/vip">VIP Club</Link>
            <Link className={link} href="/leaderboard">Promotions</Link>
            <Link className={link} href="/lottery">Lottery</Link>
            <Link className={link} href="/wallet">Refer a friend</Link>
          </Column>
          <Column title="Support/Legal" bar="#FD6E0B">
            <Link className={link} href="/responsible">Gamble Aware</Link>
            <Link className={link} href="/fairness">Fairness</Link>
            <Link className={link} href="/responsible">Privacy Policy</Link>
            <Link className={link} href="/responsible">Terms Of Service</Link>
            <Link className={link} href="/responsible">Self-exclusion</Link>
            <Link className={link} href="/responsible">AML</Link>
          </Column>
          <Column title="About us" bar="#20D4EB">
            <a className={link} href="mailto:business@bonenza.com">Business Contacts</a>
            <a className={link} href="mailto:help@bonenza.com">Verify Representative</a>
          </Column>
          <Column title="Join Our Community" bar="#ffffff">
            <Social href="https://discord.gg/REMNdmvh9N" src="/img/social/Discord.png" label="Discord" />
            <Social href="https://x.com/Bonenzacom?s=09" src="/img/social/X.png" label="X / Twitter" />
            <Social href="https://t.me/Bonenzacom" src="/img/social/Telegram_Official.png" label="Telegram Official" />
            <Social href="https://t.me/Bonenzachannel" src="/img/social/Telegram_Announcement.png" label="Telegram Announcement" />
          </Column>
        </div>

        <div className="mt-8 border-t border-[#3B3C41] pt-8 text-center">
          <p className="text-sm font-semibold text-white sm:text-lg">Accepted Networks</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-4 sm:gap-5">
            {NETWORKS.map((item) => (
              <Link key={item.token + item.network} href="/wallet" title={`${item.token} · ${item.network}`} className="relative">
                <img src={item.icon} alt={item.token} className="size-12 object-contain" />
                {item.badge && (
                  <img src={item.badge} alt="" className="absolute bottom-0 right-0 size-5 rounded-full border-2 border-white bg-white object-contain" />
                )}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-10 border-t border-[#3B3C41] py-12 lg:grid-cols-3">
          <div className="flex flex-col gap-5 lg:col-span-2">
            <img src="/img/logo-light.png" alt="" className="h-11 w-[220px] object-contain object-left" />
            <p className="text-sm text-[#98A7B5]">
              BONENZA is a multi-game platform that offers players top-tier i-gaming and web3-game experiences. Through blockchain technology, BONENZA strives to provide consistently transparent and engaging games, aspiring to become the go-to destination for players.
            </p>
            <p className="text-sm text-[#98A7B5]">
              Business <a className="text-[#00BAE6]" href="mailto:business@bonenza.com">business@bonenza.com</a>
            </p>
            <p className="text-sm text-[#98A7B5]">
              Help <a className="text-[#00BAE6]" href="mailto:help@bonenza.com">help@bonenza.com</a>
            </p>
          </div>
          <div className="flex flex-col items-center justify-center gap-6 text-center">
            <p className="text-base font-semibold text-white md:text-lg">Sponsorship and gaming responsibilities</p>
            <div className="flex items-center justify-center gap-8">
              <a href="https://sigmaawards.org/" target="_blank" rel="noreferrer">
                <img src="/img/sigma-logo.png" alt="SiGMA" className="h-16 w-auto object-contain" />
              </a>
              <a href="https://www.responsiblegambling.org/" target="_blank" rel="noreferrer">
                <img src="/img/responsible-gambling-logo.png" alt="Responsible gambling" className="h-[60px] w-[120px] object-contain" />
              </a>
            </div>
          </div>
        </div>

        <div className="pb-4 text-center text-sm font-light text-[#98A7B5]">
          <p>Crypto trading is not gambling by definition, therefore it is not covered by our gaming license</p>
          <p>Copyright ©2024 BONENZA CORPORATION. ALL RIGHTS RESERVED</p>
        </div>
      </div>
    </footer>
  )
}

function Column({ title, bar, children }: { title: string; bar: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-center">
      <div className="flex w-[170px] flex-col items-start gap-4">
        <div className="flex items-center gap-2.5">
          <span className="h-3 w-0.5" style={{ background: bar }} />
          <h2 className="text-sm font-semibold text-white">{title}</h2>
        </div>
        <div className="flex flex-col items-start gap-4">{children}</div>
      </div>
    </div>
  )
}

function Social({ href, src, label }: { href: string; src: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-sm text-[#98A7B5] hover:text-white">
      <img src={src} alt="" className="size-8 object-contain" />
      {label}
    </a>
  )
}
