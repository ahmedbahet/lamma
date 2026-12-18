# 0030 — Development payment and Plus policy

- Mock checkout prices in EGP are illustrative. Purchased credits cannot be withdrawn. Production merchant approval, pricing and legal terms remain open.
- Verified settlements bind to the stored provider order, currency and minor-unit amount. Browser returns only read state.
- Partial refunds reverse the cumulative proportional credit quantity, rounded down. Full refunds reverse all credits and revoke the refunded Plus term. A dispute suspends the affected Plus term.
- Mock monthly and annual terms use UTC calendar arithmetic. A successful early renewal starts when existing coverage ends.
- Canceling renewal preserves paid coverage. A failed renewal around expiry allows three days of grace. Renewal runs through explicit mock checkout.
- Premium content packs and ad removal resolve as capabilities. They require approved premium content or an advertising surface before they affect a product flow.
