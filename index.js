const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const axios = require("axios");

// 🔐 Secret disimpan di Google Secret Manager via Firebase
const flutterwaveSecret = defineSecret("FLUTTERWAVE_SECRET");

exports.verifyFlutterwavePayment = onCall(
  { secrets: [flutterwaveSecret] },
  async (request) => {
    try {
      const { transactionId, expectedAmount, expectedCurrency, txRef } = request.data;

      // Validasi input dasar
      if (!transactionId) {
        throw new HttpsError("invalid-argument", "Transaction ID is required");
      }
      const cleanId = String(transactionId).trim();
      const secretKey = flutterwaveSecret.value();
      logger.info(`Attempting to verify ID: ${cleanId}`);
      // 🔍 Call Flutterwave verify API (Perhatikan penggunaan BACKTICKS ` )
      const response = await axios.get(
        `https://api.flutterwave.com/v3/transactions/${cleanId}/verify`,
        {
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/json"
          },
        }
      );

      const tx = response.data.data;
      logger.info("Flutterwave response:", tx);

      // ✅ VALIDATION RULES
      const isValid =
        response.data.status === "success" &&
        tx.status === "successful" &&
        Number(tx.amount) === Number(expectedAmount) &&
        tx.currency === expectedCurrency &&
        tx.tx_ref === txRef;

      if (!isValid) {
        logger.warn("Payment verification failed validation", { 
            received: tx, 
            expected: { expectedAmount, expectedCurrency, txRef } 
        });
        return { success: false, message: "Validation failed" };
      }

      return {
        success: true,
        transaction: {
          id: tx.id,
          amount: tx.amount,
          currency: tx.currency,
          email: tx.customer?.email,
        },
      };
    } catch (error) {
      if (error.response) {
        // TAMPILKAN INI DI LOGS EXPLORER
        logger.error("DETAIL ERROR DARI FLUTTERWAVE:", {
            status: error.response.status,
            data: error.response.data // Ini akan berisi "message" dari Flutterwave
        });
        throw new HttpsError("internal", error.response.data.message || "Flutterwave Error");
      }
      logger.error("SYSTEM ERROR:", error.message);
      throw new HttpsError("internal", error.message);
    }
  }
);
