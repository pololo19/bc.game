import sqlite3, hashlib
db = sqlite3.connect(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', 'prisma', 'dev.db'))
rows = db.execute("SELECT roundIndex, serverSeed, hash, crashPoint FROM CrashRound ORDER BY roundIndex LIMIT 400").fetchall()
print(f"checking {len(rows)} rounds\n")

bad_link = bad_hash = bad_cp = 0
for i, (idx, seed, h, cp) in enumerate(rows):
    # published hash must be sha256 of the seed
    if hashlib.sha256(seed.encode()).hexdigest() != h: bad_hash += 1
    # crash point must be derivable from the hash
    f = int(h[:13], 16) / 2**52
    expect = max(1, int((0.99 / (1 - f)) * 100) / 100)
    if abs(expect - cp) > 1e-9: bad_cp += 1
    # chain: sha256(seed[i]) == seed[i-1]
    if i > 0 and hashlib.sha256(seed.encode()).hexdigest() != rows[i-1][1]: bad_link += 1

print(f"  published hash == sha256(seed) : {'ALL OK' if bad_hash==0 else f'{bad_hash} BAD'}")
print(f"  crashPoint derivable from hash : {'ALL OK' if bad_cp==0 else f'{bad_cp} BAD'}")
print(f"  sha256(seed[i]) == seed[i-1]   : {'ALL OK' if bad_link==0 else f'{bad_link} BROKEN LINKS'}")
print(f"\n  first 8 crash points: {[r[3] for r in rows[:8]]}")
cps = [r[0] for r in db.execute('SELECT crashPoint FROM CrashRound').fetchall()]
import statistics
print(f"  chain length {len(cps)}, median {statistics.median(cps):.2f}x, "
      f"P(>=2x)={sum(1 for c in cps if c>=2)/len(cps)*100:.1f}% (expect 49.5%), "
      f"P(instant)={sum(1 for c in cps if c<=1.0)/len(cps)*100:.1f}%")
print(f"  RTP cashing out at 2x: {sum(2 for c in cps if c>=2)/len(cps)*100:.2f}%")
