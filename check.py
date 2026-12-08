"""Screenshot built demos at desktop and phone width, and run quick sanity checks.

Usage:
    python check.py                       # every built demo
    python check.py alice-wilford         # one or more slugs

Writes shots/<slug>-desktop.png (1400px) and shots/<slug>-mobile.png (390px),
and reports: console errors, horizontal overflow on mobile, whether a full booking
goes through (date -> party -> quote -> terms -> test deposit -> confirmation ->
shows up in the artist view), whether prices are still samples, whether the
outreach message exists, and any [placeholder] text or placeholder reviews.
A demo with placeholders is marked NOT READY TO SEND.

Needs Playwright:  pip install playwright && python -m playwright install chromium
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
SHOTS = HERE / "shots"

SCROLL_THROUGH = """async () => {
  const step = Math.round(innerHeight * 0.5);
  for (let y = 0; y < document.body.scrollHeight; y += step) {
    scrollTo(0, y); await new Promise(r => setTimeout(r, 90));
  }
  document.querySelectorAll('[data-reveal],[data-blur],[data-fade],svg.bot,#bow').forEach(e => e.classList.add('in'));
  const imgs = [...document.images];
  imgs.forEach(i => { i.loading = 'eager'; });
  await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 4000); })));
  scrollTo(0, 0); await new Promise(r => setTimeout(r, 400));
}"""

PLACEHOLDERS = """() => {
  const txt = document.body.innerText;
  const brackets = [...new Set((txt.match(/\\[[^\\]\\n]{1,60}\\]/g) || []))];
  const marked = [...document.querySelectorAll('.ph')].map(e => e.textContent);
  const reviews = ((window.SITE && window.SITE.testimonials && window.SITE.testimonials.items) || []).filter(i => i.placeholder).length;
  return {brackets, marked, reviews};
}"""


def book_once(page) -> str:
    """Click through one full booking the way a bride would."""
    page.click("#calGrid button.free")
    page.click('[data-s="0"] [data-go="1"]')
    page.locator("[data-inc]").first.click()
    page.click('[data-s="1"] [data-go="2"]')
    page.click('[data-s="2"] [data-go="3"]')
    page.fill("#p-name", "Asha Rao")
    page.fill("#p-email", "asha@example.com")
    page.locator(".agree").click()
    page.click("#payBtn")
    page.click("#psPay")
    page.wait_for_selector('.pl-step[data-s="4"].on', timeout=5000)
    if not page.locator("#sRows tr.new").count():
        raise RuntimeError("booking did not appear in the artist view")
    q = page.evaluate("PLANNER.quote()")
    return page.inner_text("#doneH") + f" (total {q['total']}, deposit {q['deposit']}; shows in artist view)"


def check(slug: str, browser) -> bool:
    page_path = HERE / "demos" / slug / "index.html"
    if not page_path.is_file():
        print(f"{slug}: not built yet (run python build.py {slug})")
        return False
    ok, ready = True, True
    SHOTS.mkdir(exist_ok=True)
    for label, width, height, mobile in (("desktop", 1400, 900, False), ("mobile", 390, 844, True)):
        ctx = browser.new_context(viewport={"width": width, "height": height},
                                  device_scale_factor=1 if not mobile else 2,
                                  is_mobile=mobile, has_touch=mobile)
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(page_path.as_uri(), wait_until="load")
        page.evaluate(SCROLL_THROUGH)
        page.wait_for_timeout(600)
        overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        out = SHOTS / f"{slug}-{label}.png"
        page.screenshot(path=str(out), full_page=True)
        # Font requests fail when offline; they are not page errors.
        errors = [e for e in errors if "fonts.g" not in e and "ERR_INTERNET_DISCONNECTED" not in e
                  and "Failed to load resource" not in e]
        print(f"{slug} {label}: {out.relative_to(HERE).as_posix()}")
        if errors:
            ok = False
            print("  console errors:", *errors, sep="\n    ")
        if overflow > 0:
            ok = False
            print(f"  page is {overflow}px wider than the screen (horizontal scroll)")
        if not mobile:
            try:
                res = book_once(page)
                print("  booking:", res)
            except Exception as e:   # noqa: BLE001
                ok = False
                print("  booking flow failed:", str(e).splitlines()[0])
            ph = page.evaluate(PLACEHOLDERS)
            if ph["brackets"] or ph["marked"] or ph["reviews"]:
                ready = False
                if ph["marked"]:
                    print("  placeholders on the page:", ", ".join(ph["marked"]))
                if ph["brackets"]:
                    print("  [bracketed] text still in the copy:", ", ".join(ph["brackets"][:12]),
                          "…" if len(ph["brackets"]) > 12 else "")
                if ph["reviews"]:
                    print(f"  {ph['reviews']} placeholder review(s): replace with real reviews")
        ctx.close()
    import json as _json
    lead = next((l for l in _json.loads((HERE / "leads.json").read_text(encoding="utf-8")) if l["slug"] == slug), {})
    if not (lead.get("booking_system") or {}).get("prices_confirmed"):
        print("  note: sample prices shown (labelled as samples). Add their real prices + \"prices_confirmed\": true if public.")
    if not (HERE / "outreach" / f"{slug}.md").is_file():
        print(f"  note: no outreach message yet. Add 'outreach' to the lead and run: python outreach.py {slug}")
    print(f"  => {'OK' if ok else 'PROBLEMS FOUND'}{'' if ready else ', NOT READY TO SEND (placeholders left)'}")
    return ok


def main(argv):
    slugs = argv[1:] or sorted(p.parent.name for p in (HERE / "demos").glob("*/index.html"))
    if not slugs:
        sys.exit("Nothing built yet. Run python build.py first.")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        results = [check(s, browser) for s in slugs]
        browser.close()
    if not all(results):
        sys.exit(1)


if __name__ == "__main__":
    main(sys.argv)
