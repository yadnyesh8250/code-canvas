package com.ecommerce;

public class BankClient {
    private final String endpoint;

    public BankClient(String endpoint) {
        this.endpoint = endpoint;
    }

    public boolean authorize(String orderId) {
        return endpoint != null && orderId != null && !orderId.isBlank();
    }
}
