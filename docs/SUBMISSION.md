# OwoVest — Build Before Q-Day submission pack (draft)

Prepared 2026-12-01. Deadline: 2 Dec 2026 23:59 UTC (3 Dec 00:59 WAT).
Submit at build.qorechain.io. Registration: Quantum Pass, Solo, GitHub emmy16-glitch, email emmanuelokunlola16@gmail.com, X https://x.com/Okunlola_Labs/status/2127694229896122504, QoreX testnet qor1kdh379up2vxk6nngtgv2hn0qt6kfqf5ggrhm6l.

## Repo
- https://github.com/emmy16-glitch/OwoVest — public, MIT, main HEAD 0f68cb5
- README, contracts (Foundry 13 tests passed / 0 failed), web app (build passes)

## Featured image
- `featured-image.webp` in repo root (teal/gold, phone + vault + quantum shield, "OwoVest"). Illustrative art only — coin symbols are generic, not a currency claim.
- Convert to PNG/JPG if the submission form requires it.

## Draft project description (paste / adapt in the form)
OwoVest is wallet-first savings for Nigerian students, built on QoreChain Diana testnet. No OwoVest account, no password — connect QoreX and save. OwoFlex is a liquid QOR balance, OwoLock is a fixed-term vault (early withdrawal is rejected, after maturity it succeeds), OwoGoals tracks a target with on-chain progress, and OwoSave runs a prefunded recurring schedule via a keeper that executes once when due and is blocked by pause. A QoreSeal demo (ML-KEM-1024, v0.1.0 draft) encrypts a private goal note, and a security dashboard shows the wallet, hybrid-signing status, contract addresses and explorer links. Testnet QOR only — no real funds, no yield or APY claims, test QOR is not Naira/USD. EVM calls are classically signed and admitted inside a bounded EVM window opened by a hybrid-signed Native message; they are not claimed as ML-DSA-87-signed.

## Still needed before submitting
1. **Diana deployment** — Emmanuel, in QoreX, via the app's "Deploy your own vaults" panel. Then fill in the four contract addresses in `apps/web/src/config.ts` and here.
   - OwoFlex: _pending_
   - OwoLock: _pending_
   - OwoGoal: _pending_
   - OwoSave: _pending_
   - Hybrid-signed native tx hash / explorer link: _pending_
2. **3-minute demo video** — follow `docs/DEMO-SCRIPT.md` (no signup, connect QoreX, create OwoLock + deposit, early-withdrawal rejection, OwoSave keeper run, hybrid tx proof, QoreSeal note, security dashboard). Upload link: _pending_
3. **Featured image upload** — file above, once renamed/converted as the form requires.

## Checklist
- [x] Public repo, MIT licence, README
- [x] Contracts tested (13/13 Foundry)
- [x] Web app builds
- [x] Featured image made
- [x] Demo script written
- [ ] Diana contract addresses
- [ ] Demo video (≤ 3 min)
- [ ] Project submitted on build.qorechain.io
