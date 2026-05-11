@IsTest
private class ShipmentSimulatorControllerTest {
    @IsTest
    static void getContext_withContact_populatesAddressAndTracking() {
        Account acct = new Account(Name = 'Acme');
        insert acct;

        Contact ct = new Contact(
            LastName = 'River',
            AccountId = acct.Id,
            MailingStreet = 'Test Street 1',
            MailingCity = 'Berlin',
            MailingPostalCode = '10115',
            MailingCountry = 'Germany'
        );
        insert ct;

        Case c = new Case(Subject = 'Shipment test', Status = 'New', ContactId = ct.Id, Shipment_Tracking_Number__c = '1Z999AA10123456784');
        insert c;

        Test.startTest();
        ShipmentSimulatorController.SimulatorContext ctx = ShipmentSimulatorController.getContext(c.Id);
        Test.stopTest();

        System.assertEquals('1Z999AA10123456784', ctx.trackingNumber);
        System.assertEquals(true, ctx.hasContact);
        System.assert(ctx.destinationAddress.contains('Berlin'));
        System.assert(ctx.destinationAddress.contains('Germany'));
        System.assertEquals('Shipment test', ctx.caseSubject);
        System.assertNotEquals(null, ctx.caseCreatedMillis);
        System.assert(String.isNotBlank(ctx.caseNumber));
    }

    @IsTest
    static void getContext_withoutContact_returnsEmptyAddress() {
        Case c = new Case(Subject = 'No contact', Status = 'New');
        insert c;

        Test.startTest();
        ShipmentSimulatorController.SimulatorContext ctx = ShipmentSimulatorController.getContext(c.Id);
        Test.stopTest();

        System.assertEquals(false, ctx.hasContact);
        System.assertEquals('', ctx.destinationAddress);
        System.assertNotEquals(null, ctx.caseCreatedMillis);
    }

    @IsTest
    static void getContext_nullId_returnsEmpty() {
        Test.startTest();
        ShipmentSimulatorController.SimulatorContext ctx = ShipmentSimulatorController.getContext(null);
        Test.stopTest();

        System.assertEquals(false, ctx.hasContact);
        System.assertEquals('', ctx.destinationAddress);
    }
}
