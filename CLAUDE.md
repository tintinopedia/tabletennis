# Working on this repo

## Deployment (fully automatic, single branch)
- There is one branch: `main`. Commit and push changes straight to `main`. Do not create feature branches or pull requests.
- Before pushing, run `npx tsc --noEmit -p .` and `npx next build`; push only if both pass.
- Pushing to `main` deploys everything:
  - **Website**: Vercel builds and deploys `main` to www.tintinopedia.com (about 1 to 2 minutes).
  - **Firestore rules**: the GitHub Action `.github/workflows/firestore-rules.yml` publishes `firestore.rules` to Firebase project `tintinopedia` when that file changes.
- When a change adds a new Firestore collection, add its rule to `firestore.rules` in the same commit, so the rules are live before or with the code.
- To undo a bad release: Vercel > Deployments > Instant Rollback, or revert the commit on `main`.

## One-time setup for the rules Action
Secret `FIREBASE_SERVICE_ACCOUNT` (GitHub > Settings > Secrets and variables > Actions) holds the JSON key of a Google Cloud service account in project `tintinopedia` with the roles **Firebase Rules Admin** and **Service Usage Consumer**.
