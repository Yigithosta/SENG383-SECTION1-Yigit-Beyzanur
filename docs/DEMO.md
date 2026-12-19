# Live Demo Script – v1.0 (M1–M8)

For the final presentation and the demo video. All data is synthetic; every demo account uses the password `Demo1234!`. The script follows the three critical flows of the SRS and touches every module once. The v0.1 script (M1–M4, 16 November) is kept in the `v0.1` tag.

## Before the demo

1. Pull `main`, then follow the README from "Install Backend Dependencies" to "Start the Frontend".
2. Choose the AI mode in `backend/.env`:
   - `AI_MODE=gemini` with the team's key shows the real Gemini summary. The key stays in `backend/.env` and is never shown on screen.
   - `AI_MODE=mock` needs no key and no network. Use it if the network or the Gemini service is unreliable.
3. Reset the data right before the demo. The demo events, tasks and notes are in the week of 16 November 2026:
   ```bash
   cd backend
   npm run seed
   ```
4. Prepare two small files with synthetic content: a PDF (for example an empty "school report") and a `.txt` file.
5. Open four private browser windows and log in once in each, so you never log out during the demo:

   | Window | Account | Lands on |
   |---|---|---|
   | Parent | `parent@demo.test` | Çocuklarım |
   | Teacher | `teacher@demo.test` | Bağlı çocuklar |
   | Doctor | `doctor@demo.test` | Bağlı çocuklar (empty) |
   | Child | `child@demo.test` | Görevlerim |

6. Keep a GitHub tab on the Actions page and a Jira tab on the board.

## Script

The child pages have the tabs Genel bakış, Haftalık takvim, Görevler, Notlar, Haftalık özet, Uzmanlar, Belgeler and İstatistikler. Use "Önceki hafta" to go to the week of 16 November where needed.

| # | Window | Action | What it shows |
|---|---|---|---|
| 1 | Login page | Log in with a wrong password. | M1: the error message, no access |
| 2 | Doctor | The list is empty. Paste the child page address from the parent window. | M2: the API answers 403, the page says "Erişim izniniz yok" |
| 3 | Parent | Ege Örnek → **Uzmanlar**. Add `doctor@demo.test`. | M2 (flow 1): Aylin Doktor appears in the list |
| 4 | Doctor | Reload. Ege Örnek appears; open it. | Access follows the link |
| 5 | Teacher | Ege Örnek → **Haftalık takvim** → add "Okuma saati" on Thursday 19 November, 15:00–16:00. | M3: the event appears on Thursday |
| 6 | Parent | **Görevler** → Yeni Görev Ata: "Top yakalama", Motor, due Friday 20 November → Görev Ata. | M4 (flow 2): the task appears as "Bekliyor" |
| 7 | Child | **Görevlerim** → "Tamamladım" on "Top yakalama". Then **Haftalık takvim**. | M4: done; M3: the child sees the teacher's event, read only |
| 8 | Teacher | **Notlar** → Yeni not, date 20 November, a short observation → Notu kaydet. | M5: the note appears with the date and the teacher's name; the seeded note of 24 November shows "Düzenlendi" |
| 9 | Parent | **Belgeler** → upload the PDF → Görüntüle, then İndir. Then try the `.txt` file. | M6: the PDF is listed with name, type, uploader and date; the `.txt` file is refused |
| 10 | Child | Show the menu: only Görevlerim and Haftalık takvim. | M1, M6: the child has no access to documents or notes |
| 11 | Parent | **İstatistikler** → choose the week of 16 November. | M7 (flow 3): overall completion rate and the rate for each of the five areas; "Görev yok" for an area without tasks |
| 12 | Parent | **Haftalık özet** → week 16–22 November → Özeti oluştur → **Yararlı**. | M8 (flow 3): the "AI-generated" label, the summary for the parent, links to the source records and the helpful / incorrect feedback |
| 13 | Teacher | **Haftalık özet** → the same week → Özeti oluştur. | M8: the specialist gets a different, more professional summary of the same records |
| 14 | Parent | **Uzmanlar** → Kaldır on Aylin Doktor → confirm. | M2 (flow 1): confirmation before removing |
| 15 | Doctor | Reload. | Access is gone at once, with the same token |
| 16 | GitHub / Jira | Show the green CI run (backend, frontend, Playwright) and the board. | An end-to-end test for every module (M1–M8) in CI, work tracked in Jira |

## If something goes wrong

- **Backend not reachable:** the page says "Backend'e ulaşılamıyor". Start it with `npm run dev` in `backend` and press "Tekrar dene".
- **The summary does not come:** Gemini may be busy; the backend already tries once more. Press "Özeti oluştur" again, or restart the backend with `AI_MODE=mock`.
- **Data changed during rehearsal:** run `npm run seed` again, then log in again in every window. The seed creates the accounts anew, so old sessions end.
- **Wrong week shown:** use "Önceki hafta" / "Sonraki hafta"; the demo data is in the week of 16 November.
