# Accounting Operations ERP (AO ERP)

# 04_COMPONENT_LIBRARY.md

**Version:** 2.0.0
**Status:** Active

---

# Purpose

This document defines all reusable UI components used throughout the ERP.

Every module must use these shared components instead of creating custom implementations.

The objective is:

* Consistency
* Reusability
* Maintainability
* Faster Development

---

# Component Categories

The ERP uses the following component groups:

* Layout
* Navigation
* Buttons
* Cards
* Forms
* Tables
* Feedback
* Overlays
* Data Display
* Charts
* Utility Components

---

# Layout Components

## App Shell

Purpose

Provides the overall application layout.

Contains

* Sidebar
* Topbar
* Main Content
* Footer

Every page uses App Shell.

---

## Sidebar

Contains

* Logo
* Navigation
* Module Groups
* Collapse Button (Future)

Rules

Always visible on desktop.

Collapsible on tablet/mobile.

---

## Topbar

Contains

* Page Title
* Global Search
* Notifications
* User Profile
* Company Selector (Future)
* Financial Year

---

## Page Header

Contains

* Title
* Breadcrumb
* Primary Action
* Secondary Actions

---

# Navigation Components

## Breadcrumb

Displays current location.

Example

Dashboard

>

Sales

>

Invoices

---

## Module Navigation

Groups pages by module.

Examples

Sales

Inventory

Finance

Reports

Settings

---

# Button Components

Supported Types

* Primary
* Secondary
* Outline
* Danger
* Ghost
* Icon

Supported Sizes

* Small
* Medium
* Large

Rules

Each page should have only one primary action.

---

# Card Components

## Standard Card

Structure

Header

Body

Footer

---

## KPI Card

Contains

Icon

Label

Value

Trend

Comparison

---

## Information Card

Displays grouped information.

Example

Customer Details

Item Details

Payment Information

---

# Form Components

## Form Section

Groups related fields.

Examples

Basic Information

Billing

Shipping

Tax Information

---

## Input Components

Text

Number

Date

Select

Textarea

Checkbox

Radio

File Upload

Search Input

---

## Validation

Inline validation only.

Never use browser alerts.

---

# Table Components

ERP Table

Supports

Search

Sorting

Pagination

Sticky Header

Bulk Selection

Responsive Layout

Row Actions

---

## Toolbar

Contains

Search

Filters

Export

Import

Primary Action

---

## Pagination

Shared pagination component.

Used across every table.

---

# Feedback Components

## Toast

Types

Success

Error

Warning

Information

---

## Alert

Information

Success

Warning

Danger

---

## Loading Spinner

Used for small loading operations.

---

## Skeleton Loader

Preferred loading indicator.

---

## Empty State

Contains

Illustration

Title

Description

Primary Action

---

# Overlay Components

## Modal

Used for

Create

Edit

Delete Confirmation

Quick Forms

Avoid long workflows.

---

## Drawer

Preferred for viewing details.

Examples

Customer

Item

Invoice

Payment

---

## Confirmation Dialog

Used before destructive actions.

Delete

Cancel

Reset

---

# Data Display Components

## Badge

Types

Primary

Success

Warning

Danger

Info

Neutral

---

## Avatar

Used for

Customers

Users

Employees

Suppliers

Fallback

Initials

---

## Timeline

Displays chronological activity.

Examples

Invoice Created

Payment Received

Stock Updated

---

## Progress Bar

Used for

Credit Utilization

Storage Usage

Task Progress

---

## Status Indicator

Standard Statuses

Active

Inactive

Draft

Pending

Approved

Completed

Cancelled

Paid

Overdue

Returned

---

# Search Components

## Global Search

Accessible from top navigation.

Searches

Customers

Invoices

Items

Orders

Payments

---

## Table Search

Searches only within the current module.

---

# Filter Components

Standard filters

Status

Date Range

Customer

Supplier

Category

Warehouse

Financial Year

---

# Charts

Supported

Line

Bar

Pie

Doughnut

Area

Chart.js is the standard chart library.

---

# File Components

Upload

Download

Preview

Attachment List

---

# Notification Components

Notification Bell

Notification Drawer

Unread Badge

Future Support

Real-time Notifications

---

# Utility Components

Divider

Tooltip

Chip

Tag

Dropdown

Accordion

Tabs

Stepper

---

# Reuse Rules

Never duplicate a component.

If a component already exists,

reuse it.

If a variation is needed,

extend the existing component.

Never create module-specific versions of shared components.

---

# Component Ownership

components.css

Buttons

Cards

Badges

Alerts

Progress

Tabs

forms.css

Inputs

Validation

Form Layout

tables.css

ERP Tables

Pagination

Sorting

layout.css

Sidebar

Topbar

Shell

theme.css

Colors

Typography

Spacing

utilities.css

Helper Classes

---

# Naming Convention

Component names should be generic.

Examples

Button

Card

Drawer

Modal

Badge

Avatar

Timeline

Avoid names like

InvoiceButton

CustomerCard

DashboardDrawer

Shared components must remain reusable.

---

# Future Components

The following components are planned:

Kanban Board

Calendar

Command Palette

Activity Feed

Chat Panel

Workflow Stepper

Dashboard Widgets

Permission Matrix

Audit Viewer

These components should follow the same design principles.

---

# Guiding Principle

Build once.

Reuse everywhere.

Every shared component reduces maintenance effort and improves consistency across the ERP.
