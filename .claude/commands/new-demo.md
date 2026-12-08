---
description: Turn everything known about a bridal stylist into a finished private booking-system demo plus its first outreach message
argument-hint: <client name or slug>, then paste their content, links, reviews and photos
---

Build a new bridal demo for: $ARGUMENTS

Follow CLAUDE.md. In order:

1. **Collect.** Read everything the user pasted or attached: website text, Instagram bio, Google/Bridebook reviews, phone, email, area, services, prices, screenshots, photos, screen recordings. If they gave a screen recording, run `python tools/frames.py <file>`, open the contact sheet, and crop each photo you need into `demos/<slug>/img/`, removing any cursor.
2. **Plan the story.** Pick `language` (their heritage, or `english`), `fonts`, `motif` and an `accent` taken from their own branding. Map their real services onto 3 to 6 journey steps, and pair each step with a real review line.
3. **Write the lead.** Add one entry to `leads.json`, copying the shape of `alice-wilford`. Reviews go in word for word. Anything you don't have becomes a `[bracketed]` placeholder or a review with `"placeholder": true`. Never invent a quote, a number, a price or a credential.
4. **Photos.** Save them under the exact names `build.py` expects (README → Photos). Prefer their own photos. If one is missing, reuse their best other photo, never a stranger's.
4b. **Booking system.** Add `booking_system`: choose `preset`, and if their real prices or terms are public, add them word for word with `"prices_confirmed": true`. Otherwise leave the samples (they are labelled on the page).
4c. **Outreach.** Add `outreach.hook` (one real, specific detail from their reviews or posts) and `outreach.subject` (two short details). If nothing specific is available, stop and ask the user.
5. **Build and check:** `python build.py <slug>`, then `python check.py <slug>`. Fix anything it reports and rebuild.
5b. **Write the message:** `python outreach.py <slug>`.
6. **Look.** Open `shots/<slug>-desktop.png` and `shots/<slug>-mobile.png` and check the crops, text fit and overall feel.
7. **Publish.** Commit and push automatically, with no need to ask:
   ```
   git pull --rebase
   git add leads.json demos/<slug>
   git commit -m "Add demo: <slug>"
   git push
   ```
   Stage only `leads.json` and `demos/<slug>`. Never force-push. If the push is rejected, pull with rebase and push once more. If it still fails, stop and report the error. Vercel deploys automatically within about a minute.
8. **Report back** in a short list: the live URL `https://bridal-booking-demos.vercel.app/bridal/<slug>/` (or the project's real domain from `BASE_URL` in build.py), whether it's READY TO SEND or which placeholders are left, whether prices are samples, the Instagram DM from `outreach/<slug>.md` ready to paste, and anything you weren't sure about.
