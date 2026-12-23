package com.ecommerce;

public class PaymentGateway {
    private final String provider;
    private BankClient bankClient;

    public PaymentGateway(String provider) {
        this.provider = provider;
    }

    public PaymentGateway(String provider, BankClient bankClient) {
        this.provider = provider;
        this.bankClient = bankClient;
    }

    public boolean charge(String orderId) {
        boolean ready = orderId != null && !orderId.isBlank() && provider != null;
        return ready && (bankClient == null || bankClient.authorize(orderId));
    }

    public String getProvider() {
        return provider;
    }
}
