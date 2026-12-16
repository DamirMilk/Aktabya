// AKTABYA in Azure: the site on Static Web Apps (Free), the songs in a Blob Storage container.
// Deploy into an empty resource group, see infra/README.md:
//   az deployment group create -g rg-aktabya -f infra/main.bicep

@description('Short name used in every resource name.')
param name string = 'aktabya'

@description('Region for both resources. Static Web Apps is only offered in a few regions; westeurope is one.')
param location string = 'westeurope'

@description('Extra sites allowed to play the audio, such as a custom domain: [\'https://aktabya.com\'].')
param extraOrigins array = []

// The site. Free plan: global CDN, HTTPS, 2 custom domains, 250 MB of files (the audio is not in there).
resource site 'Microsoft.Web/staticSites@2023-12-01' = {
  name: '${name}-site'
  location: location
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {
    // Deployed by azure-pipelines.yml with the deployment token, not connected to a repository here.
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
    // The pipeline uploads with the account key, which its service connection can read.
    allowSharedKeyAccess: true
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobs 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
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

output siteName string = site.name
output siteUrl string = 'https://${site.properties.defaultHostname}'
output storageAccount string = storage.name
output audioBase string = storage.properties.primaryEndpoints.blob
