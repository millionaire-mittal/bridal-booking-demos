"""Write the first outreach message for a lead, with their personal demo link in it.

Usage:
    python outreach.py alice-wilford          # one or more slugs
    python outreach.py                        # every lead that has an 'outreach' block

Writes outreach/<slug>.md (git-ignored, never deployed) with:
  - Instagram DM (short)
  - Email (subject + body)
  - Follow-up DM for day 3 to 4 if there's no reply

The whole message hangs on ONE researched detail about the artist (outreach.hook).
No hook, no message: a generic opener defeats the point of a personal demo.

Lead block:
    "outreach": {
      "hook": "Saw the five-bridesmaid morning you did at Colwick Hall in the snow",
      "subject": ["Colwick Hall", "the snow"],      # 2 short details only they'd recognise
      "pain": "...",        # optional: override the line about their workload
      "objection": "..."    # optional: override the 'you won't have to switch' line
    }
"""
import json
import sys
from pathlib import Path

from build import BASE_URL, ROUTE

HERE = Path(__file__).resolve().parent
OUT = HERE / "outreach"
SIGNATURE = "Yash Agarwal\nCodzo"          # change here if a campaign shouldn't mention Codzo

DEFAULT_PAIN = ("Most bridal stylists I speak to lose hours every week answering the same questions in DMs: "
                "the date, how many people, which venue, what time, how much. And enquiries go cold while "
                "you're busy on a wedding morning.")
DEFAULT_OBJECTION = ("You wouldn't need to change how you work. It sits alongside your Instagram and anything "
                     "you already use, and only handles wedding bookings.")


def sentence(t: str) -> str:
    t = t.strip()
    return t if t[-1:] in ".!?" else t + "."


def message(lead: dict) -> str:
    o = lead.get("outreach") or {}
    hook = (o.get("hook") or "").strip()
    if not hook:
        raise ValueError("add outreach.hook: one specific, real detail about their work (a venue, a recent bride, a review line)")
    subj = o.get("subject") or []
    if not (isinstance(subj, list) and len(subj) == 2 and all(isinstance(x, str) and x.strip() for x in subj)):
        raise ValueError("add outreach.subject: two short details only they'd recognise, e.g. [\"Colwick Hall\", \"the snow\"]")
    first = lead["first_name"]
    url = f"{BASE_URL}/{ROUTE}/{lead['slug']}/"
    pain = o.get("pain") or DEFAULT_PAIN
    obj = o.get("objection") or DEFAULT_OBJECTION
    hook = sentence(hook)

    dm = f"""Hi {first},

{hook}

I built you a private demo of a booking page for your weddings. A bride checks your date, adds her party, sees her price and her morning timetable, and pays the deposit to lock it in. No back-and-forth in the DMs.

It's made for you, here: {url}

Would love to know what you think.

{SIGNATURE}"""

    email = f"""Subject: {subj[0].strip()} + {subj[1].strip()} + Codzo

Hi {first},

{hook}

{pain}

So I built you a private demo of a booking page that does that part for you. A bride checks your date, adds her bridal party, sees her price and her wedding-morning timetable, signs your terms and pays the deposit. You get the booking on your phone with everything filled in, and the reminders go out on their own.

{obj}

It's here, made for you: {url}

Do you have time over the next week or two? Let me know what works and I'll send an invite.

{SIGNATURE}"""

    follow = f"""Hi {first}, just floating this back up in case it got buried in wedding season. Your demo is still live here: {url}

Try booking a pretend wedding on it. It takes about a minute, and that's exactly what your brides would see.

{SIGNATURE}"""

    return (f"# Outreach · {lead['business']}\n\nDemo: {url}\n\n"
            f"## Instagram DM\n\n```\n{dm}\n```\n\n## Email\n\n```\n{email}\n```\n\n"
            f"## Follow-up (day 3 to 4, no reply)\n\n```\n{follow}\n```\n")


def main(argv):
    leads = json.loads((HERE / "leads.json").read_text(encoding="utf-8"))
    wanted = argv[1:]
    targets = [l for l in leads if l["slug"] in wanted] if wanted else [l for l in leads if l.get("outreach")]
    if wanted and len(targets) != len(wanted):
        sys.exit(f"No lead with slug: {', '.join(set(wanted) - {l['slug'] for l in targets})}")
    if not targets:
        sys.exit("No leads with an 'outreach' block yet.")
    OUT.mkdir(exist_ok=True)
    failed = 0
    for lead in targets:
        try:
            p = OUT / f"{lead['slug']}.md"
            p.write_text(message(lead), encoding="utf-8")
            print("wrote", p.relative_to(HERE).as_posix())
        except ValueError as e:
            failed += 1
            print(f"FAILED {lead['slug']}: {e}", file=sys.stderr)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main(sys.argv)
