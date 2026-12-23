package com.ecommerce;

public class OrderProcessor implements PaymentHandler, NotificationService, AuditLoggable {
    private PaymentGateway paymentGateway;

    public OrderProcessor(PaymentGateway paymentGateway) {
        this.paymentGateway = paymentGateway;
    }

    public boolean validateOrder() {
        return paymentGateway != null;
    }

    @Override
    public boolean processPayment(String orderId) {
        if (!validateOrder()) {
            return false;
        }
        boolean charged = paymentGateway.charge(orderId);
        if (charged) {
            logAudit("PAYMENT_PROCESSED:" + orderId);
            sendConfirmation("customer", "Order " + orderId + " confirmed");
        }
        return charged;
    }

    @Override
    public void sendConfirmation(String user, String msg) {
        System.out.println("To " + user + ": " + msg);
    }

    @Override
    public void logAudit(String action) {
        System.out.println("[AUDIT] " + action);
    }
}
