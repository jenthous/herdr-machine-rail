# Lists the Claude "orders" ledgers on this computer (~/.claude/orders/<session>.json,
# written by the orders Claude mod) as one JSON array. Files untouched for 14 days are
# deleted with their .inbox: their session is long gone.
import glob, json, os, time
out = []
now = time.time()
for f in glob.glob(os.path.expanduser("~/.claude/orders/*.json")):
    try:
        if now - os.path.getmtime(f) > 14 * 86400:
            os.remove(f)
            inbox = f[:-5] + ".inbox"
            if os.path.exists(inbox):
                os.remove(inbox)
            continue
        d = json.load(open(f))
    except Exception:
        continue
    d["file"] = f
    out.append(d)
print(json.dumps(out, ensure_ascii=False))
