export interface AdminMCPOAuthSubjectMapping {
  mode: string
  claim: string
  fixedUid: number
}

export interface AdminMCPOAuthStytchStatus {
  enabled: boolean
  kind: string
  domain: string
  secretConfigured: boolean
}

export interface AdminMCPOAuthStatus {
  enabled: boolean
  allowStaticFnsToken: boolean
  resourceName: string
  resource: string
  issuer: string
  authorizationServers: string[]
  audience: string[]
  vaults: string[]
  defaultVaultName: string
  defaultClient: string
  defaultClientName: string
  defaultFnsScope: string
  scopesSupported: string[]
  requiredScopes: string[]
  subjectMapping: AdminMCPOAuthSubjectMapping
  stytch: AdminMCPOAuthStytchStatus
}

export interface AdminMCPConfig {
  enabled: boolean
  ssePingInterval: number
  disableLocalhostProtection: boolean
  extApiUrl: string
  reloadRequired?: boolean
  oauth: AdminMCPOAuthStatus
}

export interface AdminMCPConfigUpdateRequest {
  enabled: boolean
  ssePingInterval: number
  disableLocalhostProtection: boolean
}
