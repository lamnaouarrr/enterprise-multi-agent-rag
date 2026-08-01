# API Examples

Set local placeholders in PowerShell. Never place real credentials in shell history shared with others.

```powershell
$BaseUrl = "http://localhost:3000"
$Tenant = "demo-tenant"
$ApiKey = "<tenant-api-key>"
```

## Health

```powershell
curl.exe -i "$BaseUrl/health"
curl.exe -i "$BaseUrl/ready"
```

## Documents

```powershell
curl.exe -i -X POST "$BaseUrl/api/v1/documents" -H "x-tenant-id: $Tenant" -H "x-api-key: $ApiKey" -F "file=@C:\path\policy.txt;type=text/plain"
curl.exe -i "$BaseUrl/api/v1/documents?page=1&limit=20" -H "x-tenant-id: $Tenant" -H "x-api-key: $ApiKey"
curl.exe -i "$BaseUrl/api/v1/documents/<document-id>" -H "x-tenant-id: $Tenant" -H "x-api-key: $ApiKey"
curl.exe -i -X DELETE "$BaseUrl/api/v1/documents/<document-id>" -H "x-tenant-id: $Tenant" -H "x-api-key: $ApiKey"
```

## Retrieval And RAG

```powershell
curl.exe -i -X POST "$BaseUrl/api/v1/retrieval/search" -H "Content-Type: application/json" -H "x-tenant-id: $Tenant" -H "x-api-key: $ApiKey" --data "{\"query\":\"annual leave policy\",\"topK\":5,\"documentIds\":[]}"

curl.exe -i -X POST "$BaseUrl/api/v1/chat" -H "Content-Type: application/json" -H "x-tenant-id: $Tenant" -H "x-api-key: $ApiKey" --data "{\"conversationId\":null,\"message\":\"How many annual leave days are provided?\",\"documentIds\":[],\"topK\":5}"

curl.exe -i -X POST "$BaseUrl/api/v1/agent-runs" -H "Content-Type: application/json" -H "x-tenant-id: $Tenant" -H "x-api-key: $ApiKey" --data "{\"conversationId\":null,\"message\":\"How many annual leave days are provided?\",\"documentIds\":[],\"topK\":5}"
```

`x-tenant-id` scopes records and `x-api-key` authenticates that tenant when `AUTH_REQUIRED=true`. Neither models nor request bodies can override tenant scope.
