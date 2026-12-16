# Hosting AKTABYA on Azure

Two resources in one resource group, both close to free:

| Resource | What it holds | Plan | Cost |
| --- | --- | --- | --- |
| Static Web App `aktabya-site` | The site (`dist/`) | Free: global CDN, HTTPS, 2 custom domains, 250 MB, 100 GB traffic a month | $0 |
| Storage account `aktabyaaudio…` | The mp3s, container `audio` | Standard LRS, Hot | Cents a month at band-site traffic |

The audio lives in storage rather than in the site because an album of mp3s is about 100 MB and the site is capped at 250 MB.

After the setup below, every push to `main` runs [`azure-pipelines.yml`](../azure-pipelines.yml): tests, build, new mp3s up to storage, site out.

## One-time setup

You need the Azure CLI (`az`) and an Azure DevOps project.

**1. Resources**

```
az login
az account set --subscription "<your subscription>"
az group create --name rg-aktabya --location westeurope
az deployment group what-if --resource-group rg-aktabya --template-file infra/main.bicep
az deployment group create  --resource-group rg-aktabya --template-file infra/main.bicep --query properties.outputs
```

`what-if` shows what will be created without creating it. Keep the outputs of `create`: `storageAccount` and `siteUrl`.

**2. Repository**

Create a Git repo in the Azure DevOps project and push this folder to its `main` branch.

**3. Service connection**

Project settings > Service connections > New service connection > Azure Resource Manager > Workload identity federation (automatic). Pick the subscription and the resource group `rg-aktabya`, and name it `aktabya-azure`. It gets Contributor on that resource group, which is enough to read the site's deploy token and the storage key. No secret is stored anywhere.

**4. Pipeline variables**

In `azure-pipelines.yml`, set `storageAccount` to the output from step 1. Change the other variables only if you used other names. Commit and push.

**5. Pipeline**

Pipelines > New pipeline > Azure Repos Git > this repo > Existing Azure Pipelines YAML file > `/azure-pipelines.yml` > Run. The first run asks you to permit the service connection once.

The site is at `siteUrl`.

## Custom domain

1. Static Web App > Custom domains > Add, then follow the DNS steps there.
2. Allow the domain to play the audio: `az deployment group create ... --parameters extraOrigins="['https://your-domain.com']"`.

## When something is wrong

- **Songs are silent, no error on the page.** The browser blocked the audio because the site's address is not in the storage CORS list. Add it with `extraOrigins` (see Custom domain).
- **`create` fails with a policy error about public access or shared keys.** The tenant's Azure Policy forbids anonymous blob access or account keys. Ask whoever owns the subscription, or keep the mp3s in the site instead (remove `rm -rf dist/audio` and `VITE_AUDIO_BASE` from the pipeline; the 250 MB limit then applies).
- **Pipeline fails at "Upload songs" with an authorization error.** The service connection is not scoped to `rg-aktabya`, or has no Contributor role there.
- **Costs.** Cost Management in the portal, filtered on `rg-aktabya`. Deleting the resource group removes everything.
