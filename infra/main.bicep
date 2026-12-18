// AKTABYA in Azure: the site on Static Web Apps (Free), the songs in a Blob Storage container.
// Deploy into an empty resource group, see infra/README.md:
//   az deployment group create -g rg-aktabya -f infra/main.bicep

@description('Short name used in every resource name.')
param name string = 'aktabya'

@description('Region for both resources. Static Web Apps is only offered in a few regions; westeurope is one.')
param location string = 'westeurope'

@description('Extra sites allowed to play the audio, such as a custom domain: [\'https://aktabya.com\'].')
param extraOrigins array = []

@description('The GitHub repository whose workflow (.github/workflows/site.yml) deploys the site, as GitHub names it in its tokens: owner@ownerId/repo@repoId. The IDs are in the "subject claim" that azure/login prints, or from the GitHub API (owner.id, id of the repository).')
param githubRepo string = 'DamirMilk@53854703/Aktabya@1499219965'

// The site. Free plan: global CDN, HTTPS, 2 custom domains, 250 MB of files (the audio is not in there).
resource site 'Microsoft.Web/staticSites@2023-12-01' = {
  name: '${name}-site'
  location: location
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {
    // Deployed by .github/workflows/site.yml with the deployment token, not connected to a repository here.
    allowConfigFileUpdates: true
  }
}

// Storage account names: 3-24 lowercase letters and digits, unique across Azure.
var storageName = take('${name}audio${uniqueString(resourceGroup().id)}', 24)

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  kind: 'StorageV2'
  sku: {
    name: 'Standard_LRS'
  }
  properties: {
    accessTier: 'Hot'
    // The mp3s are public, like the site. Nothing else goes in this account.
    allowBlobPublicAccess: true
    // The workflow uploads with the account key, which its identity can read.
    allowSharedKeyAccess: true
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobs 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
    // Requests that name no API version (a browser's <audio> never does) get this one. The default,
    // 2009-09-19, answers byte ranges but leaves out `Accept-Ranges: bytes`, and without it Chrome
    // treats the mp3 as unseekable: seeking on the timeline played the song from its start.
    defaultServiceVersion: '2021-08-06'
    // The site plays audio through the Web Audio API, which only gets sound from another domain
    // when that domain allows it. Range is needed for seeking and for Safari.
    cors: {
      corsRules: [
        {
          allowedOrigins: concat(['https://${site.properties.defaultHostname}', 'http://localhost:5173', 'http://localhost:4173'], extraOrigins)
          allowedMethods: ['GET', 'HEAD', 'OPTIONS']
          allowedHeaders: ['*']
          exposedHeaders: ['*']
          maxAgeInSeconds: 86400
        }
      ]
    }
  }
}

resource audio 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobs
  name: 'audio'
  properties: {
    publicAccess: 'Blob'
  }
}

// The identity GitHub Actions logs in as: no password or key anywhere, GitHub's own token is
// exchanged for it, and only for this repository's main branch and its pull requests.
resource deployer 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${name}-github'
  location: location
}

resource fromMain 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: deployer
  name: 'main'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${githubRepo}:ref:refs/heads/main'
    audiences: ['api://AzureADTokenExchange']
  }
}

resource fromPullRequests 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: deployer
  name: 'pull-requests'
  // One federated credential at a time: Azure refuses parallel writes to the same identity.
  dependsOn: [fromMain]
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${githubRepo}:pull_request'
    audiences: ['api://AzureADTokenExchange']
  }
}

// Contributor on this resource group only: enough to read the site's deploy token and the storage key.
var contributor = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', 'b24988ac-6180-42a0-ab88-20f7382dd24c')

resource canDeploy 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(resourceGroup().id, deployer.id, contributor)
  properties: {
    roleDefinitionId: contributor
    principalId: deployer.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output siteName string = site.name
output siteUrl string = 'https://${site.properties.defaultHostname}'
output storageAccount string = storage.name
output audioBase string = storage.properties.primaryEndpoints.blob
output githubClientId string = deployer.properties.clientId
output tenantId string = tenant().tenantId
output subscriptionId string = subscription().subscriptionId
