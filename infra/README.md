# Hosting AKTABYA on Azure

A free practice deployment: Free plans, no custom domain, nothing that costs more than cents. ("Production" in the portal is only Azure's name for the site's main slot.)

Two resources in one resource group, both close to free:

| Resource | What it holds | Plan | Cost |
| --- | --- | --- | --- |
| Static Web App `aktabya-site` | The site (`dist/`) | Free: global CDN, HTTPS, 2 custom domains, 250 MB, 100 GB traffic a month | $0 |
| Storage account `aktabyaaudio…` | The mp3s, container `audio` | Standard LRS, Hot | Cents a month at band-site traffic |

The audio lives in storage rather than in the site because an album of mp3s is about 100 MB and the site is capped at 250 MB.

After the setup below, every push to `main` runs [`.github/workflows/site.yml`](../.github/workflows/site.yml): tests, build, new mp3s up to storage, site out. Every pull request gets a preview site of its own.

## One-time setup

You need the Azure CLI (`az`), an account that may create role assignments in the resource group (Owner, or User Access Administrator), and admin rights on the GitHub repository.

**1. Resources**

```
az login
az account set --subscription "<your subscription>"
az group create --name rg-aktabya --location westeurope
az deployment group what-if --resource-group rg-aktabya --template-file infra/main.bicep
az deployment group create  --resource-group rg-aktabya --template-file infra/main.bicep --query properties.outputs
```

`what-if` shows what will be created without creating it. Besides the site and the storage, this makes the identity GitHub Actions logs in as (`aktabya-github`), allowed only for this repository's `main` branch and its pull requests, with Contributor on the resource group. The repository is the `githubRepo` parameter, written the way GitHub names it in its tokens, with the numeric IDs of owner and repository: default `DamirMilk@53854703/Aktabya@1499219965`. For another repository, take it from the "subject claim" line that `azure/login` prints in a failed run, and pass `--parameters githubRepo=owner@id/name@id`. Running it again is safe: it changes only what differs.

**2. GitHub**

Repository > Settings > Secrets and variables > Actions > **Variables** (not secrets): add three, from the outputs of step 1.

| Variable | Output |
| --- | --- |
| `AZURE_CLIENT_ID` | `githubClientId` |
| `AZURE_TENANT_ID` | `tenantId` |
| `AZURE_SUBSCRIPTION_ID` | `subscriptionId` |

With the GitHub CLI: `gh variable set AZURE_CLIENT_ID --body <githubClientId>`, and so on.

**3. Done**

The next push to `main` publishes the site; the next pull request gets a preview. Nothing else to copy: the workflow looks up the storage account and the site's deploy token itself.

Coming from the old Azure DevOps pipeline: delete that pipeline and its service connection `aktabya-azure` in the Azure DevOps project, so two deploys never race.

The site is at `siteUrl`.

## Custom domain

1. Static Web App > Custom domains > Add, then follow the DNS steps there.
2. Allow the domain to play the audio: `az deployment group create ... --parameters extraOrigins="['https://your-domain.com']"`.

## When something is wrong

- **Songs are silent, no error on the page.** The browser blocked the audio because the site's address is not in the storage CORS list. Add it with `extraOrigins` (see Custom domain).
- **`create` fails with a policy error about public access or shared keys.** The tenant's Azure Policy forbids anonymous blob access or account keys. Ask whoever owns the subscription, or keep the mp3s in the site instead (remove `rm -rf dist/audio` and `VITE_AUDIO_BASE` from the workflow; the 250 MB limit then applies).
- **The workflow fails at `azure/login`.** The three variables are missing or wrong, or the run is not from `main` or a pull request of this repository (the identity accepts nothing else). With `AADSTS700213 No matching federated identity record`, compare the "subject claim" in the log with the federated credentials (`az identity federated-credential list -g rg-aktabya --identity-name aktabya-github`): GitHub writes `repo:owner@ownerId/repo@repoId:...`, and the text must match exactly. Role assignments can take a few minutes to apply after step 1.
- **The workflow fails at "Find storage and deploy token" or "Upload songs" with an authorization error.** The identity has no Contributor role on `rg-aktabya`: run step 1 again with an account that may create role assignments.
- **A preview site plays no audio.** Expected: see `ai/knowledge/azure.md`.
- **Costs.** Cost Management in the portal, filtered on `rg-aktabya`. Deleting the resource group removes everything.
