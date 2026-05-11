public with sharing class ShipmentSimulatorController {
    public class SimulatorContext {
        @AuraEnabled
        public String trackingNumber { get; set; }
        @AuraEnabled
        public String destinationAddress { get; set; }
        @AuraEnabled
        public Boolean hasContact { get; set; }
        @AuraEnabled
        public String caseNumber { get; set; }
        @AuraEnabled
        public String caseSubject { get; set; }
        @AuraEnabled
        public Long caseCreatedMillis { get; set; }
    }

    @AuraEnabled(cacheable=true)
    public static SimulatorContext getContext(Id caseId) {
        SimulatorContext ctx = new SimulatorContext();
        ctx.hasContact = false;
        ctx.trackingNumber = '';
        ctx.destinationAddress = '';
        ctx.caseNumber = '';
        ctx.caseSubject = '';
        ctx.caseCreatedMillis = null;

        if (caseId == null) {
            return ctx;
        }

        List<Case> rows = [
            SELECT
                CaseNumber,
                Subject,
                CreatedDate,
                ContactId,
                Shipment_Tracking_Number__c,
                Contact.MailingStreet,
                Contact.MailingCity,
                Contact.MailingState,
                Contact.MailingPostalCode,
                Contact.MailingCountry
            FROM Case
            WHERE Id = :caseId
            WITH SECURITY_ENFORCED
            LIMIT 1
        ];

        if (rows.isEmpty()) {
            return ctx;
        }

        Case c = rows[0];
        ctx.trackingNumber = c.Shipment_Tracking_Number__c;
        ctx.hasContact = c.ContactId != null;
        ctx.caseNumber = c.CaseNumber;
        ctx.caseSubject = c.Subject;
        if (c.CreatedDate != null) {
            ctx.caseCreatedMillis = c.CreatedDate.getTime();
        }

        if (c.ContactId != null && c.Contact != null) {
            ctx.destinationAddress = formatMailingAddress(c.Contact);
        }

        return ctx;
    }

    private static String formatMailingAddress(Contact ct) {
        List<String> parts = new List<String>();
        if (String.isNotBlank(ct.MailingStreet)) {
            parts.add(ct.MailingStreet.trim());
        }

        List<String> cityParts = new List<String>();
        if (String.isNotBlank(ct.MailingCity)) {
            cityParts.add(ct.MailingCity.trim());
        }
        if (String.isNotBlank(ct.MailingState)) {
            cityParts.add(ct.MailingState.trim());
        }
        if (String.isNotBlank(ct.MailingPostalCode)) {
            cityParts.add(ct.MailingPostalCode.trim());
        }
        if (!cityParts.isEmpty()) {
            parts.add(String.join(cityParts, ', '));
        }

        if (String.isNotBlank(ct.MailingCountry)) {
            parts.add(ct.MailingCountry.trim());
        }

        if (parts.isEmpty()) {
            return '';
        }
        return String.join(parts, ' · ');
    }
}
