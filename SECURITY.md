# Security

## Current controls

- Demo authentication requires both development mode and the demo flag. The Docker production image defaults to production mode.
- Session cookies are HTTP-only, SameSite Strict and expire after 24 hours. Enable the Secure flag for HTTPS. PostgreSQL stores token hashes. Logout revokes the active session.
- Customer endpoints derive identity from the session. Parameterized SQL scopes profile, wishlist and booking access to the authenticated customer. Server-side validation checks booking dates, contacts, and catalog packages.
- The Netlify preview artifact contains only public assets and the sample catalog. Keep credentials and customer data outside Git and deployment artifacts.
- Vendor and admin accounts use salted scrypt password hashes. The work parameters are N=32768, r=8 and p=3. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- Staff sessions use an independent hashed token and HTTP-only, SameSite Strict cookie. HTTPS-only cookies are enforced in production. Vendor sessions expire after eight hours, admin sessions after two. Disabled accounts cannot use existing sessions. Password login is limited to 15 attempts per source IP and portal per 15-minute window, enforced in PostgreSQL.
- Staff role and identity come from the database on every protected request. Both dashboard pages and API routes enforce the expected role. The staff account endpoint returns only the signed-in account.

## Provision vendor and admin accounts

Use the local machine or a trusted operator shell with access to the app container. Start the app first so the additive schema is installed. Inject a unique password through standard input. The command accepts passwords of at least 15 characters with a maximum of 256 UTF-8 bytes. It creates a new account and refuses to overwrite an existing one.

In Windows PowerShell or PowerShell 7, run this from the repository folder. Replace the example email first. When the separate password prompt appears, type your chosen password and press Enter.

```powershell
.\scripts\provision-staff.ps1 -Role admin -Email 'you@example.com'
```

If Windows blocks script files, paste this block directly into the interactive PowerShell prompt from the repository folder. Replace the example email. The block keeps the current execution policy and uses the same masked password prompt.

```powershell
& {
    $password = Read-Host 'New admin password (at least 15 characters)' -AsSecureString
    if (!$password.Length) { throw 'No password entered.' }
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
    $previousEncoding = $OutputEncoding
    try {
        $OutputEncoding = [Text.UTF8Encoding]::new($false)
        [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) |
            docker compose exec -T app node scripts/provision-staff.js admin 'you@example.com'
        if ($LASTEXITCODE -ne 0) { throw 'Admin account was not created. See the error above.' }
    } finally {
        $OutputEncoding = $previousEncoding
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $password.Dispose()
    }
}
```

Use the same command with `vendor` when you need to provision a vendor manually. In local demo mode, vendors can also self-register at `/vendor/register` and then sign in. This creates a vendor portal account. It gives no administrator privileges and creates no marketplace listing. Share staff credentials through an approved private channel. There are no seeded staff accounts or public administrator registration endpoints.

## Before public staff access

Configure trusted proxies only for the actual hosting topology so rate limiting identifies clients correctly. Add administrative audit records, session and limiter retention, password recovery, and MFA. Keep verification documents private and restrict access to assigned reviewers as onboarding is implemented.

OTP provider selection, administrator MFA, live payment configuration, media access policies and legal terms are release decisions. There are no public administrative credentials.
