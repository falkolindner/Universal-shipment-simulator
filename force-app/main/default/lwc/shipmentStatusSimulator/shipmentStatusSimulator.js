import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { encodeDefaultFieldValues } from 'lightning/pageReferenceUtils';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getContext from '@salesforce/apex/ShipmentSimulatorController.getContext';

const SCENARIO_KEYS = {
    DELAYED: 'DELAYED',
    LOST: 'LOST',
    IN_TRANSIT: 'IN_TRANSIT',
    DELIVERED: 'DELIVERED',
    CUSTOMS_HOLD: 'CUSTOMS_HOLD'
};

const DELAY_REASON_LABELS = {
    STRIKE: 'Strike or industrial action',
    LABOR_DISPUTE: 'Labor dispute',
    TRAFFIC: 'Traffic or road disruption',
    WEATHER: 'Severe weather',
    SORTATION_BACKLOG: 'Hub sortation backlog',
    CUSTOMS_DELAY: 'Customs or documentation delay',
    WRONG_ADDRESS: 'Address issue / recipient unavailable',
    EQUIPMENT_FAILURE: 'Equipment or vehicle issue',
    HIGH_VOLUME: 'Peak season / volume surge',
    OTHER: 'Other (see notes)'
};

const SCENARIO_UI = {
    [SCENARIO_KEYS.DELAYED]: {
        headline: 'Delivery delayed',
        subline: 'The carrier reported a service disruption. Expect an updated delivery window.',
        badgeLabel: 'Delayed',
        badgeVariant: 'warning',
        iconName: 'utility:warning',
        panelModifier: 'delayed'
    },
    [SCENARIO_KEYS.LOST]: {
        headline: 'Shipment exception',
        subline: 'Tracking shows no consistent scan path. Request a formal carrier investigation.',
        badgeLabel: 'Exception',
        badgeVariant: 'error',
        iconName: 'utility:error',
        panelModifier: 'lost'
    },
    [SCENARIO_KEYS.IN_TRANSIT]: {
        headline: 'In transit',
        subline: 'Your shipment is moving through the carrier network toward the destination.',
        badgeLabel: 'In transit',
        badgeVariant: 'info',
        iconName: 'utility:sync',
        panelModifier: 'in_transit'
    },
    [SCENARIO_KEYS.DELIVERED]: {
        headline: 'Delivered',
        subline: 'The carrier confirms delivery at the destination address.',
        badgeLabel: 'Delivered',
        badgeVariant: 'success',
        iconName: 'utility:success',
        panelModifier: 'delivered'
    },
    [SCENARIO_KEYS.CUSTOMS_HOLD]: {
        headline: 'Held at customs',
        subline: 'Clearance is pending. Additional paperwork or duties may apply.',
        badgeLabel: 'Customs',
        badgeVariant: 'warning',
        iconName: 'utility:lock',
        panelModifier: 'customs'
    }
};

const DAY_MS = 86400000;

export default class ShipmentStatusSimulator extends NavigationMixin(LightningElement) {
    @api recordId;

    @api scenario = SCENARIO_KEYS.IN_TRANSIT;
    @api carrierName = 'DHL';
    @api originLabel = 'Origin hub';
    @api originCity = 'Leipzig';
    @api stepDelayMs = '650';
    @api logoPreset = 'DHL';
    @api logoUrl = '';
    @api demoTrackingNumber = '';

    @api delayReasonCategory = 'TRAFFIC';
    @api delayReasonDetail = '';
    @api carrierInvestigationEmail = '';
    @api emailQuickActionApiName = 'Case.SendEmail';
    @api useMailtoFallback;
    @api summaryEtaOverride = '';
    @api summaryDeliveredAtOverride = '';
    @api transitHubName = '';
    @api customsReferenceOverride = '';

    contextLoadError;
    _context;

    phase = 'idle';
    displayedSteps = [];
    _timeoutIds = [];
    _prefersReducedMotion = false;
    _summaryCompletedAt = null;

