# Private challenge invitations
- Rematches and challenges use the existing account-only host policy. Guests can download the card.
- The participant becomes creator of a fresh private room linked to the source match. No former seat is automatically enrolled.
- The invite hash, revocation and expiry follow normal private rooms. A repeated creation request renews the code on the same room.
- Share images use only localized titles and artwork. Neither the original roster nor a score is included.
- Shape lettering with the bundled fonts in scripts/share-lettering.ts, then composite the PNG on the server with Sharp. This keeps Arabic independent of host fonts.
- Question import grants are session-specific and valid for ten minutes after staff MFA. Provisioning is reserved for the staff system. No grants are seeded.