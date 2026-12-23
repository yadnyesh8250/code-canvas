package com.ecommerce;

public interface PaymentHandler {
    boolean processPayment(String orderId);
}