    @wire(getContext, { caseId: '$recordId' })
    wiredSimulatorContext({ data, error }) {
        if (data) {
            this._context = data;
            this.contextLoadError = undefined;
        } else if (error) {
            this.contextLoadError = error;
            this._context = undefined;
        }
    }

    connectedCallback() {
        if (typeof window !== 'undefined' && window.matchMedia) {
            this._prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        }
    }

    disconnectedCallback() {
        this._clearTimers();
    }

    get destinationLabel() {
        if (this.contextLoadError) {
            return 'Address not available.';
        }
        if (!this._context) {
            return 'Loading destination…';
        }
        const addr = this._context.destinationAddress;
        if (addr && String(addr).trim()) {
            return String(addr).trim();
        }
        if (this._context.hasContact === false) {
            return 'Address not available (link a Contact on this Case).';
        }
        return 'Mailing address not populated on Contact.';
    }

    get originDisplay() {
        const city = this.originCity ? ` (${this.originCity})` : '';
        return `${this.originLabel}${city}`;
    }

    get rawCaseTracking() {
        if (!this._context || this._context.trackingNumber == null) {
            return '';
        }
        return String(this._context.trackingNumber);
    }

    get effectiveTrackingNumber() {
        const fromCase = this.rawCaseTracking;
        if (fromCase && String(fromCase).trim()) {
            return String(fromCase).trim();
        }
        if (this.demoTrackingNumber && String(this.demoTrackingNumber).trim()) {
            return String(this.demoTrackingNumber).trim();
        }
        const id = this.recordId || '000000000000000';
        const short = id.replace(/\W/g, '').slice(-6).toUpperCase() || '000000';
        return `SIM-${short}`;
    }

    get trackingIsSimulated() {
        const fromCase = this.rawCaseTracking;
        const hasCase = fromCase && String(fromCase).trim();
        const hasDemo = this.demoTrackingNumber && String(this.demoTrackingNumber).trim();
        return !hasCase && !hasDemo;
    }

    get presetUpper() {
        return (this.logoPreset || 'None').toUpperCase();
    }

    get showUrlLogo() {
        return Boolean(this.logoUrl && String(this.logoUrl).trim());
    }

    get showDhlLogo() {
        return !this.showUrlLogo && this.presetUpper === 'DHL';
    }

    get showUpsLogo() {
        return !this.showUrlLogo && this.presetUpper === 'UPS';
    }

    get showRhenusLogo() {
        return !this.showUrlLogo && this.presetUpper === 'RHENUS';
    }

    get showGenericLogo() {
        return !this.showUrlLogo && this.presetUpper === 'GENERIC';
    }

    get showLogo() {
        return (
            this.showUrlLogo ||
            this.showDhlLogo ||
            this.showUpsLogo ||
            this.showRhenusLogo ||
            this.showGenericLogo
        );
    }

    get urlLogoSrc() {
        return this.showUrlLogo ? String(this.logoUrl).trim() : '';
    }

    get scenarioConfig() {
        const key = SCENARIO_UI[this.scenario] ? this.scenario : SCENARIO_KEYS.IN_TRANSIT;
        return SCENARIO_UI[key];
    }

    get summaryPanelClass() {
        const mod = this.scenarioConfig.panelModifier || 'default';
        return `summary-panel summary-panel_${mod}`;
    }

    get caseNumberDisplay() {
        return this._context && this._context.caseNumber ? String(this._context.caseNumber) : '';
    }

    get caseSubjectDisplay() {
        return this._context && this._context.caseSubject ? String(this._context.caseSubject) : '';
    }

    get caseCreatedMillis() {
        return this._context && this._context.caseCreatedMillis != null ? this._context.caseCreatedMillis : null;
    }

    get delayReasonLabel() {
        const key = (this.delayReasonCategory || 'TRAFFIC').toUpperCase();
        return DELAY_REASON_LABELS[key] || key;
    }

