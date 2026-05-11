# Shipment Status Simulator (Salesforce LWC)

A Case-record Lightning Web Component that simulates carrier tracking interactions (DHL/UPS/Rhenus/generic), shows staged API-like progress, and renders a scenario-specific summary.

## What is included

- LWC: `shipmentStatusSimulator`
- Apex: `ShipmentSimulatorController` + test class
- Case custom field: `Shipment_Tracking_Number__c`
- Optional profile metadata for Admin FLS on the tracking field

## Quick deploy

```bash
cd "/Users/flindner/VS Code Projects/Shipment Simulator"
sf project deploy start --source-dir force-app --target-org YOUR_ORG_ALIAS
```

Or via manifest:

```bash
sf project deploy start --manifest manifest/package.xml --target-org YOUR_ORG_ALIAS
```

## App Builder setup

1. Open **Lightning App Builder** for a **Case record page**.
2. Add **Shipment Status Simulator**.
3. Configure properties (scenario, carrier, logo, delay reason, email action name, etc.).
4. Save and activate the page.

## Prerequisites / notes

- The Case quick action should be available as `Case.SendEmail` (or set `Email quick action API name` on the component).
- If email quick action navigation fails, the component supports a mail app fallback (`mailto`) when carrier email is set.
- Ensure users have FLS for `Case.Shipment_Tracking_Number__c` (Admin included via metadata in this repo).

## Distribution options

### Option A (recommended internal): source deploy

Share this repo + deploy command above.

### Option B: Metadata API zip

```bash
sf project convert source --root-dir force-app --output-dir build/mdapi
```

Then zip `build/mdapi` contents (with `package.xml` at zip root) for Workbench/CI consumers.

### Option C: Easy install URL

Salesforce CLI currently supports creating **managed/unlocked (2GP)** packages, not first-gen unmanaged package uploads.

- If you need a click-to-install URL from CLI, use an **unlocked package**.
- If you specifically need **unmanaged**, create/upload it in Salesforce UI (Package Manager), then share the generated install URL.

## Current package release

- Package name: `ShipmentSimulatorUnlocked`
- Package2 Id: `0HoKB000000Gmb20AC`
- Version: `0.1.0.1`
- Subscriber Package Version Id: `04tKB000000xZJUYA2`

Install URL (production/trial orgs):

- [https://login.salesforce.com/packaging/installPackage.apexp?p0=04tKB000000xZJUYA2](https://login.salesforce.com/packaging/installPackage.apexp?p0=04tKB000000xZJUYA2)

Install URL (sandbox orgs):

- [https://test.salesforce.com/packaging/installPackage.apexp?p0=04tKB000000xZJUYA2](https://test.salesforce.com/packaging/installPackage.apexp?p0=04tKB000000xZJUYA2)

