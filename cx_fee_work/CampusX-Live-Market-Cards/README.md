# CampusX

CampusX is a campus-focused prediction market interface. Users explore event markets, choose YES or NO outcomes, follow illustrative share-price movements and track positions. Market outcomes should be resolved using the published rules and stated sources.

## Run locally

Open `index.html` in a modern browser. This frontend build uses browser localStorage for local account and app state; it does not require a database or build tools.

## Landing page features

- Full-width dark fintech hero background with no outer frame
- Clear explanation of CampusX as a campus prediction stock market
- Illustrative market ticker and sample market cards
- YES/NO share-price chart explanation
- Guided six-step interactive product tour, accessible from the hero, header and footer
- Campus category strip, how-it-works and transparency sections
- Scroll reveal and card/button hover animations
- Responsive mobile layouts and reduced-motion support

## Premium dashboard

- The welcome screen now leads into a premium dark market-terminal dashboard.
- Dashboard overview includes available balance, open positions, open markets and combined market activity.
- A featured market-performance chart, quick account actions, market watchlist and recent positions are included.
- The dashboard adapts to mobile screens and follows the existing light/dark theme setting.
- Dashboard figures are calculated from the current browser-local records; they are not connected to a live exchange or backend.

## Important

All prices and account examples shown in explanatory landing-page visuals are illustrative. They are not live quotes or guaranteed outcomes. Actual market listings, pricing, order execution, secure authentication, payments and official settlement require a properly configured backend and applicable operational controls.


## Brand and currency
- The CampusX identity uses a custom emerald fintech X mark with an upward market-trend detail.
- The logo is available as `assets/campusx.svg` (icon) and `assets/campusx-wordmark.svg` (horizontal wordmark).
- All monetary values use Nigerian naira (₦). Share-price subunits are described in kobo; no foreign currencies are used.

## Market selections and order slip
- YES/NO (and other listed outcomes) can be selected directly from market cards or the market detail view.
- The floating market slip groups one selected outcome per market. Choosing the opposite outcome replaces that market's current selection.
- Set a whole-number share quantity for each selection. Purchase cost is calculated from the latest displayed listing price multiplied by shares.
- Each winning share settles at ₦100; losing shares settle at ₦0. The slip totals purchase cost, potential payout and potential profit across all selections.
- The current build uses browser-local data and does not connect to a live exchange or backend price feed.

## Wallet transaction fees and market price movement
- Deposits have no CampusX transaction fee; the full submitted amount is credited after approval.
- Withdrawals alone carry an 8% fee, deducted from the amount entered by the user. The wallet is debited by the entered amount, and the recipient receives the remaining 92%; no extra balance is required to cover the fee. Deposits and market purchases have no CampusX transaction fee.
- Fee amounts and net credits/debits are stored on transaction records and shown in transaction history and operator review screens. Rejected withdrawals refund the full wallet deduction.
- Opening a market detail view starts a three-second local price simulation. The chart and outcome share prices update together; green marks an increase and red marks a decrease. These are simulated local movements, not live exchange data.
- The market slip's trash-bin control removes an individual selection.


### Market catalogue and light-mode contrast
The starter catalogue now includes additional election, campus, entertainment, fashion and sports markets across FUNAAB colleges. Existing browser accounts receive newly added starter markets without overwriting markets already stored locally. Light mode also uses higher-contrast text on retained dark feature panels and clearer text on white market cards.

## Premium wallet interface
- Reworked the wallet into a banking-style account overview with a premium CampusX balance card, account status, wallet ID, and hide/show balance control.
- Added clear Add money, Withdraw, and Activity shortcuts, plus deposited/withdrawn totals and pending request count.
- Added a transaction activity list and wallet information panels explaining request review and fee visibility.
- Existing localStorage wallet balances, disclosed 8% withdrawal fee calculations, deposit approval, withdrawal review/refund, and market purchase deductions remain in place.
- Wallet balances and activity are local to this browser build; no bank, card processor, or payment gateway is connected yet.


### Wallet experience expansion
- Added a CampusX-branded virtual wallet identification card. It is clearly not presented as a bank-issued debit card.
- Added a balance breakdown separating spendable available balance from funds committed to open market positions.
- Added a seven-day cash-flow visualisation and monthly totals for deposits, withdrawals, market purchases and market payouts.
- Added searchable and filterable transaction history, individual transaction detail views, print/save receipt output, and CSV export. Browser-generated receipts are for personal records and are not proof of bank settlement.
- Added an optional four-digit wallet PIN stored locally in this browser and requested on withdrawal when configured. This is only a convenience confirmation, not secure authentication; server-side PIN verification, secure password hashing, rate limits and transaction authorisation are required before real funds are handled.
- The wallet, charts, virtual card, receipts and security controls use browser-local records. Biometric authentication, bank account verification, card issuance, payment gateway processing and server-side security are not connected in this build.