    get delayReasonSecondary() {
        const d = this.delayReasonDetail && String(this.delayReasonDetail).trim();
        return d || '';
    }

    get showDelayReasonBlock() {
        return this.scenario === SCENARIO_KEYS.DELAYED;
    }

    get showContactCarrier() {
        return this.scenario === SCENARIO_KEYS.LOST && Boolean(this.recordId);
    }

    get hasCarrierEmail() {
        return Boolean(this.carrierInvestigationEmail && String(this.carrierInvestigationEmail).trim());
    }

    get useMailtoFallbackEnabled() {
        return _asBoolean(this.useMailtoFallback);
    }

    get showTransitHub() {
        return this.scenario === SCENARIO_KEYS.IN_TRANSIT && this.transitHubName && String(this.transitHubName).trim();
    }

    get showCustomsRef() {
        return (
            this.scenario === SCENARIO_KEYS.CUSTOMS_HOLD &&
            this.customsReferenceOverride &&
            String(this.customsReferenceOverride).trim()
        );
    }

    get etaRow() {
        const override = this.summaryEtaOverride && String(this.summaryEtaOverride).trim();
        if (override) {
            return { mode: 'text', text: override };
        }
        const now = this._summaryCompletedAt || Date.now();
        const sc = this.scenario;
        if (sc === SCENARIO_KEYS.DELIVERED) {
            return { mode: 'text', text: 'Not applicable (already delivered)' };
        }
        if (sc === SCENARIO_KEYS.DELAYED) {
            const extra = this._delayExtraDays();
            return { mode: 'date', value: now + (3 + extra) * DAY_MS };
        }
        if (sc === SCENARIO_KEYS.IN_TRANSIT) {
            return { mode: 'date', value: now + 2 * DAY_MS };
        }
        if (sc === SCENARIO_KEYS.CUSTOMS_HOLD) {
            return { mode: 'date', value: now + 7 * DAY_MS };
        }
        if (sc === SCENARIO_KEYS.LOST) {
            return { mode: 'text', text: 'Unavailable until investigation' };
        }
        return { mode: 'date', value: now + 2 * DAY_MS };
    }

    _delayExtraDays() {
        const cat = (this.delayReasonCategory || '').toUpperCase();
        if (cat === 'STRIKE' || cat === 'LABOR_DISPUTE') {
            return 4;
        }
        if (cat === 'CUSTOMS_DELAY' || cat === 'WEATHER') {
            return 2;
        }
        return 0;
    }

    get deliveredRow() {
        const sc = this.scenario;
        if (sc !== SCENARIO_KEYS.DELIVERED) {
            return null;
        }
        const override = this.summaryDeliveredAtOverride && String(this.summaryDeliveredAtOverride).trim();
        if (override) {
            return { mode: 'text', text: override };
        }
        const now = this._summaryCompletedAt || Date.now();
        return { mode: 'date', value: now - 36 * 60 * 60 * 1000 };
    }

    get lastUpdatedMillis() {
        return this._summaryCompletedAt;
    }

