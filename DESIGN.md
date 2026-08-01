---
name: Homie
description: A restrained evidence-first interface for rental decisions.
colors:
  forest-ink: "#10261C"
  homie-green: "#176B4D"
  homie-green-hover: "#12553D"
  mineral-canvas: "#F3F6F4"
  paper-white: "#FFFFFF"
  sage-panel: "#E4ECE7"
  border-line: "#CFD9D2"
  muted-text: "#65756C"
  verify-amber: "#B87322"
  verify-surface: "#FFF4E3"
  error-red: "#A94334"
  error-surface: "#FFF0EC"
typography:
  display:
    fontFamily: "ui-sans-serif, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "2rem"
    fontWeight: 650
    lineHeight: 1.15
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "ui-sans-serif, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 650
    lineHeight: 1.3
  body:
    fontFamily: "ui-sans-serif, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "ui-sans-serif, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 650
    lineHeight: 1.35
    letterSpacing: "0.02em"
  compact:
    fontFamily: "ui-sans-serif, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
  micro:
    fontFamily: "ui-sans-serif, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 650
    lineHeight: 1.4
rounded:
  sm: "8px"
  control: "10px"
  md: "12px"
  lg: "16px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.homie-green}"
    textColor: "{colors.paper-white}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  button-primary-hover:
    backgroundColor: "{colors.homie-green-hover}"
    textColor: "{colors.paper-white}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  button-secondary:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.homie-green}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
  input:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.forest-ink}"
    rounded: "{rounded.md}"
    padding: "12px 14px"
---

# Design System: Homie

## Overview

**Creative North Star: "The Evidence Desk"**

Homie should feel like a calm, well-organized decision desk: conversation arrives on one side, verified facts and trade-offs settle into place on the other. The interface is restrained but not timid. Its personality comes from precise information choreography, Singapore-green accents, and the visible distinction between known, inferred, and unknown facts.

The system rejects generic AI-chat softness: no decorative glass, oversized pill fields, cream gradients, or nested cards that make every element equally important. Product state and evidence create the visual interest.

**Key Characteristics:**

- Evidence carries more visual weight than AI prose.
- Flat, ruled surfaces establish order; elevation appears only for active layers.
- Green means action or current selection, amber means verify, red means failure.
- Density is purposeful and remains readable on mobile.

## Colors

The palette combines mineral neutrals with one controlled Singapore-green action color and explicit semantic colors for verification and failure.

### Primary

- **Homie Green:** Primary actions, current selections, active constraints, and trusted match evidence.
- **Forest Ink:** Primary text, structural headings, and high-contrast data.

### Secondary

- **Verify Amber:** Facts that require confirmation, caveats, and trade-off decisions.
- **Error Red:** Request failures and destructive-state warnings only.

### Neutral

- **Mineral Canvas:** Application background.
- **Paper White:** Primary reading and working surfaces.
- **Sage Panel:** Secondary work areas and selected-row backgrounds.
- **Border Line:** Dividers, input boundaries, and structural rules.
- **Muted Text:** Secondary labels and supporting copy.

**The Evidence Color Rule.** Green may never hide uncertainty. Anything unknown or requiring verification uses explicit language plus its semantic treatment.

## Typography

**Display Font:** System UI sans stack  
**Body Font:** System UI sans stack  

**Character:** Familiar, compact, and highly legible. One workhorse family keeps the product focused on decisions rather than decorative branding.

### Hierarchy

- **Display** (650, 32px, 1.15): One product-level statement in the initial workspace only.
- **Headline** (650, 20px, 1.3): Panel titles and selected-listing titles.
- **Title** (600, 16px, 1.4): Shortlist rows and message summaries.
- **Body** (400, 15px, 1.6): Conversation and explanatory content, kept near 70 characters per line.
- **Conversational** (400, 14px, 1.6): Message text in the constrained conversation rail.
- **Compact** (400, 13px, 1.5): Dense evidence values and supporting product copy.
- **Label** (650, 12px, 0.02em): Field names, state labels, and compact controls; sentence case by default.
- **Micro** (650, 11px, 1.4): IDs, ranks, and short metadata only; never used for essential instructions.

**The Data First Rule.** Rent, dates, match values, and counts use tabular numerals and may outrank surrounding copy by weight, never by decorative type.

## Layout

The system uses fixed-density product typography and a four-point spacing foundation. Major regions are separated by persistent rules or tonal changes, not by wrapping every section in a card.

Desktop layouts may use a task rail beside a larger working surface. Tablet layouts collapse secondary context before reducing core task width. Mobile layouts switch between task views instead of stacking every desktop panel into one long page.

On desktop, the conversation rail and evidence desk are separated by a user-adjustable divider. The conversation rail defaults to roughly 28% of the workspace, remains between 320px and 680px, and may never consume more than 42% of the available width. This preserves a readable conversation measure while keeping the evidence desk visually dominant. The divider supports pointer, touch, and keyboard adjustment; mobile views do not expose it.

## Elevation & Depth

The system is flat by default. Tonal layering and one-pixel rules create structure. Soft shadows are reserved for the composer, floating mobile sheets, and the currently lifted decision layer.

**The Flat-by-Default Rule.** Resting cards and panels do not cast independent shadows. If everything floats, nothing is active.

## Shapes

Corners are gently structured rather than pill-like: 8px for compact controls, 10px for dense action controls, 12px for inputs and rows, and 16px for major surfaces. Circular forms are reserved for status dots, avatars, and genuinely radial data.

Full pills are used only for short status indicators or removable constraints. Large containers do not exceed the large radius.

## Components

### Buttons

- **Shape:** Structured medium corners (12px), minimum 44px touch height.
- **Primary:** Homie Green with white text; one clear primary action per region.
- **Hover / Focus:** Darker green on hover and a visible two-layer focus treatment.
- **Secondary:** White or transparent with a structural border; never a low-contrast gray action.

### Chips

- **Style:** Compact removable constraints with sentence-case labels.
- **State:** Green-tinted for active hard requirements, neutral for preferences, amber for proposed relaxations.

### Cards / Containers

- **Corner Style:** 12–16px.
- **Background:** Paper White or Sage Panel.
- **Shadow Strategy:** Flat at rest.
- **Border:** One-pixel Border Line when separation is needed.
- **Internal Padding:** 16–24px according to density.

### Inputs / Fields

- **Style:** White field, one-pixel boundary, 12px corners.
- **Focus:** Green boundary plus an external focus ring.
- **Error / Disabled:** Error language is always visible; disabled state retains readable contrast.

### Navigation

Workspace navigation uses compact text labels and one consistent selected treatment. On mobile, Chat, Results, and Brief are standard tab-like controls with visible counts when new results arrive.

### Evidence Sheet

Verified facts, fit reasons, and caveats are separate semantic sections. “Unknown” is a first-class value. Match quality always includes a text label; the numeric score is supporting evidence, not the headline.

## Do's and Don'ts

### Do:

- **Do** make requirement changes immediately visible.
- **Do** separate verified facts, recommendation reasoning, and unknown information.
- **Do** use skeletons shaped like the content that is loading.
- **Do** preserve standard keyboard and touch affordances.
- **Do** use whitespace and rules before introducing another container.

### Don't:

- **Don't** place full recommendation cards inside long AI message bubbles.
- **Don't** use horizontal card carousels as the primary comparison experience.
- **Don't** use color as the only state signal.
- **Don't** show implementation revisions such as `v1` as user-facing product value.
- **Don't** fabricate listing photography, exact commute claims, or unavailable facts.
