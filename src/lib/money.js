export const TAX_RATE = 0.18; // 18% GST
export const FREE_SHIPPING_THRESHOLD_PAISE = 29900; // ₹299
export const FLAT_SHIPPING_PAISE = 4900; // ₹49
export function formatINR(paise) {
    const rupees = paise / 100;
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
    }).format(rupees);
}
export function calculateOrderTotals(items) {
    const subtotalPaise = items.reduce((sum, item) => sum + item.pricePaise * item.quantity, 0);
    const taxPaise = Math.round(subtotalPaise * TAX_RATE);
    const shippingPaise = subtotalPaise === 0 || subtotalPaise >= FREE_SHIPPING_THRESHOLD_PAISE
        ? 0
        : FLAT_SHIPPING_PAISE;
    const totalPaise = subtotalPaise + taxPaise + shippingPaise;
    return { subtotalPaise, taxPaise, shippingPaise, totalPaise };
}
