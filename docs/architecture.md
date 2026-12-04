# Saawariya architecture — Phase 1

## Experience direction
- **Mood:** premium Indian occasionwear, editorial and warm rather than ornate or crowded.
- **Palette:** wine/maroon for brand depth, ivory for breathing room, antique gold for restrained accents.
- **Typography:** Cormorant Garamond for expressive editorial headings; DM Sans for navigation, controls and body copy.
- **Motion:** short fades, small vertical reveals and image hover zoom. Avoid scroll hijacking, aggressive parallax and motion-heavy checkout UI.
- **3D:** Blender assets are intentionally not in the first implementation. Add a compressed campaign asset only if it serves a real storytelling purpose and passes mobile performance checks.

## Phase 1 boundaries
Customer pages are built with local seed data. UI state (bag and wishlist) is in-memory and resets on refresh. No real authentication, payment, stock reservation or order persistence exists yet. Admin metrics are clearly preview data.

## Planned backend boundary
Phase 2 introduces NestJS REST endpoints and PostgreSQL as source of truth. Storefront components should consume typed API contracts rather than coupling directly to persistence. Phase 3 introduces payment and checkout flows; Phase 4 introduces real-time operational updates.

## Accessibility/performance notes
Semantic landmarks, labels on icon-only buttons, visible focus styles, responsive grids and reduced-motion-friendly transitions are used. Product images currently use remote image URLs and should be replaced by approved, optimized assets before launch.
