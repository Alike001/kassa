// The look shared by Kassa's pages: black ink on ruled paper, red for what needs a person.
export const FONTS = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23f6f1e4'/%3E%3Ctext x='16' y='25' font-family='Georgia,serif' font-weight='800' font-size='26' text-anchor='middle' fill='%231b1a17'%3EK%3C/text%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,600;6..72,800&family=IBM+Plex+Mono:wght@400;600&display=swap" rel="stylesheet">`;

export const PAPER = `:root{--paper:#f6f1e4;--ink:#1b1a17;--faint:#7d776a;--rule:#ddd3bc;--red:#b3261e;--margin:#c9a9a0}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:18px/1.5 Newsreader,Georgia,serif}
a{color:inherit;text-underline-offset:3px}
.kicker{font:600 13px/1 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--faint)}
button{font:600 15px 'IBM Plex Mono',monospace;background:var(--ink);color:var(--paper);border:0;padding:12px 16px;cursor:pointer}
button:disabled{opacity:.45;cursor:wait}button:focus-visible{outline:3px solid var(--red);outline-offset:3px}
.stamp{font:800 20px 'IBM Plex Mono',monospace;color:var(--red);border:3px solid var(--red);padding:2px 10px;transform:rotate(-7deg);opacity:.88;letter-spacing:.08em}`;
