package com.ecommerce;

/**
 * Express processor — supports priority (€) fulfillment.
 */
public class ExpressOrderProcessor extends OrderProcessor {
    private final boolean priorityShipping;

    public ExpressOrderProcessor(PaymentGateway paymentGateway, boolean priorityShipping) {
        super(paymentGateway);
        this.priorityShipping = priorityShipping;
    }

    /**
     * Processes payment with priority handling.
     */
    @Override
    public boolean processPayment(String orderId) {
        if (priorityShipping) {
            logAudit("EXPRESS:" + orderId);
        }
        return super.processPayment(orderId);
    }
}
