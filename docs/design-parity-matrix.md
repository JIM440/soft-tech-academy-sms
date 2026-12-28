# SoftTech Academy UI parity notes

The supplied HTML/CSS is treated as the visual source. Its prototype behaviors and old business rules are not used as production logic.

| Screen | Reference | Implemented | Verification |
| --- | --- | --- | --- |
| Marketing homepage | `reference/screenshots/homepage-earlier.png` and Section 4.5C | SoftTech identity, forest-green palette, original hero image, offer/demo actions, responsive feature and sample-institution sections | Browser review at 1280 × 720, English, 100% zoom; HTTP 200 |
| Institution entry and finder | `reference/finder-open.html` and `demo-styles.css` | Equal desktop columns, campus image, selected language control, finder dialog, region/town filters, fictional school crests, server pagination, mobile bottom sheet | Browser review at 1280 × 720 and 390 × 844, English, 100% zoom; pagination and region filter exercised |
| Selected institution sign-in | `reference/sign-in-selected.html` and Section 4.5A | Resolved school identity card, locale selector, credentials, demo action, responsive stacked layout | Browser review at 1280 × 720 and 390 × 844; demo login returned to workspace |
| School overview | `reference/screenshots/preview-overview-en.jpg` and Section 4.5D | White school sidebar, crest and tenant identity, green welcome panel, compact KPI cards, academic activity and quick task surfaces; absent records display as zero or unavailable | Visual shell reviewed at 1280 × 720, 390 × 844, and 320 × 800. The actual student, marks, results, and report workflows are still not implemented; unbuilt navigation stays disabled. |

Responsive CSS includes the 760px sign-in/finder breakpoint and reduced-motion handling. A separate 320px and zoom/text-scaling pass remains to be done.