## Deposit and withdrawal flows
- Premium white/emerald deposit and withdrawal forms with amount presets and live fee breakdowns.
- Deposit instructions display the receiving bank details configured by an approved operator in the Admin console (`Deposit account`). Deposits require a transfer reference and remain pending until reviewed. Optional proof attachment records the selected file name in this browser build; it does not upload the file to a server.
- Withdrawals validate Nigerian 10-digit account numbers, support up to five saved beneficiaries per local user profile, require the local wallet PIN, deduct the disclosed 8% fee from the amount entered, and debit only that entered amount while pending. Rejection refunds the full amount debited.
- Payment receiving details and saved beneficiaries are stored in browser localStorage. They are not shared across devices or users and are not suitable for handling real customer funds.
- No bank-transfer rail, card processor, account-name verification, settlement API, KYC provider, or server-side ledger is connected. Admin approval in this browser build is a local workflow only. Connect a secure backend and regulated payment provider before accepting or paying real funds.

## Portfolio and market resolution
- A position is recorded only after a successful local wallet payment confirmation.
- Each purchased selection appears separately with its own share-price chart, shares, original purchase cost, current estimated value and fixed settlement payout.
- Market prices recalculate every three seconds from successful paid positions. The local pricing model weights committed purchase amounts at 70% and unique participating users at 30%, then gradually moves prices toward the demand-weighted target to reduce abrupt jumps. The market detail view shows participants, orders, shares and committed amounts per outcome. Price movement changes estimated current value and unrealised value change; purchased share quantity remains fixed.
- Approved operators can pause or resume a market, publish an official winning outcome, or void a market.
- Each selection settles independently: a correct outcome pays ₦100 per share, an incorrect outcome pays ₦0, and a voided outcome refunds that selection's purchase cost. Multi-selection positions show each outcome separately and an overall status.
- Admin controls and all account/market data remain browser-local in this build. They are not secure production permissions; real deployment requires authenticated server-side admin roles, persistent database records, auditable result publication and payment settlement controls.


## Creator access and demand-based pricing
- The only account shown creator/admin tools in this browser build is `progjossytech@gmail.com`. The account receives creator access when it is created with that email or when that account signs in. Other email addresses do not receive the tools, even if an older local user record contains a legacy admin role.
- This is a front-end restriction only. Because the current app has no server-side identity provider or email verification, it cannot prove ownership of the Gmail address and localStorage permissions can be modified. Before public launch, verify the email through Google OAuth or a verified-email authentication provider and enforce the creator role on every protected server endpoint.
- The demand algorithm aggregates paid, unsettled positions by outcome: committed naira amount, unique users, number of orders and shares. The target price blends a market's initial reference price with the weighted demand share. Prices move gradually toward that target and are normalised to total 100 across outcomes. No random price walk is used.
- This is a transparent local pricing model for product testing, not a regulated exchange price-discovery engine. It can be manipulated in a browser-only build; production pricing requires server-side order validation, abuse controls, audit logs and a defined market-making/risk policy.

### Three-second market tape refresh
- Every open market now recalculates its listed outcome prices on a three-second cycle, even before the first purchase, so visible prices and charts do not remain frozen.
- The pricing engine continues to use paid, unsettled position demand (70% committed amount and 30% unique participant share) as its directional pricing signal. A small bounded two-sided quote pulse creates short-term up/down movement around that demand-driven price rather than allowing an uncontrolled random walk.
- The three-second refresh updates market cards, outcome buttons, mini charts, the overview chart/watchlist, open positions, the market detail chart/order-flow panel and the market slip. Updated values are saved to local browser storage.
- With no paid positions, the price stays anchored around its initial reference price and only the small quote pulse moves it. As real paid positions accumulate, the demand signal increasingly influences the price target.
- This remains a browser-local simulation. The three-second cycle is not a shared real-time market across devices; a production implementation must run the same pricing logic on a trusted backend and broadcast updates to all clients.

## Creator Console update
- Premium creator workspace with market statistics, market directory, category overview, audit trail, user oversight and pending wallet approvals.
- Market row icon actions: edit, pause/resume, publish result, void and delete (trash icon).
- Creator-only market creation supports existing or custom categories, two to eight outcomes, starting share prices, college/group, close date, description, resolution rules and official result source.
- Market editor supports updating the title, category, college/group, description, close date, status, resolution rules, official source and every outcome share price. Edited prices are normalised to 100%.
- Publishing a result requires a winning outcome, an official source/reference, a resolution note and explicit confirmation. Positions are settled through the existing market settlement routine.
- Voiding requires confirmation and refunds unsettled selections. A market with unsettled positions cannot be deleted until it has been resolved or voided, protecting existing positions from becoming unresolvable.
- Creator controls remain restricted in this local browser build to `progjossytech@gmail.com`. This is not server-side security; verified identity and authorization must be enforced by a trusted backend before production.

