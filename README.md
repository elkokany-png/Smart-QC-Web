# Smart QC — the merged app

One app, one file. `index.html` is the whole application:

- the wide web shell (navy sidebar, tiles, zoom, side assistant) on a computer
- the phone layout (bottom bar, full screen) on a phone or in the installed app
- accounts and permissions: the App Manager enters emails with a title, chooses what each
  person sees (all sections or a custom set) and which departments they cover; its owner
  creates the account with the same email and enters with the title ready
- custom sections: the App Manager can add a section with its own fields, defect names and
  its own analysis, and reorder the bottom menu
- inspections, records, NCR, returns, complaints, internal audit, analysis and reports
- Arabic and English, light and dark
- data stays on the device: localStorage keys `smartqc-data-v1`, `smartqc-users-v1`,
  `smartqc-session-v1`, `smartqc-freellmapi`, `smartqc-theme-v1`

Files: `manifest.json`, `sw.js` and the icons are the installable PWA (network-first page,
cache `smartqc-v11`).

Live: https://elkokany-png.github.io/Smart-QC-Web/
