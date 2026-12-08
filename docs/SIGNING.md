# Signing the Windows builds

Release builds of the Windows installer and portable app are signed with
[Azure Artifact Signing](https://azure.microsoft.com/products/artifact-signing) (formerly
Trusted Signing) when the repository has the secrets below. Without them the release
workflow still builds, unsigned, and prints a warning.

Signed builds show a verified publisher instead of "Unknown publisher". SmartScreen
reputation still builds up over the first downloads of each release, so a brand-new
version can warn for a short time until enough people have installed it.

## One-time setup

1. **Azure subscription.** A pay-as-you-go subscription (free and trial ones are refused).
2. **Artifact Signing account.** In the Azure portal, create an Artifact Signing account,
   Basic tier. Note its name and its region endpoint, such as
   `https://eus.codesigning.azure.net/` for East US.
3. **Identity validation.** In the account, request a Public identity validation.
   Individuals must be in the US or Canada and their Azure billing account must be of
   type Individual with the same legal name as their ID. Organizations can be in more
   countries. Validation takes from a few hours to a few days.
4. **Certificate profile.** Once validated, create a Public Trust certificate profile
   from that validation. Note its name.
5. **App registration.** In Microsoft Entra ID, create an app registration and a client
   secret for it. In the signing account's Access control (IAM), give that app the
   *Artifact Signing Certificate Profile Signer* role (shown as *Trusted Signing
   Certificate Profile Signer* in some places).

## Repository secrets

Add these under Settings, Secrets and variables, Actions:

| Secret | Value |
| --- | --- |
| `AZURE_TENANT_ID` | Directory (tenant) ID of the app registration |
| `AZURE_CLIENT_ID` | Application (client) ID of the app registration |
| `AZURE_CLIENT_SECRET` | The client secret's **value** |
| `AZURE_SIGNING_ENDPOINT` | The account's endpoint, such as `https://eus.codesigning.azure.net/` |
| `AZURE_SIGNING_ACCOUNT` | The Artifact Signing account name |
| `AZURE_SIGNING_PROFILE` | The certificate profile name |
| `AZURE_SIGNING_PUBLISHER` | The certificate's subject CN, exactly (your validated legal name) |

Once `AZURE_CLIENT_SECRET` exists the release fails if any of the others is missing,
so a half-done setup never ships an unsigned build by accident.

## What gets signed

electron-builder signs `LootDen.exe`, the NSIS installer (and its uninstaller) and the
portable exe. Updates are the same signed installer, and they're still checked against
the release's `SHA256SUMS` (computed after signing). The CLI zip, the Playnite plugin and
LootDen Home are not covered by this.

## Checking a build

Right-click the exe, Properties, Digital Signatures. Or in PowerShell:

```powershell
Get-AuthenticodeSignature .\LootDen-Setup-<version>.exe | Format-List
```
