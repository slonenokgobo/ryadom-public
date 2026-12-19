# Ryadom: agent instructions

## Deployment (CI/CD)

- **Source of truth:** the public GitHub repo `slonenokgobo/ryadom-public`. Its `main` branch is what runs at https://ryadom-voice-pilot.netlify.app/. The private repo `slonenokgobo/ryadom` is an archive of the earlier history. Never push to it.
- **Pipeline:** `.github/workflows/deploy.yml`. Every push and pull request runs the tests. A push or merged pull request on `main` that passes them deploys to production automatically. A pull request from a branch of this repo gets a preview deploy at `pr-<number>--ryadom-voice-pilot.netlify.app`. Pull requests from forks are tested but never deployed.
- **Branch protection:** `main` requires a pull request with one approval, and every review conversation must be resolved. The owner is an admin and can push directly.
- **Commit, then push:** after committing work the user asked to commit, push it as well. A local commit deploys nothing. Commit to the branch the user is working on. When that is `main`, pushing deploys to production. Tell the user, and confirm the run with `gh run watch` or `gh run list`.
- **Everything in this repo is public.** Never commit secrets, keys, recordings, personal data or model checkpoints. The service keys live in Modal Secrets and on the owner's Mac; `netlify/lib/site.mjs` holds only their SHA-256 verifiers.
- **Failed tests block the deploy.** Run `node --test` and `python -B -m unittest discover -s worker` before pushing.
- **Secrets:** `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` are repository secrets. Never print or commit them.

## Setup and tests

- `npm ci`, then `npm run setup` writes an empty `public/training-key.js` if there is none. The browser downloads no model: GigaAM v4 runs on Modal (`worker/`).
- `node --test`: frontend logic and the Netlify functions.
- `python -B -m unittest discover -s worker`: the Modal worker. Needs `cryptography`, `requests` and `numpy`.
- The app is Russian only. Speech recognition and training use GigaAM v4 CTC (`worker/ryadom.py`); the worker deploys separately with the Modal CLI (README, Deployment).
