import React from "react";

// Mock needs no Real setup instructions and offers no action that would call the gateway.
// Real continues to use the byte-pinned shared PrivilegeCheck, composed by App.
export default function MockPrivilegeCard() {
  return (
    <section className="pcard" data-testid="privilege-check" aria-label="Privilege gateway">
      <header className="pcard__head"><h3 className="pcard__title">Privilege gateway</h3></header>
      <p className="pcard__note pcard__note--honest">Mock mode: no gateway call is made. Switch to Real, then run the check.</p>
    </section>
  );
}
