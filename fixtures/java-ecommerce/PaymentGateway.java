package com.ecommerce;

public class PaymentGateway {
    private final String provider;

    public PaymentGateway(String provider) {
        this.provider = provider;
    }

    public boolean charge(String orderId) {
        return orderId != null && !orderId.isBlank() && provider != null;
    }

    public String getProvider() {
        return provider;
    }
}