    get summaryRows() {
        const rows = [];
        const sc = this.scenario;

        rows.push(
            this._mkPillRow('svc', 'Carrier service status', this.scenarioConfig.badgeLabel, this.summaryBadgeClass)
        );

        rows.push(this._mkMonoRow('trk', 'Tracking number', this.effectiveTrackingNumber));

        if (this.caseNumberDisplay) {
            rows.push(this._mkTextRow('cas', 'Case', this.caseNumberDisplay));
        }

        if (this.caseSubjectDisplay) {
            rows.push(this._mkTextRow('sub', 'Case subject', this.caseSubjectDisplay));
        }

        if (this.caseCreatedMillis != null) {
            rows.push(this._mkDatetimeRow('start', 'Shipment window start', this.caseCreatedMillis));
        }

        if (sc === SCENARIO_KEYS.DELAYED && this.showDelayReasonBlock) {
            rows.push(this._mkTextRow('why', 'Delay reason', this.delayReasonLabel));
            if (this.delayReasonSecondary) {
                rows.push(this._mkTextRow('why2', 'Delay notes', this.delayReasonSecondary));
            }
        }

        if (this.showTransitHub) {
            rows.push(this._mkTextRow('hub', 'Current hub / region', String(this.transitHubName).trim()));
        }

        rows.push(this._makeRowFromEta(this.etaRow, sc));

        if (sc === SCENARIO_KEYS.DELIVERED && this.deliveredRow) {
            const dr = this.deliveredRow;
            if (dr.mode === 'date') {
                rows.push(this._mkDatetimeRow('del', 'Delivered at', dr.value));
            } else {
                rows.push(this._mkTextRow('del', 'Delivered at', dr.text));
            }
        }

        if (sc === SCENARIO_KEYS.LOST) {
            rows.push(
                this._mkTextRow('scan', 'Last carrier scan', 'Regional hub — no onward scan (simulated)')
            );
        }

        if (this.showCustomsRef) {
            rows.push(
                this._mkMonoRow('cref', 'Customs reference', String(this.customsReferenceOverride).trim())
            );
        }

        if (this.lastUpdatedMillis != null) {
            rows.push(this._mkDatetimeRow('lu', 'Status as of', this.lastUpdatedMillis));
        }

        return rows;
    }

    _makeRowFromEta(eta) {
        const label = 'Estimated arrival';
        if (eta.mode === 'date') {
            return this._mkDatetimeRow('eta', label, eta.value);
        }
        return this._mkTextRow('eta', label, eta.text);
    }

    _mkPillRow(id, label, pillText, pillClass) {
        return {
            id,
            label,
            isPill: true,
            pillText,
            pillClass,
            isDatetime: false,
            isMono: false,
            isPlain: false
        };
    }

    _mkMonoRow(id, label, text) {
        return {
            id,
            label,
            isPill: false,
            isDatetime: false,
            isMono: true,
            text,
            isPlain: false
        };
    }

    _mkTextRow(id, label, text) {
        return {
            id,
            label,
            isPill: false,
            isDatetime: false,
            isMono: false,
            isPlain: true,
            text
        };
    }

    _mkDatetimeRow(id, label, value) {
        return {
            id,
            label,
            isPill: false,
            isDatetime: true,
            value,
            isMono: false,
            isPlain: false
        };
    }

    get isRunning() {
        return this.phase === 'running';
    }

    get isSummary() {
        return this.phase === 'summary';
    }

    get requestButtonLabel() {
        return 'Request Shipment Status';
    }

    get summaryBadgeClass() {
        const v = this.scenarioConfig.badgeVariant;
        const map = {
            success: 'slds-badge slds-theme_success',
            warning: 'slds-badge slds-theme_warning',
            error: 'slds-badge slds-theme_error',
            info: 'slds-badge slds-theme_info'
        };
        return map[v] || 'slds-badge';
    }

    get delayMs() {
        let base = Number(this.stepDelayMs);
        if (Number.isNaN(base) || base < 0) {
            base = 650;
        }
        if (this._prefersReducedMotion) {
            return Math.max(0, Math.round(base / 4));
        }
        return base;
    }

    handleRequest() {
        if (this.isRunning) {
            return;
        }
        this._clearTimers();
        this.displayedSteps = [];
        this.phase = 'running';
        const tracking = this.effectiveTrackingNumber;
        const steps = this._buildSteps(tracking);
        let index = 0;
        const runNext = () => {
            if (index >= steps.length) {
                this._summaryCompletedAt = Date.now();
                this.phase = 'summary';
                return;
            }
            this.displayedSteps = [...this.displayedSteps, { id: `s-${index}`, text: steps[index] }];
            index += 1;
            const id = window.setTimeout(runNext, this.delayMs);
            this._timeoutIds.push(id);
        };
        runNext();
    }

