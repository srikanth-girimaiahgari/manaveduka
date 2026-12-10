[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateSet('vendor', 'admin')]
    [string]$Role,

    [Parameter(Mandatory)]
    [string]$Email
)

$ErrorActionPreference = 'Stop'
$password = Read-Host 'New account password (at least 15 characters)' -AsSecureString
if (!$password -or $password.Length -eq 0) { throw 'No password entered.' }

$secret = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
$previousEncoding = $OutputEncoding
try {
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secret) |
        docker compose exec -T app node scripts/provision-staff.js $Role $Email
    if ($LASTEXITCODE -ne 0) { throw 'Account was not created. See the error above.' }
} finally {
    $OutputEncoding = $previousEncoding
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secret)
    $password.Dispose()
}
