# OwoVest — 3-minute demo script (blueprint §17)

Record the screen, no fake steps. Test QOR only, say so on camera.

1. **(0:00) Open OwoVest directly.** Show there is no signup or login
   screen. Explore the product tiles without connecting a wallet.
2. **(0:25) Connect QoreX on Diana testnet.** Show the wallet address,
   the TESTNET badge, and the balance (test QOR from the faucet).
3. **(0:50) Deploy an OwoLock vault** from the app (or paste a deployed
   address). Deposit test QOR after reviewing the wallet request.
4. **(1:20) Attempt an early withdrawal.** Show the contract rejecting it
   (`TooEarly`). Explain the lock only opens at maturity.
5. **(1:45) OwoSave schedule.** Prefund it, trigger the keeper
   (`executeCycle`) when due, show the contribution event and the
   destination balance rising — once, not twice.
6. **(2:15) Hybrid proof.** Show a native QOR transfer's
   `pqc_hybrid_verify` event (status `verified`) in the explorer, then
   explain the EVM window distinction in one sentence: EVM calls are
   classically signed and admitted only inside a bounded window opened
   with a hybrid-signed Native message.
7. **(2:35) QoreSeal demo.** Encrypt a private goal note, show only
   ciphertext, decrypt it as the intended recipient.
8. **(2:50) Security dashboard.** Contract addresses, transaction hash,
   explorer proof. Close on the honest limits: testnet only, no yield,
   QoreSeal 0.1.0 is a draft.

Do NOT show a bank transfer as a real withdrawal, do NOT show test QOR as
Naira or USD, and do NOT claim interest was earned.
