import {
  envelopeFromText,
  envelopeToText,
  generateSealKeys,
  open,
  recipientOf,
  seal,
} from "@qorechain/qoreseal";
import { useState } from "react";
import { Icon } from "./components/Icon";
import { DIANA_CHAIN_NAME } from "./config";

export default function QoreSealDemo() {
  const [note, setNote] = useState("Sample text for this browser session.");
  const [envelope, setEnvelope] = useState("");
  const [decrypted, setDecrypted] = useState("");
  const [error, setError] = useState("");
  const [demoKeys] = useState(() => generateSealKeys());

  const encrypt = () => {
    try {
      setError("");
      const result = seal({
        chainId: DIANA_CHAIN_NAME,
        purpose: "owovest-goal-note",
        recipients: [recipientOf(demoKeys)],
        plaintext: new TextEncoder().encode(note),
      });
      setEnvelope(envelopeToText(result));
      setDecrypted("");
    } catch {
      setError("The sample text could not be encrypted in this browser session. Check the text and try again.");
    }
  };

  const decrypt = () => {
    try {
      setError("");
      const plaintext = open({
        chainId: DIANA_CHAIN_NAME,
        purpose: "owovest-goal-note",
        envelope: envelopeFromText(envelope),
        keys: demoKeys,
      });
      setDecrypted(new TextDecoder().decode(plaintext));
    } catch {
      setError("This encrypted sample could not be opened. Check that the complete envelope is still available and try again.");
    }
  };

  return (
    <section className="panel qoreseal-playground">
      <span className="product-icon icon-save"><Icon name="shield" size={20} /></span>
      <h2>QoreSeal encryption playground</h2>
      <p className="muted">A small proof of concept for a possible future private-goal-note feature. It seals sample text and opens it again with a temporary key in this browser session.</p>
      <div className="notice notice-warning">
        This does not encrypt your QoreX wallet, vault balances or transaction history. Notes are not saved or attached to OwoGoals, and the temporary key is lost when you reload. Experimental and unaudited — use sample text only.
      </div>
      <label className="field-label">Sample text
        <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      <div className="button-row">
        <button className="button button-primary" type="button" onClick={encrypt}>Encrypt sample text</button>
        <button className="button button-secondary" type="button" disabled={!envelope} onClick={decrypt}>Decrypt in this session</button>
      </div>
      {error && <p className="status-error" role="alert">{error}</p>}
      {envelope && (
        <div className="ciphertext-box">
          <strong>Encrypted envelope</strong>
          <code>{envelope.slice(0, 150)}…</code>
          <small>{envelope.length} characters · held in this page session only</small>
        </div>
      )}
      {decrypted && (
        <div className="success-note" role="status" aria-live="polite">
          <strong>Decrypted sample text</strong>
          <span>{decrypted}</span>
        </div>
      )}
    </section>
  );
}
