"""Third-party verifier. Knows nothing about the app — only the published scheme:
   bytes = HMAC_SHA256(serverSeed, f"{clientSeed}:{nonce}:{cursor}")
   float = b0/256 + b1/256^2 + b2/256^3 + b3/256^4
"""
import hmac, hashlib, math, json

SERVER = "f4efb74dd25368706038ff3fc5ab1a7a78720db3b52bc12c4084cfe7d2f971e6"
CLIENT = "fc8894b2ff17514c980c"
COMMITTED_HASH = "10d0c097621e4683e366f0db76a4f4092e5be9ef5ef9a7327db786e3195bcb17"

def floats(server, client, nonce, count):
    out, buf, cursor = [], b"", 0
    while len(buf) < count * 4:
        buf += hmac.new(server.encode(), f"{client}:{nonce}:{cursor}".encode(), hashlib.sha256).digest()
        cursor += 1
    for i in range(count):
        out.append(sum(buf[i*4+j] / 256 ** (j+1) for j in range(4)))
    return out

print("1. Commitment check")
computed = hashlib.sha256(SERVER.encode()).hexdigest()
print(f"   sha256(revealed serverSeed) = {computed}")
print(f"   hash shown before betting   = {COMMITTED_HASH}")
print(f"   -> {'MATCH' if computed == COMMITTED_HASH else 'MISMATCH'}\n")

print("2. Recomputing each bet from the seeds alone")
ok = True

# nonce 41 — dice, target 50, over.  Site said roll 60.56
f = floats(SERVER, CLIENT, 41, 1)[0]
roll = math.floor(f * 10001) / 100
print(f"   n=41 dice   roll {roll:>6}   site said  60.56   {'OK' if roll == 60.56 else 'FAIL'}")
ok &= roll == 60.56

# nonce 42 — limbo.  Site said result 9.80
f = floats(SERVER, CLIENT, 42, 1)[0]
res = min(1_000_000, math.floor((0.99 / (1 - f)) * 100) / 100)
print(f"   n=42 limbo  result {res:>4}   site said   9.8    {'OK' if res == 9.8 else 'FAIL'}")
ok &= res == 9.8

# nonce 43 — plinko 16 rows.  Site said path/bucket below
site_path = [0,0,1,0,0,1,1,0,0,0,1,0,1,1,1,0]
path = [0 if x < 0.5 else 1 for x in floats(SERVER, CLIENT, 43, 16)]
print(f"   n=43 plinko bucket {sum(path):>2}     site said {sum(site_path):>2}      {'OK' if path == site_path else 'FAIL'}")
print(f"        path {path}")
ok &= path == site_path

# nonce 44 — wheel, 20 segments.  Site said index 11
f = floats(SERVER, CLIENT, 44, 1)[0]
idx = min(int(f * 20), 19)
print(f"   n=44 wheel  index {idx:>3}     site said  11      {'OK' if idx == 11 else 'FAIL'}")
ok &= idx == 11

# nonce 45 — mines, 3 mines.  Site said [3, 12, 13]
draws = floats(SERVER, CLIENT, 45, 3)
pool, picked = list(range(25)), []
for i, d in enumerate(draws):
    remaining = 25 - i
    j = min(int(d * remaining), remaining - 1)
    picked.append(pool[j])
    pool[j] = pool[remaining - 1]
mines = sorted(picked)
print(f"   n=45 mines  {mines}   site said [3, 12, 13]   {'OK' if mines == [3,12,13] else 'FAIL'}")
ok &= mines == [3, 12, 13]

print(f"\n{'ALL BETS VERIFIED' if ok and computed == COMMITTED_HASH else 'VERIFICATION FAILED'}")
