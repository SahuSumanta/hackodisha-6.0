# TuneKit demo video: 2 minutes

Record the live site (your Netlify address), not localhost. Use QuickTime (File, New Screen Recording) or Cmd+Shift+5. Wake the API first: open `<render address>/api/health` a few minutes before recording. Close other tabs and notifications.

All numbers below come from a real run of the Adaption API (8 rows, scored 3.0 to 7.1). Say that it is a real run. Do not say anything about the app that you have not seen on screen.

## 0:00 to 0:15, the problem (home page)
"Most fine-tuning datasets are messy: duplicates, typos, one-word answers. Models trained on them learn the mess. TuneKit uses Adaption's Adaptive Data API to fix a dataset, and then shows you exactly what changed."
Show: the home page and the sample change on the right.

## 0:15 to 0:35, upload
"You drop in a CSV, JSON or JSONL file, pick the prompt and answer columns, and click Improve."
Show: click "Run the messy demo dataset", then the column pickers. Stop before clicking Improve.
Say: "A real run takes several minutes, so I'll show a finished one."

## 0:35 to 0:55, the waiting page (optional, 10 seconds)
Only if you have a run in progress: show the timeline and the "Live from Adaption" panel.
"While Adaption works, TuneKit shows the real status, and a clearly labelled time estimate, because the API does not report row-level progress."

## 0:55 to 1:35, the result
Click "See a finished result".
"This is a real run. The dataset's quality score went from 3.0, grade D, to 7.1, grade B, a 137 percent gain."
Scroll to the rows. "Every change is a redline. Red struck-through text is removed, green underlined text is added." Point at a thin answer replaced by a full one, and a removed duplicate.
"Eight rows went in and seven came back: Adaption removed a duplicate."

## 1:35 to 1:50, download and trust
Click "Download improved dataset".
"The improved file downloads as JSONL, ready for fine-tuning. The Adaption key lives only on the server, never in the browser. Uploads are validated and rate-limited."

## 1:50 to 2:00, close
"TuneKit: make your training data worth training on. Built for HackOdisha 6.0 on the Adaption Adaptive Data API."
