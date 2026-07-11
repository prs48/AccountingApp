# Accounting Operations ERP (AO ERP)

# 03_DESIGN_SYSTEM.md

**Version:** 2.0.0
**Status:** Active

---

# Purpose

The Design System defines the visual language of Accounting Operations ERP.

Every page, module, component, and future feature must follow these guidelines to ensure a consistent, professional, and maintainable user experience.

The design philosophy is inspired by modern SaaS applications such as:

* Zoho Books
* Microsoft Dynamics 365
* Oracle NetSuite
* Stripe Dashboard
* GitHub
* Linear

The objective is clarity, consistency, accessibility, and speed.

---

# Design Principles

Every screen should be:

* Clean
* Minimal
* Consistent
* Responsive
* Accessible
* Keyboard Friendly

Avoid unnecessary visual clutter.

Whitespace is preferred over crowded layouts.

---

# Color Palette

## Primary

Used for:

* Primary buttons
* Active navigation
* Links
* Important actions

```text id="2m1b8k"
Primary
Primary Hover
Primary Light
```

---

## Semantic Colors

### Success

* Payments
* Completed
* Active

### Warning

* Pending
* Draft
* Low Stock

### Danger

* Delete
* Overdue
* Cancelled

### Info

* Notifications
* Information

---

## Neutral Colors

Background

Surface

Card

Border

Muted Text

Primary Text

Secondary Text

All colors must come from theme.css variables.

Never hardcode colors inside module CSS.

---

# Typography

Primary Font

Inter

Fallback

System UI

Segoe UI

Roboto

Sans-serif

---

## Font Sizes

Heading 1

Heading 2

Heading 3

Heading 4

Body

Small

Caption

All typography should use theme variables.

---

# Spacing System

Use a consistent spacing scale.

Example

```text id="7g1qny"
XS

SM

MD

LG

XL

2XL
```

Never use random margins or padding.

Spacing must always use theme variables.

---

# Border Radius

Small

Medium

Large

Extra Large

Cards, buttons, inputs, modals, and drawers should use the shared radius tokens.

---

# Shadows

Small

Medium

Large

Extra Large

Only theme.css defines shadows.

---

# Elevation

Level 0

Page Background

Level 1

Cards

Level 2

Dropdowns

Level 3

Drawers

Level 4

Modals

---

# Icons

Preferred Library

Lucide Icons

Rules

Icons should always accompany important actions.

Examples

New

Edit

Delete

Print

Download

Upload

Search

Settings

Profile

---

# Buttons

Primary

Main action on a page.

Secondary

Supporting actions.

Outline

Less important actions.

Danger

Destructive actions.

Icon Button

Toolbar actions.

Rules

Every page should have only one primary action.

Example

New Invoice

New Customer

New Item

---

# Cards

Cards are the primary information container.

Structure

Header

Body

Footer

Cards should always have:

* Consistent padding
* Shared border radius
* Shared shadow

---

# KPI Cards

Used for dashboards and summaries.

Structure

Icon

Label

Value

Trend (optional)

Comparison (optional)

---

# Tables

Every table must support:

Search

Sorting

Pagination

Sticky Header

Hover State

Responsive Layout

Bulk Selection (where applicable)

Tables should not have unique styling per module.

Use the shared table system.

---

# Forms

Every form should follow the same layout.

Structure

Section Title

Fields

Validation

Actions

Rules

Group related fields.

Do not create long, unstructured forms.

---

# Inputs

Shared styles for:

Text

Number

Date

Select

Textarea

Checkbox

Radio

Disabled

Readonly

---

# Drawers

Drawers are preferred over navigating to new pages for viewing details.

Examples

Customer Details

Item Details

Invoice Summary

---

# Modals

Use modals only for:

Create

Confirm

Delete

Quick Edit

Avoid placing complex workflows inside modals.

---

# Badges

Standard badge types:

Primary

Success

Warning

Danger

Info

Neutral

Never create module-specific badge styles.

---

# Alerts

Types

Information

Success

Warning

Danger

Alerts should be dismissible where appropriate.

---

# Empty States

Every module must provide an empty state.

Include:

Illustration (optional)

Title

Description

Primary Action

Example

"No Customers Found"

Create your first customer to get started.

---

# Loading States

Every page should display loading feedback.

Preferred order:

Skeleton

Spinner

Loading Text

Avoid blank screens.

---

# Toast Notifications

Success

Error

Warning

Information

Toasts replace browser alert() dialogs.

---

# Navigation

Sidebar

Persistent

Collapsible (future)

Grouped by module

Topbar

Search

Notifications

Profile

Current Company

Financial Year

---

# Page Structure

Every page should contain:

Page Title

Breadcrumb

Primary Action

Toolbar

Content Area

Footer

Maintain the same structure across all modules.

---

# Responsive Design

Desktop First

Tablet Supported

Mobile Friendly

No horizontal scrolling unless required for data tables.

---

# Accessibility

Keyboard Navigation

Visible Focus States

ARIA Labels where appropriate

Readable Contrast

Meaningful Icons

---

# Animations

Animations should be subtle.

Allowed

Fade

Slide

Scale

Hover Lift

Avoid excessive motion.

---

# Theme Support

The design system should support:

Light Theme

Dark Theme (future)

No module should hardcode colors.

Always use theme variables.

---

# Component Ownership

theme.css

Colors

Typography

Spacing

Shadows

layout.css

Application Layout

Sidebar

Topbar

Footer

components.css

Buttons

Cards

Badges

Alerts

forms.css

Inputs

Validation

Layouts

tables.css

ERP Tables

Pagination

Sorting

utilities.css

Reusable Helper Classes

---

# Final Principle

A user should never feel like they have moved to a different application when navigating between modules.

Every screen should feel like part of one unified ERP platform.
