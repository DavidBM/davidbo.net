# davidbo.net

Personal site for David Bonet (Basel, Switzerland).

Static HTML, CSS and raw WebGL2 with zero build step and zero external libraries. The hero stage lazily loads one of 11 interactive WebGL2 figures on load (relativity, minimal surfaces, optical caustics and dispersion, spacetime geometry, dynamical systems, 10,000-node GPU Paxos sync and GPU graph routing).

## Local preview

```sh
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080` (use `?fig=paxos-gpu` or `?fig=1..11` to open a specific figure directly).
