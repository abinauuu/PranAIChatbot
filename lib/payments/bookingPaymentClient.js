/**
 * Browser-side helpers for Razorpay/Stripe script loading and payment/booking API calls.
 */

export function loadStripeJs() {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.Stripe) return Promise.resolve(window.Stripe);
  return new Promise((resolve, reject) => {
    const src = "https://js.stripe.com/v3/";
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (window.Stripe) {
        resolve(window.Stripe);
        return;
      }
      existing.addEventListener("load", () => resolve(window.Stripe), { once: true });
      existing.addEventListener("error", () => reject(new Error("Stripe script failed")), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve(window.Stripe);
    s.onerror = () => reject(new Error("Failed to load Stripe.js"));
    document.body.appendChild(s);
  });
}

export function loadRazorpayCheckoutScript() {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const src = "https://checkout.razorpay.com/v1/checkout.js";
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (window.Razorpay) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Razorpay script failed")), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load Razorpay"));
    document.body.appendChild(s);
  });
}

export async function postCreatePaymentIntent({
  amountMinorUnits,
  currency = "INR",
  rail = "upi",
  description,
  appointmentId,
} = {}) {
  const res = await fetch("/api/payments/intent", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      amountMinorUnits,
      currency,
      rail,
      description,
      ...(appointmentId ? { appointmentId } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Payment setup failed");
  }
  return data;
}

export async function postConfirmPaymentIntent({
  intentId,
  razorpayPaymentId,
  razorpaySignature,
  psp,
} = {}) {
  const body = {
    action: "confirm",
    intentId,
    razorpayPaymentId: razorpayPaymentId || undefined,
    razorpaySignature: razorpaySignature || undefined,
  };
  if (psp) body.psp = psp;
  const res = await fetch("/api/payments/intent", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Payment confirmation failed");
  }
  return data;
}

/**
 * Orchestrate insurance eligibility/coverage and/or payment intent (POST /api/booking/checkout).
 * @param {Record<string, unknown>} body
 */
export async function postBookingCheckout(body = {}) {
  const res = await fetch("/api/booking/checkout", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      typeof data.error === "string"
        ? data.error
        : typeof data.message === "string"
          ? data.message
          : "Checkout failed"
    );
    err.status = res.status;
    if (typeof data.code === "string") err.code = data.code;
    throw err;
  }
  return data;
}

export async function postBookingComplete({ skipPayment, payment, appointment } = {}) {
  const res = await fetch("/api/booking/complete", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      skipPayment: Boolean(skipPayment),
      payment: payment && typeof payment === "object" ? payment : undefined,
      appointment,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data.error || "Booking failed after payment"), {
      status: res.status,
      code: typeof data.code === "string" ? data.code : undefined,
    });
  }
  return data;
}

/**
 * Open Razorpay checkout; resolves after successful payment + optional confirm (if onPaid omitted, caller confirms).
 * @param {object} opts
 * @param {object} opts.intent — response from postCreatePaymentIntent (Razorpay path)
 * @param {(response: object) => Promise<void>} [opts.onPaid] — default: confirm via postConfirmPaymentIntent
 */
export function openRazorpayCheckout({ intent, onPaid } = {}) {
  return new Promise((resolve, reject) => {
    const RazorpayCtor = window.Razorpay;
    if (!RazorpayCtor) {
      reject(new Error("Razorpay failed to initialize"));
      return;
    }
    const runConfirm =
      onPaid ||
      (async (response) => {
        await postConfirmPaymentIntent({
          intentId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        });
      });
    const options = {
      key: intent.razorpayKeyId,
      amount: intent.amountMinorUnits,
      currency: intent.currency || "INR",
      name: "Consultation",
      description: intent.description || "Consultation fee",
      order_id: intent.razorpayOrderId,
      handler: async (response) => {
        try {
          await runConfirm(response);
          resolve(response);
        } catch (e) {
          reject(e);
        }
      },
      modal: {
        ondismiss: () => reject(Object.assign(new Error("Payment cancelled"), { code: "dismissed" })),
      },
    };
    const rzp = new RazorpayCtor(options);
    rzp.on("payment.failed", () => reject(new Error("Payment failed")));
    rzp.open();
  });
}