## Profile and account settings upgrade
- Premium account profile with editable name, phone, college and department fields; username and sign-in email are read-only to protect account identity and creator access.
- Preferences for market alerts, account alerts, CampusX announcements and optional email updates are saved per account in browser storage.
- Theme preference remains available in both profile settings and the global appearance control.
- Password change form verifies the current password, validates the new password and confirmation, and records an activity entry.
- Wallet PIN management is linked from the security section.
- Account data export downloads a JSON copy of the signed-in user's profile, preferences, positions, transactions and activity log (excluding password hash).
- These controls remain browser-local in this build. Password hashing and permissions are not production-grade; connect a secure authentication backend before handling real accounts or funds.

## Advanced premium fintech experience update
- Refined the app shell, navigation, cards, forms, hover/focus states, and light/dark surfaces with a consistent emerald fintech visual system.
- Added an estimated portfolio performance strip to the overview: current marked value, change against original purchase cost, committed funds, and settled hit rate.
- Added dashboard shortcuts for watchlist, event calendar, transaction history, and community leaderboard.
- Added responsive layouts for the new dashboard components and reduced-motion support.

Portfolio values and market activity remain browser-local estimates in this build. This update does not connect a shared database, verified authentication, payment processor, bank settlement, or real-time cross-device market feed. Do not use the local wallet or client-side creator checks to hold or process real funds.

## Wallet deposits, withdrawals and transaction register
- Deposit methods are separated into bank transfer, debit card and transfer to the configured CampusX receiving account.
- Bank-transfer requests capture the user's bank and 10-digit account number. Account-name verification is explicitly marked as awaiting the payment-provider integration; an admin cannot approve the request until verification is confirmed.
- Debit-card checkout is intentionally disabled until a provider-hosted/tokenised checkout is connected. Card numbers, CVVs and PINs are never collected or stored by this frontend.
- CampusX receiving-account transfers create pending admin-review requests. The Super Admin/admin payment settings can update the receiving bank, account name and account number at any time in this browser workspace.
- Withdrawal methods include bank transfer, debit card (provider integration required) and internal transfer to another CampusX member. Bank payouts require provider account-name verification before approval. Internal transfers reserve the sender's funds and credit the recipient only after admin approval.
- New wallet and market-settlement transactions receive a unique `CX-YYYYMMDD-XXXXXX` reference. The user's transaction history and receipt show the reference and timestamp; the Admin Console includes a transaction register with user, method, amount, date/time and status. Admin decisions are timestamped in the transaction review history.
- This build still uses browser `localStorage`. Admin account settings, requests and balances are not shared between browsers or devices. Payment-provider verification, card checkout, bank settlement and production-grade authorization require the later backend integration.

## Admin user oversight update
- Admins can open any account from the Users list to inspect profile details, available wallet balance, open commitments, trading positions, wallet transactions, and recorded user activity.
- Account controls support reversible suspension and deactivation, plus a permanent-disable state that blocks future sign-in.
- Permanent disable is intentionally irreversible from the browser-only Admin Console. Super Admin accounts and the current signed-in admin cannot be restricted from this interface.
- This project still stores data in the current browser's localStorage. User records and admin actions are not shared between devices and are not protected by server-side authorization. A production release needs authenticated backend endpoints, role checks, and an auditable server-side status workflow.

## Mobile-first responsive upgrade (6 December 2026)

A global mobile responsive pass has been added while preserving existing CampusX pages and features. The update improves narrow-screen layouts for the landing page, dashboard, market discovery/detail views, overview charts, positions, wallet, profile/settings, Admin Console, and user-detail views. It also improves touch target sizes, mobile sidebar behavior, safe-area spacing on modern phones, form input sizing to avoid iOS zoom, modal scrolling, table overflow handling, and reduced-motion support.

The app continues to use browser-local storage. This update is a front-end responsive refinement; it does not add a shared backend or change payment processing.

## Appearance preferences
- CampusX now defaults to **System** appearance and follows the device's `prefers-color-scheme` setting.
- The theme updates while the app is open when the device appearance changes.
- Users can override the system setting with Light or Dark in Profile → Settings → Appearance.
- The top-bar theme control remains available and switches to the opposite manual theme.
- The selected preference is saved in browser local storage under `cx_theme_preference_v1`; choosing System returns control to the device setting.

