# Azure

Setup steps for people are in `infra/README.md`. This file is the facts.

## Resources (`infra/main.bicep`, resource group `rg-aktabya`, westeurope)

| Resource | Name | Notes |
| --- | --- | --- |
| Static Web App, Free | `aktabya-site` | Serves `dist/`. 250 MB per app, 100 GB traffic a month per subscription, 2 custom domains. Not linked to a repo; deployed with its deploy token. `public/staticwebapp.config.json` sets caching and MIME types. |
| Storage account, Standard LRS, Hot | `aktabyaaudio` + hash (output `storageAccount`) | Container `audio`, anonymous read on blobs. CORS allows the site's default hostname, localhost 5173/4173, and `extraOrigins`. |

Chosen as cheapest and fastest for a static site with heavy audio: about $0-1 a month, CDN for the site. App Service B1 was considered (about $13 a month, one region, no CDN) and rejected.

Subscription: a $50 a month credit on Damir's work account, meant for practising cloud skills. That kind of credit is usually Visual Studio dev/test, which does not cover production. Check its terms before the public band site runs on it.

## Pipeline (`azure-pipelines.yml`, Azure DevOps)

Push to `main`: Node 22, `npm ci`, `npm test`, `npm run build` with `VITE_AUDIO_BASE=https://<storage>.blob.core.windows.net`, remove `dist/audio`, then in `AzureCLI@2`: `az storage blob sync public/audio` into `audio` (only new or changed files, `--delete-destination false`) and read the Static Web App deploy token into a secret variable, then `AzureStaticWebApp@0` uploads `dist` with `skip_app_build: true`.

- Service connection `aktabya-azure`: Azure Resource Manager, workload identity federation, Contributor on `rg-aktabya`. No stored secrets: the deploy token and the storage key are read at run time.
- Songs upload before the site deploys, so a song page never points at missing audio.
- Removing a song from the repo does not delete its blob. Delete it in the portal if it must go.

## Audio URLs

`audioUrl(path)` in `src/engine/releases.ts` puts `VITE_AUDIO_BASE` in front of the song's `audio` path. Locally the variable is empty and Vite serves `public/audio`. Blob path = song path minus the leading `/audio/`, in container `audio`.
