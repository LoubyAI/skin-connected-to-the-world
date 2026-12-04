---
name: accessibility
description: Use whenever you build or change UI.
---

# Accessibility Skill

Use this skill every time you create or edit UI so the interface works for more people, including keyboard users and screen reader users.

## Core approach

Build accessible UI by default, not as a later add-on. Start with semantic structure and clear labeling before visual polish.

## Required rules

- Prefer native HTML elements, including `button`, `a`, `label`, `dialog` and `nav`.
- Every interactive control must have an accessible name.
- Keyboard users must have visible focus indicators.
- Dialogs must move focus inside, support Escape and restore focus when closed.
- Form errors must be displayed visibly and announced accessibly.
- Use meaningful alt text for informative images and `alt=""` for decorative images.
- Interactive targets should be at least 24 by 24 CSS pixels.
- Follow all accessibility decisions documented in `spec.md`.

## Practical checklist

When building or changing UI, quickly check:

1. **Structure first**
   - Use semantic landmarks and headings in a logical order.
   - Prefer native controls before custom components.

2. **Names and labels**
   - Buttons, links, inputs, icon-only actions, and dialog controls all need clear accessible names.
   - Every form field should have a visible label.

3. **Keyboard behavior**
   - Tab order should follow the visual and task order.
   - Focus must always be visible.
   - No keyboard trap unless intentionally inside a modal dialog.

4. **Dialogs**
   - On open, move focus into the dialog.
   - Support closing with Escape and a visible close control.
   - On close, return focus to the opener.

5. **Forms and feedback**
   - Show errors next to the related fields.
   - Expose error state programmatically (for example with `aria-invalid` and linked descriptions where needed).
   - Announce success and error messages in an accessible way.

6. **Images and targets**
   - Informative images: meaningful alt text.
   - Decorative images: empty alt text.
   - Ensure interactive targets are at least 24×24 CSS pixels.

## Tone for implementation

Keep decisions simple, explicit, and testable. If unsure, choose the more semantic and keyboard-friendly option.

When you are done, run the tests and fix what fails.
