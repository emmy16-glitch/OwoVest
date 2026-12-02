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
  const [note, setNote] = useState("Sample note for this browser session.");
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
      setError("The note could not be encrypted in this browser session. Check the text and try again.");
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
      setError("This encrypted note could not be opened. Check that the complete envelope was pasted and try again.");
    }
  };

  return (
    <section className="panel">
      <span className="product-icon icon-save"><Icon name="shield" size={20} /></span>
      <h2>Private note encryption</h2>
      <p className="muted">Encrypt and decrypt a note in this browser session.</p>
      <div className="notice notice-warning">Experimental and unaudited. Keys are temporary. Do not use sensitive or permanent records.</div>
      <label className="field-label">Sample note<textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} /></label>
      <div className="button-row">
        <button className="button button-primary" type="button" onClick={encrypt}>Encrypt</button>
        <button className="button button-secondary" type="button" disabled={!envelope} onClick={decrypt}>Decrypt</button>
      </div>
      {error && <p className="status-error" role="alert">{error}</p>}
      {envelope && <div className="ciphertext-box"><strong>Encrypted envelope</strong><code>{envelope.slice(0, 150)}…</code><small>{envelope.length} characters · browser session only</small></div>}
      {decrypted && <div className="success-note" role="status" aria-live="polite"><strong>Decrypted note</strong><span>{decrypted}</span></div>}
    </section>
  );
}
