# Landing page deployment log

Target: Render Static Site for the informational landing page in `landing-page/` only.

## Steps

1. **Source ready** — Adam confirmed that the repository changes are committed and pushed to the branch intended for deployment.
2. **Branch review** — `main` is 3 commits behind its own remote tracking branch and differs from `developing`; `developing` is 106 commits ahead. A read-only merge preview shows conflicts in shared application files after authentication work was merged and reverted on `main`. No branches were changed.
3. **Release approach proposed** — Since this deployment is only the informational landing page, prepare a focused change containing `landing-page/` on a branch based on `main`, then merge that change into `main`. This avoids including unrelated application/backend work. Pending Adam's choice and manual execution.
4. **Local branch preparation** — Adam fetched from `origin` and switched to local `main`. Git reports local `main` is 14 commits behind `origin/main` and can be fast-forwarded. Updating is pending.
5. **Main synchronized** — Adam ran `git pull --ff-only origin main`; local `main` fast-forwarded from `6ef009b` to `e8555e7`.
6. **Release branch created** — Adam confirmed creation of `release/landing-page` from the synchronized `main` branch.
7. **Landing page copied** — The tracked `landing-page/` contents from `origin/developing` are present on the release branch. `git status --short` reports `?? landing-page/`, which is expected because the directory is new relative to `main`. Review and staging are pending.

## Render settings

Pending. Record the selected repository, branch, service settings, deployment URL, and verification results here as each step is completed.
