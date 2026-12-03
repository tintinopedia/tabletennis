# Working on this repo

## Deployment (fully automatic, single branch)
- There is one branch: `main`. Commit and push changes straight to `main`. Do not create feature branches or pull requests.
- Before pushing, run `npx tsc --noEmit -p .` and `npx next build`; push only if both pass.
- Pushing to `main` deploys everything:
  - **Website**: Vercel builds and deploys `main` to www.tintinopedia.com (about 1 to 2 minutes).
  - **Firestore rules**: the GitHub Action `.github/workflows/firestore-rules.yml` publishes `firestore.rules` to Firebase project `tintinopedia` when that file changes.
- When a change adds a new Firestore collection, add its rule to `firestore.rules` in the same commit, so the rules are live before or with the code.
- To undo a bad release: Vercel > Deployments > Instant Rollback, or revert the commit on `main`.

## One-time setup for the rules Action (keyless)
Service-account keys are blocked by the organisation policy, so the Action uses Workload Identity Federation:
- Service account `github-rules-deploy@tintinopedia.iam.gserviceaccount.com` with roles **Firebase Rules Admin** and **Service Usage Consumer**.
- Workload identity pool `github`, OIDC provider `tabletennis`, trusting only repo `tintinopedia/tabletennis` on `refs/heads/main`; the pool may impersonate the service account (`roles/iam.workloadIdentityUser`).
- Repository variable `GCP_WIF_PROVIDER` (GitHub > Settings > Secrets and variables > Actions > Variables) = `projects/<project number>/locations/global/workloadIdentityPools/github/providers/tabletennis`.
