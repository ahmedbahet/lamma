# 0042 — Social-room network quality estimates
- §32.1 asks for room quality and participation. Use estimates only for aggregate diagnostics, never enforcement.
- From consecutive [WebRTC stats](https://www.w3.org/TR/webrtc-stats/#dom-rtcicecandidatepairstats-totalroundtriptime), divide the change in total RTT by the change in responses on the same selected ICE pair. Use milliseconds.
- Every contributing track needs a fresh, valid interval measurement. Use the largest interval mean RTT and largest sampled RTP jitter across tracks, with packet-weighted loss.
- Adapt the [PingPlotter network model](https://www.pingman.com/kb/print-50.html) on the API. Let D = RTT + 2 × jitter + 10 ms. Delay penalty is D/40 below 160 ms and (D − 120)/10 otherwise.
- R = max(0, 93.2 − penalty − 2.5 × loss in percent). Estimated MOS = max(1, 1 + 0.035R + 0.000007R(R − 60)(100 − R)).
- This approximates the receiver-to-media-server path using RTP jitter in place of ping variation. It cannot measure end-to-end speech quality or listener opinion. Missing timing yields no MOS.
- Count the connected observer and visible remote participants (1–112). Reports sample occupancy, including silent rooms. Never sum them into unique attendance or infer exact join/leave totals.
- Only authorized active social members can report. Keep identifiers out of metrics and exclude calls and dating. Treat client inputs as untrusted.