## CampusX Phases 1–4 upgrade (December 2026)

This build adds a coordinated mobile-first, trading, community and admin-operations upgrade while retaining the existing plain HTML/CSS/JavaScript architecture.

### Phase 1 — Mobile-first experience
- Added narrow-screen layout rules for dashboard cards, market cards, chart controls, admin tables, market detail modals, wallet forms, positions, calendar, community and support screens.
- Improved touch target sizing, horizontal scrolling for dense tables/filter rows, safe-area spacing for the floating market slip, and reduced-motion handling.
- Kept the existing system/light/dark appearance preference.

### Phase 2 — Trading experience
- Retained and surfaced market detail pages with price history ranges, market participation/depth, outcome rules, resolution source and watchlist controls.
- Added user price alerts with above/below thresholds. Alerts are evaluated during the local market simulation while the app is open.
- Retained the existing portfolio valuation, positions, market watchlist, live chart updates and personal activity history.
- Added a recent CampusX activity section to the overview.

### Phase 3 — Campus community
- Added a Community page where members can publish campus discussions, select a college/community and optionally link a post to a market.
- Added admin post moderation (hide post).
- Expanded the event calendar to include campus events published by administrators, alongside market closing dates.
- Existing college directory filters and settled-position leaderboard remain available.

### Phase 4 — Admin operations
- Added a support/dispute queue to the Admin Console. Admins can review cases, set status (Open, Under review, Resolved, Rejected) and write an update.
- Members can submit support cases for transactions, wallets, market resolutions, account access or other issues, and follow their case status.
- Market detail pages include a report-issue action that creates a support case.
- Existing admin analytics, market controls, user oversight, transaction register, audit trail, notification composer and CSV market report remain in place.

### Important deployment limitations
- Community posts, campus events, price alerts, disputes, market state and user data are still browser-local (`localStorage`). They are not shared across devices or different users' browsers.
- Price alerts only trigger while CampusX is open and the local market simulation is running. Background/push delivery needs a backend notification service.
- Community moderation and dispute management are local workspace tools, not a shared production support system until connected to a database and server-side authorization.
- Mobile CSS and JavaScript syntax checks were run. A full visual device/browser QA pass has not been performed; test on real iOS and Android screen sizes before deployment.

## Frontend completion pass — 6 December 2026

This package is the consolidated browser-only CampusX frontend. It includes the public landing page, account access, member workspace, market discovery and details, candidate election markets, positions, watchlist, price alerts, event calendar, leaderboard, community, wallet interface, transaction history, profile/settings, notifications, security information, support/disputes, help, privacy/account requests, policies, results/resolutions, and creator/admin console.

### Run locally

1. Extract the ZIP folder.
2. Open `index.html` in a modern browser. For the most reliable local experience, serve the folder with a simple static web server (for example, VS Code Live Server).
3. No npm install, build step, framework, or database is required for this frontend package.

### Final frontend polish in this pass

- Completed the page-title map for every workspace route.
- Added a mark-all-as-read control to the Notifications Centre.
- Made the Terms and Privacy links on registration open readable in-app notices.
- Restored the requested email handoff for market suggestions and support disputes. The user reviews and sends the email in their own mail app; nothing is sent silently.
- Added graceful handling if browser local storage is unavailable or full, so a storage write failure does not crash the interface.

### Important implementation boundary

This is a frontend build using browser local storage. User accounts, wallet balances, positions, market changes, notifications, admin actions and support records are local to the current browser and are not shared between users or devices. Client-side admin checks are not production security. Live payments, bank verification, secure authentication, cross-device data, real-time shared pricing, remote session management, account deletion and legally reviewed production policies require backend services and provider integrations. Do not use this browser-only package to process real money or store sensitive payment credentials.


## Withdrawal fee deduction and Overview shortcuts (6 December 2026)
- The user-entered withdrawal amount is the total wallet deduction. CampusX deducts 8% from that amount and the remaining 92% is the payout amount. For example, a ₦10,000 withdrawal deducts ₦10,000 from the wallet, charges ₦800, and pays out ₦9,200.
- The withdrawal form's maximum is the available wallet balance. The fee does not require additional funds beyond the amount entered.
- If the available balance is below the ₦500 minimum withdrawal amount, the withdrawal screen explains the issue and offers a direct Add funds action.
- The Overview balance card's Add funds and Withdraw buttons open their respective deposit and withdrawal flows directly.
- Deposits and market purchases remain free of CampusX transaction fees. Rejected withdrawal requests refund the full amount reserved from the wallet.
