# hookdeck-catalogue

Builds the verified song catalogue for the HookDeck app. Moved out of the private
`hookdeck` repo so its GitHub Actions run free (public repo).

- `Catalogue` workflow: harvest from YouTube, verify in 12 parallel jobs, two rescue
  stages, then publish to the `catalogue-draft` branch. Manual run only for now
  (Actions > Catalogue > Run workflow).
- `js/artists.js` is a copy of the app's artist list; keep it in step with the app.
- The app itself (and `app-data/songs.json`) stays in the private `hookdeck` repo.

See CATALOGUE_SYSTEM.md for the rules.