    handleReset() {
        this._clearTimers();
        this.displayedSteps = [];
        this._summaryCompletedAt = null;
        this.phase = 'idle';
    }

    handleContactCarrier() {
        if (!this.recordId) {
            return;
        }
        const apiName = (this.emailQuickActionApiName && String(this.emailQuickActionApiName).trim()) || 'Case.SendEmail';
        const subject = `Investigation request — tracking ${this.effectiveTrackingNumber}`;
        const plainBody = this._buildInvestigationEmailBody();
        const htmlBody = plainBody
            .split('\n')
            .map((line) => (line ? _escapeHtml(line) : ''))
            .join('<br/>');

        // encodeDefaultFieldValues expects HtmlBody (camelCase), not HTMLBody. Include TextBody so plain-text
        // composers still receive the draft if the HTML tab does not prefill.
        const fieldPayload = {
            Subject: subject,
            HtmlBody: htmlBody,
            TextBody: plainBody,
            RelatedToId: this.recordId
        };
        const to = this.carrierInvestigationEmail && String(this.carrierInvestigationEmail).trim();
        if (to) {
            fieldPayload.ToAddress = to;
        }

        try {
            this[NavigationMixin.Navigate]({
                type: 'standard__quickAction',
                attributes: {
                    apiName
                },
                state: {
                    recordId: this.recordId,
                    defaultFieldValues: encodeDefaultFieldValues(fieldPayload)
                }
            }
            );
        } catch (error) {
            if (this.useMailtoFallbackEnabled && this._openMailtoFallback()) {
                return;
            }
            this._showEmailActionUnavailableToast();
        }
    }

    handleContactCarrierMailApp() {
        if (this._openMailtoFallback()) {
            return;
        }
        this._showEmailActionUnavailableToast();
    }

    _buildInvestigationEmailBody() {
        const lines = [
            'Hello,',
            '',
            'Please open a formal shipment investigation for the following:',
            '',
            `Tracking number: ${this.effectiveTrackingNumber}`,
            `Carrier (simulated): ${this.carrierName}`
        ];
        if (this.caseNumberDisplay) {
            lines.push(`Salesforce Case number: ${this.caseNumberDisplay}`);
        }
        if (this.caseSubjectDisplay) {
            lines.push(`Case subject: ${this.caseSubjectDisplay}`);
        }
        lines.push('', 'Thank you.');
        return lines.join('\n');
    }

    _buildSteps(tracking) {
        const masked = tracking.length > 24 ? `${tracking.slice(0, 12)}…${tracking.slice(-6)}` : tracking;
        const base = [
            'Authenticating with carrier API…',
            `Querying tracking ${masked}…`,
            'Parsing latest scan events and milestones…',
            'Comparing service level and destination SLA…'
        ];
        const cfg = this.scenarioConfig;
        base.push(`Result: ${cfg.headline} — ${cfg.badgeLabel}.`);
        return base;
    }

    _clearTimers() {
        this._timeoutIds.forEach((t) => window.clearTimeout(t));
        this._timeoutIds = [];
    }

    _openMailtoFallback() {
        if (!this.hasCarrierEmail) {
            return false;
        }
        const to = String(this.carrierInvestigationEmail).trim();
        const subject = `Investigation request — tracking ${this.effectiveTrackingNumber}`;
        const body = this._buildInvestigationEmailBody();
        const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        window.open(mailto, '_blank');
        return true;
    }

    _showEmailActionUnavailableToast() {
        this.dispatchEvent(
            new ShowToastEvent({
                title: 'Email action unavailable',
                message: 'Configure Case Send Email quick action or set carrier email fallback.',
                variant: 'warning'
            })
        );
    }
}

function _escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function _asBoolean(value) {
    if (value === undefined || value === null) {
        return true;
    }
    if (typeof value === 'boolean') {
        return value;
    }
    if (typeof value === 'string') {
        return value.toLowerCase() !== 'false';
    }
    return Boolean(value);
}
