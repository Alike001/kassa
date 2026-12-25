---
name: Kassa
status: proposed (round 7, 25 Dec 2026)
colors:
  bg: "#FCFCFA"
  bg-2: "#F4F4F1"
  card: "#FFFFFF"
  ink: "#0E0F0C"
  ink-2: "#3B3D38"
  muted: "#6E716A"
  line: "#E6E6E1"
  accent: "#FDDA24"      # Stellar yellow: only for the moving money and the one main action
  paid: "#1F8A55"
  refused: "#C2410C"
  usdc: "#2775CA"        # only inside the USDC mark
  ngn: "#008751"         # only inside the naira flag
  dark-bg: "#0B0C0B"
  dark-card: "#141514"
  dark-line: "#262825"
typography:
  sans: Geist
  mono: Geist Mono
  h1: 76px / 0.98, weight 700, letter-spacing -0.045em (Bridge 83px, Circle 78px)
  h2: 52px / 1.02, weight 700, -0.035em (Bridge 56px, Circle 58px)
  amount: 40px Geist 700 tabular (Wise's big amounts)
  body: 17px / 1.6
shapes:
  card: 20px (Circle 20px; Wise 30px is too soft for a developer tool)
  button: 999px pill for the main action, 10px for the rest
  node: 16px
---

## Overview
Status: proposed. **Watch the money move.** Kassa moves money between a Stellar wallet and a Nigerian bank. So the page shows that movement, using real transfers. It does not describe it in cards.

The leading reference is Bridge's hero (bridge.xyz): currency boxes joined by paths, with the active path lit. Taken from Wise (wise.com/send-money): large tabular amounts and currency pills that carry a real mark. Taken from Circle CCTP: soft cards at a 20px radius and calm spacing.

Left out on purpose: warm paper and the grid background (the old look), and coloured icon tiles.

## Colors
Near-white neutral, with no warm paper. Stellar yellow appears only on what moves (the coin, the active node) and on the one main action. Green means paid; orange-red means refused. The USDC blue and naira green appear only inside their marks.

## Typography
Geist for everything; Geist Mono only for addresses, hashes and commands. Amounts are large and tabular, as on Wise.

## Layout
- **Hero:** centred headline and lead, two actions, then a full-width **money-flow diagram**: wallet (USDC) → Stellar → Kassa desk (price guard, vault cap, paid once) → bank (₦).
- **Under the diagram:** the live ticker.
- **Below the hero:** sections alternate a white and a bg-2 background, with no grid lines.

## Motion & Micro-interaction
- **Diagram loop:** it cycles through the real recent transfers from `/demo/recent`. A yellow coin travels along each path. Each node lights up as the coin reaches it, and the desk's checks tick one by one. The bank node then shows the amount with the transaction chip. About 1.4 s per hop.
- **Reduced motion:** the diagram shows the last transfer, with no travel.

## Components
- **Flow node:** a 16px-radius card with a mark, a label, a big value and a mono sub-line.
- **Coin pill:** a mark plus a code (USDC, XLM, NGN).
- **Transaction chip:** the existing `.chip-link`.

## References and picks
- **home · hero diagram:** bridge.xyz. Taken: paths between currency boxes, with one path lit.
- **home · amounts:** wise.com/gb/send-money. Taken: big tabular amounts and pills with real marks.
- **cards:** circle.com/cross-chain-transfer-protocol. Taken: the 20px radius, soft shadow and calm spacing.

## Screens and states
- Diagram states: loading (the last recorded transfer), live loop, and reduced motion.
- Transfer page: waiting → seen on chain → priced → paid, each with its transaction chip.

## Proposed changes to the look
- Drop the warm paper, the grid background and the brown dark mode, in favour of a neutral near-white and near-black.
