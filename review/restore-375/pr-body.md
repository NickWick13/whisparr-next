#### Database Migration

NO

#### Description

At phone widths the restart notice squeezes the Cancel and Restore buttons until their labels are clipped. At 768 CSS pixels and below, the notice now gets its own row and the buttons stay right-aligned beneath it.

#### Screenshot(s) (if UI related)

The v5 Restore Backup dialog at 375 × 812 CSS pixels in Chromium, with Safe for Work mode enabled on both empty instances.

| Before | After |
| --- | --- |
| ![Cancel and Restore clipped beside the restart notice](https://raw.githubusercontent.com/NickWick13/whisparr-next/0535e52ae18203a82cd3760ebd92c9d42ac23121/review/restore-375/before-375.png) | ![Cancel and Restore fully visible below the restart notice](https://raw.githubusercontent.com/NickWick13/whisparr-next/0535e52ae18203a82cd3760ebd92c9d42ac23121/review/restore-375/after-375.png) |

#### Todos

- [x] Tests — Opened the live dialog before and after the fix. At 375 px the Cancel and Restore text extended about 8 px and 11 px past the button edges, respectively. Both labels fit after the fix. The responsive CSS check also covered eight widths from 320 to 1280 px. [Browser test run](https://github.com/NickWick13/whisparr-next/actions/runs/48759870977)
- [x] Translation Keys (./src/NzbDrone.Core/Localization/Core/en.json) — The dialog reuses the existing strings.

#### Issues Fixed or Closed by this PR

Originally reported in Whisparr/Whisparr-Eros#1051. Port of Whisparr/Whisparr-Eros#1052. No separate v5 issue is linked.
