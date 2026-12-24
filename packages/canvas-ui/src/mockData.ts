import type { ERGraphData } from '@er-canvas/shared-types';

/**
 * Real parsed snapshot generated from /fixtures/java-ecommerce via @er-canvas/core-parser.
 * Used as the default offline fixture when CanvasBridge is not attached (e.g. vite dev).
 */
export const MOCK_ECOMMERCE_GRAPH: ERGraphData = {
  "nodes": [
    {
      "id": "com.ecommerce.AuditLoggable",
      "name": "AuditLoggable",
      "kind": "interface",
      "filePath": "fixtures/java-ecommerce/AuditLoggable.java",
      "range": {
        "startIndex": 24,
        "endIndex": 92,
        "startLine": 3,
        "endLine": 5
      },
      "implements": [],
      "fields": [],
      "compartments": [
        {
          "id": "com.ecommerce.AuditLoggable#compartment:own",
          "label": "Own Methods",
          "kind": "own",
          "methods": [
            {
              "id": "com.ecommerce.AuditLoggable#method:logAudit(String action)",
              "name": "logAudit",
              "signature": "void logAudit(String action)",
              "code": "void logAudit(String action);",
              "range": {
                "startIndex": 61,
                "endIndex": 90,
                "startLine": 4,
                "endLine": 4
              }
            }
          ]
        }
      ],
      "fileHash": "dcaa66e4694a0984f21b451ab2b5ab1d2acb660f403e73a7e2c6006c83d1560b"
    },
    {
      "id": "com.ecommerce.BankClient",
      "name": "BankClient",
      "kind": "class",
      "filePath": "fixtures/java-ecommerce/BankClient.java",
      "range": {
        "startIndex": 24,
        "endIndex": 296,
        "startLine": 3,
        "endLine": 13
      },
      "implements": [],
      "fields": [
        {
          "id": "com.ecommerce.BankClient#field:endpoint",
          "name": "endpoint",
          "type": "String",
          "visibility": "private",
          "code": "private final String endpoint;",
          "range": {
            "startIndex": 54,
            "endIndex": 84,
            "startLine": 4,
            "endLine": 4
          }
        }
      ],
      "compartments": [
        {
          "id": "com.ecommerce.BankClient#compartment:own",
          "label": "Own Methods",
          "kind": "own",
          "methods": [
            {
              "id": "com.ecommerce.BankClient#method:BankClient(String endpoint)",
              "name": "BankClient",
              "signature": "BankClient(String endpoint)",
              "code": "public BankClient(String endpoint) {\n        this.endpoint = endpoint;\n    }",
              "range": {
                "startIndex": 90,
                "endIndex": 166,
                "startLine": 6,
                "endLine": 8
              }
            },
            {
              "id": "com.ecommerce.BankClient#method:authorize(String orderId)",
              "name": "authorize",
              "signature": "boolean authorize(String orderId)",
              "code": "public boolean authorize(String orderId) {\n        return endpoint != null && orderId != null && !orderId.isBlank();\n    }",
              "range": {
                "startIndex": 172,
                "endIndex": 294,
                "startLine": 10,
                "endLine": 12
              }
            }
          ]
        }
      ],
      "fileHash": "2f99dc56a018950fb0caa238630f5adc7b259f94f459f15601fe19f5d4c4682f"
    },
    {
      "id": "com.ecommerce.ExpressOrderProcessor",
      "name": "ExpressOrderProcessor",
      "kind": "class",
      "filePath": "fixtures/java-ecommerce/ExpressOrderProcessor.java",
      "range": {
        "startIndex": 90,
        "endIndex": 645,
        "startLine": 6,
        "endLine": 24
      },
      "implements": [],
      "fields": [
        {
          "id": "com.ecommerce.ExpressOrderProcessor#field:priorityShipping",
          "name": "priorityShipping",
          "type": "boolean",
          "visibility": "private",
          "code": "private final boolean priorityShipping;",
          "range": {
            "startIndex": 154,
            "endIndex": 193,
            "startLine": 7,
            "endLine": 7
          }
        }
      ],
      "compartments": [
        {
          "id": "com.ecommerce.ExpressOrderProcessor#compartment:own",
          "label": "Own Methods",
          "kind": "own",
          "methods": [
            {
              "id": "com.ecommerce.ExpressOrderProcessor#method:ExpressOrderProcessor(PaymentGateway paymentGateway, boolean priorityShipping)",
              "name": "ExpressOrderProcessor",
              "signature": "ExpressOrderProcessor(PaymentGateway paymentGateway, boolean priorityShipping)",
              "code": "public ExpressOrderProcessor(PaymentGateway paymentGateway, boolean priorityShipping) {\n        super(paymentGateway);\n        this.priorityShipping = priorityShipping;\n    }",
              "range": {
                "startIndex": 199,
                "endIndex": 373,
                "startLine": 9,
                "endLine": 12
              }
            },
            {
              "id": "com.ecommerce.ExpressOrderProcessor#method:processPayment(String orderId)",
              "name": "processPayment",
              "signature": "boolean processPayment(String orderId)",
              "code": "@Override\n    public boolean processPayment(String orderId) {\n        if (priorityShipping) {\n            logAudit(\"EXPRESS:\" + orderId);\n        }\n        return super.processPayment(orderId);\n    }",
              "range": {
                "startIndex": 444,
                "endIndex": 643,
                "startLine": 17,
                "endLine": 23
              }
            }
          ]
        }
      ],
      "fileHash": "32180589857ba388593c13ac94feaf8cfb882de4189d226418757e307949da44",
      "extends": "OrderProcessor"
    },
    {
      "id": "com.ecommerce.NotificationService",
      "name": "NotificationService",
      "kind": "interface",
      "filePath": "fixtures/java-ecommerce/NotificationService.java",
      "range": {
        "startIndex": 24,
        "endIndex": 116,
        "startLine": 3,
        "endLine": 5
      },
      "implements": [],
      "fields": [],
      "compartments": [
        {
          "id": "com.ecommerce.NotificationService#compartment:own",
          "label": "Own Methods",
          "kind": "own",
          "methods": [
            {
              "id": "com.ecommerce.NotificationService#method:sendConfirmation(String user, String msg)",
              "name": "sendConfirmation",
              "signature": "void sendConfirmation(String user, String msg)",
              "code": "void sendConfirmation(String user, String msg);",
              "range": {
                "startIndex": 67,
                "endIndex": 114,
                "startLine": 4,
                "endLine": 4
              }
            }
          ]
        }
      ],
      "fileHash": "487e467e297fe7ef293a0313471f5f468647de71b5922ba99457551c8b278ca0"
    },
    {
      "id": "com.ecommerce.OrderProcessor",
      "name": "OrderProcessor",
      "kind": "class",
      "filePath": "fixtures/java-ecommerce/OrderProcessor.java",
      "range": {
        "startIndex": 24,
        "endIndex": 990,
        "startLine": 3,
        "endLine": 36
      },
      "implements": [
        "PaymentHandler",
        "NotificationService",
        "AuditLoggable"
      ],
      "fields": [
        {
          "id": "com.ecommerce.OrderProcessor#field:paymentGateway",
          "name": "paymentGateway",
          "type": "PaymentGateway",
          "visibility": "private",
          "code": "private PaymentGateway paymentGateway;",
          "range": {
            "startIndex": 120,
            "endIndex": 158,
            "startLine": 4,
            "endLine": 4
          }
        }
      ],
      "compartments": [
        {
          "id": "com.ecommerce.OrderProcessor#compartment:interface:com.ecommerce.PaymentHandler",
          "label": "implements PaymentHandler",
          "kind": "interface",
          "interfaceName": "PaymentHandler",
          "methods": [
            {
              "id": "com.ecommerce.OrderProcessor#method:processPayment(String orderId)",
              "name": "processPayment",
              "signature": "boolean processPayment(String orderId)",
              "code": "@Override\n    public boolean processPayment(String orderId) {\n        if (!validateOrder()) {\n            return false;\n        }\n        boolean charged = paymentGateway.charge(orderId);\n        if (charged) {\n            logAudit(\"PAYMENT_PROCESSED:\" + orderId);\n            sendConfirmation(\"customer\", \"Order \" + orderId + \" confirmed\");\n        }\n        return charged;\n    }",
              "range": {
                "startIndex": 359,
                "endIndex": 740,
                "startLine": 14,
                "endLine": 25
              },
              "implementedFrom": "PaymentHandler"
            }
          ]
        },
        {
          "id": "com.ecommerce.OrderProcessor#compartment:interface:com.ecommerce.NotificationService",
          "label": "implements NotificationService",
          "kind": "interface",
          "interfaceName": "NotificationService",
          "methods": [
            {
              "id": "com.ecommerce.OrderProcessor#method:sendConfirmation(String user, String msg)",
              "name": "sendConfirmation",
              "signature": "void sendConfirmation(String user, String msg)",
              "code": "@Override\n    public void sendConfirmation(String user, String msg) {\n        System.out.println(\"To \" + user + \": \" + msg);\n    }",
              "range": {
                "startIndex": 746,
                "endIndex": 876,
                "startLine": 27,
                "endLine": 30
              },
              "implementedFrom": "NotificationService"
            }
          ]
        },
        {
          "id": "com.ecommerce.OrderProcessor#compartment:interface:com.ecommerce.AuditLoggable",
          "label": "implements AuditLoggable",
          "kind": "interface",
          "interfaceName": "AuditLoggable",
          "methods": [
            {
              "id": "com.ecommerce.OrderProcessor#method:logAudit(String action)",
              "name": "logAudit",
              "signature": "void logAudit(String action)",
              "code": "@Override\n    public void logAudit(String action) {\n        System.out.println(\"[AUDIT] \" + action);\n    }",
              "range": {
                "startIndex": 882,
                "endIndex": 988,
                "startLine": 32,
                "endLine": 35
              },
              "implementedFrom": "AuditLoggable"
            }
          ]
        },
        {
          "id": "com.ecommerce.OrderProcessor#compartment:own",
          "label": "Own Methods",
          "kind": "own",
          "methods": [
            {
              "id": "com.ecommerce.OrderProcessor#method:OrderProcessor(PaymentGateway paymentGateway)",
              "name": "OrderProcessor",
              "signature": "OrderProcessor(PaymentGateway paymentGateway)",
              "code": "public OrderProcessor(PaymentGateway paymentGateway) {\n        this.paymentGateway = paymentGateway;\n    }",
              "range": {
                "startIndex": 164,
                "endIndex": 270,
                "startLine": 6,
                "endLine": 8
              }
            },
            {
              "id": "com.ecommerce.OrderProcessor#method:validateOrder()",
              "name": "validateOrder",
              "signature": "boolean validateOrder()",
              "code": "public boolean validateOrder() {\n        return paymentGateway != null;\n    }",
              "range": {
                "startIndex": 276,
                "endIndex": 353,
                "startLine": 10,
                "endLine": 12
              }
            }
          ]
        }
      ],
      "fileHash": "c0eb66f0221a9934125b7c3faa7662fb815d1d308ef81b280359056032f5c061"
    },
    {
      "id": "com.ecommerce.PaymentGateway",
      "name": "PaymentGateway",
      "kind": "class",
      "filePath": "fixtures/java-ecommerce/PaymentGateway.java",
      "range": {
        "startIndex": 24,
        "endIndex": 637,
        "startLine": 3,
        "endLine": 24
      },
      "implements": [],
      "fields": [
        {
          "id": "com.ecommerce.PaymentGateway#field:provider",
          "name": "provider",
          "type": "String",
          "visibility": "private",
          "code": "private final String provider;",
          "range": {
            "startIndex": 58,
            "endIndex": 88,
            "startLine": 4,
            "endLine": 4
          }
        },
        {
          "id": "com.ecommerce.PaymentGateway#field:bankClient",
          "name": "bankClient",
          "type": "BankClient",
          "visibility": "private",
          "code": "private BankClient bankClient;",
          "range": {
            "startIndex": 93,
            "endIndex": 123,
            "startLine": 5,
            "endLine": 5
          }
        }
      ],
      "compartments": [
        {
          "id": "com.ecommerce.PaymentGateway#compartment:own",
          "label": "Own Methods",
          "kind": "own",
          "methods": [
            {
              "id": "com.ecommerce.PaymentGateway#method:PaymentGateway(String provider)",
              "name": "PaymentGateway",
              "signature": "PaymentGateway(String provider)",
              "code": "public PaymentGateway(String provider) {\n        this.provider = provider;\n    }",
              "range": {
                "startIndex": 129,
                "endIndex": 209,
                "startLine": 7,
                "endLine": 9
              }
            },
            {
              "id": "com.ecommerce.PaymentGateway#method:PaymentGateway(String provider, BankClient bankClient)",
              "name": "PaymentGateway",
              "signature": "PaymentGateway(String provider, BankClient bankClient)",
              "code": "public PaymentGateway(String provider, BankClient bankClient) {\n        this.provider = provider;\n        this.bankClient = bankClient;\n    }",
              "range": {
                "startIndex": 215,
                "endIndex": 356,
                "startLine": 11,
                "endLine": 14
              }
            },
            {
              "id": "com.ecommerce.PaymentGateway#method:charge(String orderId)",
              "name": "charge",
              "signature": "boolean charge(String orderId)",
              "code": "public boolean charge(String orderId) {\n        boolean ready = orderId != null && !orderId.isBlank() && provider != null;\n        return ready && (bankClient == null || bankClient.authorize(orderId));\n    }",
              "range": {
                "startIndex": 362,
                "endIndex": 569,
                "startLine": 16,
                "endLine": 19
              }
            },
            {
              "id": "com.ecommerce.PaymentGateway#method:getProvider()",
              "name": "getProvider",
              "signature": "String getProvider()",
              "code": "public String getProvider() {\n        return provider;\n    }",
              "range": {
                "startIndex": 575,
                "endIndex": 635,
                "startLine": 21,
                "endLine": 23
              }
            }
          ]
        }
      ],
      "fileHash": "3663500dd455ca75b1987245536f59c979738cd8e0ad92b26ba2157b86e6719e"
    },
    {
      "id": "com.ecommerce.PaymentHandler",
      "name": "PaymentHandler",
      "kind": "interface",
      "filePath": "fixtures/java-ecommerce/PaymentHandler.java",
      "range": {
        "startIndex": 24,
        "endIndex": 103,
        "startLine": 3,
        "endLine": 5
      },
      "implements": [],
      "fields": [],
      "compartments": [
        {
          "id": "com.ecommerce.PaymentHandler#compartment:own",
          "label": "Own Methods",
          "kind": "own",
          "methods": [
            {
              "id": "com.ecommerce.PaymentHandler#method:processPayment(String orderId)",
              "name": "processPayment",
              "signature": "boolean processPayment(String orderId)",
              "code": "boolean processPayment(String orderId);",
              "range": {
                "startIndex": 62,
                "endIndex": 101,
                "startLine": 4,
                "endLine": 4
              }
            }
          ]
        }
      ],
      "fileHash": "60dbdf7a7b633aab091fe12a979db7b88f262c43531b98f4e265cdfc72b9c0b0"
    }
  ],
  "edges": [
    {
      "id": "com.ecommerce.ExpressOrderProcessor-extends-com.ecommerce.OrderProcessor",
      "sourceNodeId": "com.ecommerce.ExpressOrderProcessor",
      "targetNodeId": "com.ecommerce.OrderProcessor",
      "kind": "extends",
      "label": "extends"
    },
    {
      "id": "com.ecommerce.OrderProcessor-implements-com.ecommerce.PaymentHandler",
      "sourceNodeId": "com.ecommerce.OrderProcessor",
      "targetNodeId": "com.ecommerce.PaymentHandler",
      "kind": "implements",
      "label": "implements",
      "sourceHandle": "com.ecommerce.OrderProcessor#compartment:interface:com.ecommerce.PaymentHandler"
    },
    {
      "id": "com.ecommerce.OrderProcessor-implements-com.ecommerce.NotificationService",
      "sourceNodeId": "com.ecommerce.OrderProcessor",
      "targetNodeId": "com.ecommerce.NotificationService",
      "kind": "implements",
      "label": "implements",
      "sourceHandle": "com.ecommerce.OrderProcessor#compartment:interface:com.ecommerce.NotificationService"
    },
    {
      "id": "com.ecommerce.OrderProcessor-implements-com.ecommerce.AuditLoggable",
      "sourceNodeId": "com.ecommerce.OrderProcessor",
      "targetNodeId": "com.ecommerce.AuditLoggable",
      "kind": "implements",
      "label": "implements",
      "sourceHandle": "com.ecommerce.OrderProcessor#compartment:interface:com.ecommerce.AuditLoggable"
    },
    {
      "id": "com.ecommerce.OrderProcessor#field:paymentGateway-field_dependency-com.ecommerce.PaymentGateway",
      "sourceNodeId": "com.ecommerce.OrderProcessor",
      "sourceHandle": "com.ecommerce.OrderProcessor#field:paymentGateway",
      "targetNodeId": "com.ecommerce.PaymentGateway",
      "kind": "field_dependency",
      "label": "paymentGateway"
    },
    {
      "id": "com.ecommerce.PaymentGateway#field:bankClient-field_dependency-com.ecommerce.BankClient",
      "sourceNodeId": "com.ecommerce.PaymentGateway",
      "sourceHandle": "com.ecommerce.PaymentGateway#field:bankClient",
      "targetNodeId": "com.ecommerce.BankClient",
      "kind": "field_dependency",
      "label": "bankClient"
    }
  ],
  "rootClass": "com.ecommerce.OrderProcessor"
};
