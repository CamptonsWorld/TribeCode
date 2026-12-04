# Flint's local model

`node scripts/fetch-flint-model.js` puts Flint's small word-embedding model here (Model2Vec potion-base-8M, MIT,
about 30 MB: https://huggingface.co/minishlab/potion-base-8M). The model files are not kept in git.

`scripts/build-sidecar.js` (the release workflow) fetches it before the app is built, and the install ships it with
the rest of `app/ui`, so Flint understands people in their own words from the first start with nothing to download.
A server running from a git checkout (TribeCode Dev) fetches it by itself on first start.
