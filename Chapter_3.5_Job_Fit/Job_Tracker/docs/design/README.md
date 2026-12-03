# Design walkthrough

Start with **[Job_Tracker_Walkthrough.pdf](Job_Tracker_Walkthrough.pdf)**. It works like a Figma prototype:

- Numbered pins mark each part of a screen, and the notes beside the screen explain them.
- Blue outlined areas are clickable and jump to the screen that button opens (for example, **Report** opens the Report page).
- Every page links to the previous screen, the next screen and the index.

| Screen | File |
|---|---|
| 1. Board, light mode | [01_Board_Light.png](01_Board_Light.png) |
| 2. Board, dark mode, dragging a card | [02_Board_Dark.png](02_Board_Dark.png) |
| 3. Add / Edit Job form | [03_Add_Job.png](03_Add_Job.png) |
| 4. Follow-up pop-up | [04_Follow_Up.png](04_Follow_Up.png) |
| 5. Google Drive & Resumes | [05_Drive_Resumes.png](05_Drive_Resumes.png) |
| 6. Report | [06_Report.png](06_Report.png) |
| 7. Requirements & acceptance checklist | [07_Requirements.png](07_Requirements.png) |

The screenshots use fictional demo companies.

## Rebuild after UI changes

With the app running (`npm run dev`), run this from the `Job_Tracker` folder:

```bash
PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node docs/design/source/build-walkthrough.cjs
```

The script opens a separate browser with its own empty storage, imports the demo data, takes every screenshot and builds the PDF. Your own jobs are never touched.
