# Azure

Setup steps for people are in `infra/README.md`. This file is the facts.

## Resources (`infra/main.bicep`, resource group `rg-aktabya`, westeurope)

| Resource | Name | Notes |
| --- | --- | --- |
| Static Web App, Free | `aktabya-site` | Serves `dist/`. 250 MB per app, 100 GB traffic a month per subscription, 2 custom domains, 3 preview environments (one per open pull request). Not linked to a repo; deployed with its deploy token. `public/staticwebapp.config.json` sets caching and MIME types. |
| User-assigned managed identity | `aktabya-github` | What GitHub Actions logs in as. Federated credentials for `repo:<githubRepo>:ref:refs/heads/main` and `repo:<githubRepo>:pull_request` (OIDC, no secret), where `githubRepo` is `DamirMilk@53854703/Aktabya@1499219965`: GitHub puts the owner's and the repository's numeric IDs in its token subjects, and Azure compares them as exact text, Contributor on `rg-aktabya`. Free. |
| Storage account, Standard LRS, Hot | `aktabyaaudio` + hash (output `storageAccount`) | Container `audio`, anonymous read on blobs. CORS allows the site's default hostname, localhost 5173/4173, and `extraOrigins`. |

Chosen as cheapest and fastest for a static site with heavy audio: about $0-1 a month, CDN for the site. App Service B1 was considered (about $13 a month, one region, no CDN) and rejected.

**A free practice deployment.** It runs in Damir's subscription ("Damir", Levi9 tenant), a $50 a month credit for practising cloud skills, next to `rg-edumap`, and is meant to stay small and free like that one: Free plans, no custom domain, no paid upgrades. "Production" in the portal is only the name Static Web Apps gives a site's main slot, beside the preview slots of pull requests; it is not a tier. A real public band site would be a separate decision, with its own subscription.

## Workflow (`.github/workflows/site.yml`, GitHub Actions)

Moved from Azure DevOps on 2026-12-17: the code lives on GitHub, and Static Web Apps' own action gives every pull request a preview site.

- **Push to `main`:** `npm ci`, `npm run music` (makes the envelope of any song whose mp3, drums file or analysis changed, in headless Chrome; not committed back; a song that fails is a `::warning::`, never a failed deploy), `npm test`; `azure/login` with the identity; the storage account name and the Static Web App deploy token looked up with `az`; `npm run build` with `VITE_AUDIO_BASE=https://<storage>.blob.core.windows.net`, `dist/audio` removed; `az storage blob sync public/audio` into `audio` (only new or changed files, `--delete-destination false`); `Azure/static-web-apps-deploy` uploads `dist` (`skip_app_build`).
- **Pull request** (opened, updated): the same without the audio upload, published as a preview environment; the action comments its address on the pull request. Closing the pull request removes it. Pull requests from forks are only tested: they get no Azure login.
- Repository variables (not secrets, they are identifiers): `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, from the outputs of `infra/main.bicep`. Nothing secret is stored: the deploy token and the storage key are read at run time.
- Songs upload before the site deploys, so a song page never points at missing audio. Removing a song from the repo does not delete its blob. Delete it in the portal if it must go.
- **Preview sites play no audio** of their own: they use the main storage, whose CORS list only has the main site's address (see Audio URLs), and a pull request's new mp3s are not uploaded. Texts, worlds and the camera are all there.

## Audio URLs

`audioUrl(path)` in `src/engine/releases.ts` puts `VITE_AUDIO_BASE` in front of the song's `audio` path. Locally the variable is empty and Vite serves `public/audio`. Blob path = song path minus the leading `/audio/`, in container `audio`.

- **Seeking needs `Accept-Ranges`.** The blob service's `defaultServiceVersion` is set (`2021-08-06` in `infra/main.bicep`). With the account default (2009-09-19) the storage answered byte ranges (206) but sent no `Accept-Ranges: bytes`, and Chrome then could not seek an mp3: a timeline seek played the song from its start on the live site while working locally. Check: `curl -sI -H "Range: bytes=0-1" https://<storage>.blob.core.windows.net/audio/<path>.mp3` must show `Accept-Ranges: bytes` and `x-ms-version: 2021-08-06`. Applied on 2026-12-18 on its own, not by redeploying the template: `az resource update --ids <blobServices/default id> --api-version 2023-05-01 --set properties.defaultServiceVersion=2021-08-06` (it reads the resource, changes that one property, writes it back; CORS untouched). Took effect after about 10 seconds.
- **Before redeploying `main.bicep`, read the `what-if`.** On 2026-12-18 it listed, besides noise (references it cannot resolve shown as changes, Azure's own defaults shown as deleted), the Static Web App's `provider: GitHub`, `repositoryUrl`, `branch` and `deploymentAuthPolicy` as deleted: the deploy action recorded them after the template ran, and nobody knows what clearing them would do to the pipeline. For a single setting, change that resource on its own as above and keep the template in step.
